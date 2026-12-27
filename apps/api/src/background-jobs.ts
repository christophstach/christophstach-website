import { createHash, randomUUID } from "node:crypto";
import { Cause, Clock, Effect, Exit, Result } from "effect";
import { and, count, eq, gt, inArray, lt, ne, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { backgroundJobs } from "../server/db/schema.ts";
import type { DatabaseClient } from "./db.ts";
import { type Database, dbQuery } from "./effect/db.ts";
import {
  type AppError,
  type ConfigError,
  ConflictError,
  type DatabaseError,
} from "./effect/errors.ts";
import { stored } from "./stored/jobs.ts";

// The ledger of background work. The scheduled job, a new posting and a click
// in the admin can pick the same work at the same time, in different isolates,
// so each piece of work is claimed in D1 first. A claim is one row per kind,
// entity and input revision:
//
// - A claim needs the row to be free: absent, failed and due again, or left by
//   an owner whose lease ran out. The insert decides the race.
// - What the attempt found is written in one batch with the row's "done", and
//   only while the attempt still owns it (`owned`). A stale owner changes nothing.
// - Claiming a new revision drops the entity's other rows, so an attempt on
//   the old input loses its claim.
// - `readAt` is when the caller read the state it judges by. Work done since, or
//   started since on another revision, means it judges by an old state: refused.
//   Work done before is due again if the state read after says so.
// - An `unsafe` attempt has an effect outside that can't be undone or looked up
//   (a paid model call). If its outcome is unknown it is "uncertain", and only a
//   deliberate run repeats it.
//
// Nothing here stores or logs a message, an id or content: only kinds and codes.

type JobRow = typeof backgroundJobs.$inferSelect;
type JobKind = JobRow["kind"];
type JobErrorCode = Exclude<JobRow["error"], "">;

interface JobClaim {
  readonly kind: JobKind;
  readonly entity: string;
  readonly owner: string;
  /** Attempts on this revision, this one included. */
  readonly attempts: number;
}

interface ClaimOptions {
  /** When the caller read the state that made the work due (ms since the epoch). */
  readonly readAt: number;
  /** Someone asked for exactly this: also repeats a failed or uncertain attempt now. */
  readonly deliberate?: boolean | undefined;
  readonly unsafe?: boolean | undefined;
}

interface JobFailure {
  readonly code: JobErrorCode;
  /** Whether the effect outside may have happened all the same. */
  readonly uncertain?: boolean | undefined;
  /** Not to be tried again before (ms since the epoch); later if the backoff says so. */
  readonly retryAt?: number | undefined;
}

/** Longer than any run may take: a request ends within a minute. */
const LEASE_MS = 120_000;

/** The wait after a first failure, doubled for each further one. Under the cron's 15 minutes. */
const BACKOFF_MS = 10 * 60 * 1000;
const MAX_BACKOFF_MS = 24 * 60 * 60 * 1000;

/** How long finished rows stay; far longer than a run that could still replay them. */
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

/** The revision of an input: a hash, so the ledger holds no content. */
function revisionOf(...input: readonly unknown[]): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

function entities(claims: readonly JobClaim[]): SQL {
  return sql`(select value from json_each(${JSON.stringify(claims.map((claim) => claim.entity))}))`;
}

/** The rows these claims hold. One whose outcome was unknown may still report it. */
function held(owner: string): SQL | undefined {
  return and(
    eq(backgroundJobs.owner, owner),
    inArray(backgroundJobs.status, ["running", "uncertain"]),
  );
}

/**
 * Claims work, all of it for one owner; answers the claims it got. What it
 * didn't get is being done, was just done, or has to wait.
 */
const claimJobsEffect = Effect.fn("jobs.claimJobs")(function* (
  kind: JobKind,
  work: readonly { entity: string; revision: string }[],
  { readAt, deliberate = false, unsafe = false }: ClaimOptions,
): Effect.fn.Return<JobClaim[], DatabaseError | ConfigError, Database> {
  if (work.length === 0) {
    return [];
  }

  const now = yield* Clock.currentTimeMillis;
  const owner = randomUUID();
  const { status, expiresAt, nextAt, finishedAt } = backgroundJobs;
  const entity = sql`json_extract(item.value, '$.entity')`;
  const revision = sql`json_extract(item.value, '$.revision')`;
  const again = deliberate ? sql`1` : sql`0`;

  const rows = yield* dbQuery(async (db) => {
    const [claimed] = await db.batch([
      db
        .insert(backgroundJobs)
        // Every column, in the table's order.
        .select(
          sql`select ${kind}, ${entity}, ${revision}, ${owner}, 'running', ${unsafe ? 1 : 0}, 1, '',
              ${now}, ${now + LEASE_MS}, null, null
            from json_each(${JSON.stringify(work)}) as item
            where not exists (select 1 from ${backgroundJobs} as other
              where other.kind = ${kind} and other.entity = ${entity}
                and other.revision <> ${revision} and other.started_at > ${readAt})`,
        )
        .onConflictDoUpdate({
          target: [backgroundJobs.kind, backgroundJobs.entity, backgroundJobs.revision],
          set: {
            owner,
            status: "running",
            unsafe,
            attempts: sql`case when ${status} = 'done' then 1 else ${backgroundJobs.attempts} + 1 end`,
            error: "",
            startedAt: new Date(now),
            expiresAt: new Date(now + LEASE_MS),
            nextAt: null,
            finishedAt: null,
          },
          setWhere: sql.join(
            [
              sql`(${status} = 'done' and ${finishedAt} < ${readAt})`,
              sql`(${status} = 'failed' and (${again} or ${nextAt} <= ${now}))`,
              sql`(${status} = 'uncertain' and ${again})`,
              sql`(${status} = 'running' and ${expiresAt} <= ${now} and (${again} or not ${backgroundJobs.unsafe}))`,
            ],
            sql` or `,
          ),
        })
        .returning({ entity: backgroundJobs.entity, attempts: backgroundJobs.attempts }),
      // Older inputs of what was claimed: whoever works on them has lost their claim.
      db.delete(backgroundJobs).where(
        and(
          eq(backgroundJobs.kind, kind),
          ne(backgroundJobs.owner, owner),
          sql`exists (select 1 from ${backgroundJobs} as mine where mine.owner = ${owner}
              and mine.kind = background_jobs.kind and mine.entity = background_jobs.entity)`,
        ),
      ),
    ]);

    return claimed;
  }, "Could not claim background work.").pipe(stored.jobClaims);

  return rows.map((row) => ({ kind, owner, entity: row.entity, attempts: row.attempts }));
});

/**
 * Tells which work of a kind can't be claimed now: being done, or waiting after
 * a failure. For picking a few items of many, so waiting ones don't take the
 * places of the rest. The claim still decides.
 */
const waitingJobsEffect = Effect.fn("jobs.waitingJobs")(function* (
  kind: JobKind,
): Effect.fn.Return<
  (entity: string, revision: string) => boolean,
  DatabaseError | ConfigError,
  Database
> {
  const now = yield* Clock.currentTimeMillis;
  const { status, expiresAt, nextAt } = backgroundJobs;
  const rows = yield* dbQuery(
    (db) =>
      db
        .select({ entity: backgroundJobs.entity, revision: backgroundJobs.revision })
        .from(backgroundJobs)
        .where(
          and(
            eq(backgroundJobs.kind, kind),
            or(
              eq(status, "uncertain"),
              and(eq(status, "running"), gt(expiresAt, new Date(now))),
              and(eq(status, "failed"), gt(nextAt, new Date(now))),
            ),
          ),
        ),
    "Could not list waiting background work.",
  );
  const waiting = new Set(rows.map((row) => `${row.revision} ${row.entity}`));

  return (entity, revision) => waiting.has(`${revision} ${entity}`);
});

/** For a write's WHERE: the row's claim is still this attempt's. */
function owned(claim: Pick<JobClaim, "kind" | "owner">, entity: AnySQLiteColumn | string): SQL {
  return sql`exists (select 1 from ${backgroundJobs} as claim where claim.kind = ${claim.kind}
    and claim.owner = ${claim.owner} and claim.entity = ${entity}
    and claim.status in ('running', 'uncertain'))`;
}

/**
 * First in a batch whose writes can't each carry `owned`: an unreadable JSON
 * text where the claim is lost fails the statement, and with it the whole batch.
 */
function requireOwned(db: DatabaseClient, claim: JobClaim) {
  return db.all(
    sql`select json(case when ${owned(claim, claim.entity)} then '1' else 'claim lost' end) as held`,
  );
}

/** Last in the batch that writes the results: the claimed work is done. */
function markDone(db: DatabaseClient, claims: readonly JobClaim[], now: number) {
  return db
    .update(backgroundJobs)
    .set({ status: "done", error: "", expiresAt: null, nextAt: null, finishedAt: new Date(now) })
    .where(and(held(claims[0]?.owner ?? ""), sql`${backgroundJobs.entity} in ${entities(claims)}`));
}

/** Whether the claim still holds; also extends it. Before each further effect of an attempt. */
const renewClaimEffect = Effect.fn("jobs.renewClaim")(function* (
  claim: JobClaim,
): Effect.fn.Return<void, ConflictError | DatabaseError | ConfigError, Database> {
  const now = yield* Clock.currentTimeMillis;
  const rows = yield* dbQuery(
    (db) =>
      db
        .update(backgroundJobs)
        .set({ expiresAt: new Date(now + LEASE_MS) })
        .where(
          and(
            eq(backgroundJobs.owner, claim.owner),
            eq(backgroundJobs.entity, claim.entity),
            eq(backgroundJobs.status, "running"),
          ),
        )
        .returning({ entity: backgroundJobs.entity }),
    "Could not extend background work.",
  );

  if (rows.length === 0) {
    return yield* new ConflictError({ message: "Another run took this work over." });
  }

  return undefined;
});

/** Ends claims without a result: when they are due again, or that someone has to decide. */
const failJobsEffect = Effect.fn("jobs.failJobs")(function* (
  claims: readonly JobClaim[],
  { code, uncertain = false, retryAt = 0 }: JobFailure,
): Effect.fn.Return<void, DatabaseError | ConfigError, Database> {
  const [first] = claims;

  if (first === undefined) {
    return;
  }

  const now = yield* Clock.currentTimeMillis;
  const { attempts } = backgroundJobs;
  const wait = sql`min(${MAX_BACKOFF_MS}, ${BACKOFF_MS} * (1 << min(max(${attempts}, 1) - 1, 10)))`;
  const ended = yield* dbQuery(
    (db) =>
      db
        .update(backgroundJobs)
        .set({
          status: uncertain ? "uncertain" : "failed",
          error: code,
          expiresAt: null,
          nextAt: uncertain
            ? null
            : code === "deferred"
              ? new Date(now)
              : sql`max(${retryAt}, ${now} + ${wait})`,
          finishedAt: new Date(now),
          // Work that never began is no attempt.
          ...(code === "deferred" ? { attempts: sql`max(${attempts} - 1, 0)` } : {}),
        })
        .where(and(held(first.owner), sql`${backgroundJobs.entity} in ${entities(claims)}`))
        .returning({ attempts }),
    "Could not record failed background work.",
  );

  if (code !== "deferred" && ended.length > 0) {
    yield* Effect.logWarning("Background work failed.", {
      kind: first.kind,
      code,
      uncertain,
      items: ended.length,
      attempts: Math.max(...ended.map((row) => row.attempts)),
    });
  }
});

/** An error as the ledger keeps it. Its message and cause stay behind: they may quote content. */
function failureOf(error: AppError, unsafe: boolean, now: number): JobFailure {
  if (error._tag === "ExternalFetchError") {
    return {
      code: error.upstreamStatus === 429 ? "rate-limited" : "upstream",
      retryAt: now + (error.retryAfterMs ?? 0),
    };
  }

  if (error._tag === "AiScoringError") {
    return {
      code: error.reason ?? "internal",
      uncertain: error.uncertain,
      // The free neurons are counted per UTC day.
      retryAt: error.reason === "quota" ? new Date(now).setUTCHours(24, 0, 0, 0) : undefined,
    };
  }

  if (error._tag === "PdfRenderError" || error._tag === "ServiceUnavailableError") {
    return { code: "render" };
  }

  if (error._tag === "DatabaseError" || error._tag === "ConfigError") {
    // The effect outside may have happened, but its result wasn't stored.
    return { code: "internal", uncertain: unsafe };
  }

  return { code: "input" };
}

/**
 * Does one piece of work under a claim, or answers undefined where another run
 * has it. `work` writes its result in one batch with `markDone`; whatever
 * ends it before that is recorded.
 */
const runJobEffect = Effect.fn("jobs.runJob")(<A, E extends AppError, R>(
  kind: JobKind,
  item: { entity: string; revision: string },
  options: ClaimOptions,
  work: (claim: JobClaim) => Effect.Effect<A, E, R>,
): Effect.Effect<A | undefined, E | DatabaseError | ConfigError, R | Database> => {
  const unsafe = options.unsafe ?? false;

  // The claim itself can't be interrupted, so every claim gets its ending recorded.
  return Effect.uninterruptibleMask((restore) =>
    Effect.gen(function* () {
      const [claim] = yield* claimJobsEffect(kind, [item], options);

      if (claim === undefined) {
        return undefined;
      }

      return yield* restore(work(claim)).pipe(
        Effect.onExit((exit) => {
          if (Exit.isSuccess(exit)) {
            return Effect.void;
          }

          const failure = Cause.findError(exit.cause);

          return Effect.gen(function* () {
            const now = yield* Clock.currentTimeMillis;

            yield* failJobsEffect(
              [claim],
              Result.isSuccess(failure)
                ? failureOf(failure.success, unsafe, now)
                : {
                    code: Cause.hasInterruptsOnly(exit.cause) ? "interrupted" : "internal",
                    uncertain: unsafe,
                  },
            );
            // If even this can't be written, the lease runs out.
          }).pipe(Effect.ignore);
        }),
      );
    }),
  );
});

/** Whether the claim is lost: tells a batch refused by `requireOwned` from a broken one. */
const lostClaimEffect = Effect.fn("jobs.lostClaim")((
  claim: JobClaim,
): Effect.Effect<boolean, DatabaseError | ConfigError, Database> => {
  return dbQuery(
    (db) =>
      db
        .select({ entity: backgroundJobs.entity })
        .from(backgroundJobs)
        .where(and(held(claim.owner), eq(backgroundJobs.entity, claim.entity))),
    "Could not check background work.",
  ).pipe(Effect.map((rows) => rows.length === 0));
});

/** Whether a kind of work waits because its provider refuses all of it: a quota, a rate limit. */
const isHeldEffect = Effect.fn("jobs.isHeld")(function* (
  kind: JobKind,
): Effect.fn.Return<boolean, DatabaseError | ConfigError, Database> {
  const now = yield* Clock.currentTimeMillis;
  const rows = yield* dbQuery(
    (db) =>
      db
        .select({ entity: backgroundJobs.entity })
        .from(backgroundJobs)
        .where(
          and(
            eq(backgroundJobs.kind, kind),
            eq(backgroundJobs.status, "failed"),
            inArray(backgroundJobs.error, ["quota", "rate-limited"]),
            sql`${backgroundJobs.nextAt} > ${now}`,
          ),
        )
        .limit(1),
    "Could not check background work.",
  );

  return rows.length > 0;
});

interface JobTrouble {
  kind: JobKind;
  status: "failed" | "uncertain";
  error: JobErrorCode;
  count: number;
}

/**
 * Tidies the ledger, for the scheduled job: an unsafe attempt that vanished
 * becomes uncertain, and finished rows are dropped after KEEP_MS. An uncertain
 * one stays until someone repeats it or its input changes. Answers what
 * currently fails, as kinds, codes and counts.
 */
const reconcileJobsEffect = Effect.fn("jobs.reconcileJobs")(function* (): Effect.fn.Return<
  JobTrouble[],
  DatabaseError | ConfigError,
  Database
> {
  const now = yield* Clock.currentTimeMillis;
  const old = new Date(now - KEEP_MS);
  const { status, unsafe, expiresAt, finishedAt } = backgroundJobs;

  const rows = yield* dbQuery(async (db) => {
    const [, , troubles] = await db.batch([
      db
        .update(backgroundJobs)
        .set({
          status: "uncertain",
          error: "interrupted",
          expiresAt: null,
          finishedAt: new Date(now),
        })
        .where(and(eq(status, "running"), unsafe, lt(expiresAt, new Date(now)))),
      db
        .delete(backgroundJobs)
        .where(
          or(
            and(inArray(status, ["done", "failed"]), lt(finishedAt, old)),
            and(eq(status, "running"), lt(expiresAt, old)),
          ),
        ),
      db
        .select({
          kind: backgroundJobs.kind,
          status,
          error: backgroundJobs.error,
          count: count(),
        })
        .from(backgroundJobs)
        .where(and(inArray(status, ["failed", "uncertain"]), ne(backgroundJobs.error, "deferred")))
        .groupBy(backgroundJobs.kind, status, backgroundJobs.error),
    ]);

    return troubles;
  }, "Could not tidy background work.").pipe(stored.jobTroubles);

  return rows.flatMap((row) =>
    row.error === "" || (row.status !== "failed" && row.status !== "uncertain")
      ? []
      : [{ kind: row.kind, status: row.status, error: row.error, count: row.count }],
  );
});

export {
  claimJobsEffect,
  failJobsEffect,
  failureOf,
  isHeldEffect,
  lostClaimEffect,
  markDone,
  owned,
  reconcileJobsEffect,
  renewClaimEffect,
  requireOwned,
  revisionOf,
  runJobEffect,
  waitingJobsEffect,
};
export type { ClaimOptions, JobClaim, JobFailure, JobTrouble };
