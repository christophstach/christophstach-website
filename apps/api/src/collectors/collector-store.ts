import { stored } from "../stored/collectors.ts";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Clock, Effect, Option, Result } from "effect";
import { and, asc, count, eq, isNull, lt, or, sql } from "drizzle-orm";
import { collectors, jobPostings } from "../../server/db/schema.ts";
import { isPullCollector } from "@christophstach/contracts/data/postings";
import type { AtsBoard, Collector, CollectorType } from "@christophstach/contracts/data/postings";
import {
  type ClaimOptions,
  type JobClaim,
  lostClaimEffect,
  markDone,
  owned,
  requireOwned,
  revisionOf,
  runJobEffect,
} from "../background-jobs.ts";
import {
  type FoundPosting,
  PUSH_COLLECTORS,
  decodeAtsBoardOption,
  matchesBoard,
  readBoardEffect,
  rereadBoardJob,
} from "./index.ts";
import { checkCompaniesQuietlyEffect } from "../enrichment/company-check.ts";
import { type Database, dbQuery, isUniqueViolation } from "../effect/db.ts";
import {
  type AppError,
  BadRequestError,
  type ConfigError,
  ConflictError,
  type DatabaseError,
  ExternalFetchError,
  NotFoundError,
  UnauthorizedError,
} from "../effect/errors.ts";
import type { AppServices } from "../effect/services.ts";
import { readJsonEffect } from "../input.ts";
import { scoreSoonEffect } from "../enrichment/posting-score.ts";
import {
  addPostings,
  addPostingsEffect,
  dismissClosed,
  newIds,
  postingsWithRawEffect,
  updateFoundBatchEffect,
} from "../postings/postings.ts";
import { retryTransientEffect } from "../retry.ts";

// The collectors: their rows, their secrets, and their runs. One the admin is
// sent to has a secret, shown once when made; the row keeps only its hash.
// One the admin runs itself (a company's job board) has none, and runs from
// the scheduled job every few hours, or from "Run now".

/** How long a job board rests between two scheduled runs. */
const BOARD_INTERVAL_MS = 6 * 60 * 60 * 1000;

/** A board that failed is only read again with this much time left. */
const MIN_READ_MS = 3000;

type CollectorRow = typeof collectors.$inferSelect;

type UpdateCollectorOutcome =
  | { readonly _tag: "updated" }
  | { readonly _tag: "notFound" }
  | { readonly _tag: "invalidBoard" };

type RenewSecretOutcome =
  | { readonly _tag: "renewed"; readonly secret: string }
  | { readonly _tag: "notFound" }
  | { readonly _tag: "pullCollector" };

function notFound(id: string): NotFoundError {
  return new NotFoundError({ message: `No collector "${id}".` });
}

function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

function newSecret(): { secret: string; secretHash: string } {
  const secret = randomBytes(32).toString("base64url");

  return { secret, secretHash: hashSecret(secret) };
}

/** The stored board, read through its schema: the row is jsonb. */
function boardOf(row: Pick<CollectorRow, "board">): AtsBoard | null {
  return Option.getOrNull(decodeAtsBoardOption(row.board));
}

function runErrorMessage(error: AppError): string {
  if (error._tag === "DatabaseError" || error._tag === "ConfigError") {
    return "The run failed.";
  }

  return error.message;
}

const requireRowEffect = Effect.fn("collectors.requireRow")(function* (
  id: string,
): Effect.fn.Return<CollectorRow, NotFoundError | DatabaseError | ConfigError, Database> {
  const [row] = yield* dbQuery(
    (db) => db.select().from(collectors).where(eq(collectors.id, id)),
    "Could not load collector.",
  ).pipe(stored.collectors);

  if (row === undefined) {
    return yield* notFound(id);
  }

  return row;
});

/** All collectors, oldest first, each with how many postings it found. */
const listCollectorsEffect = Effect.fn("collectors.listCollectors")(function* (): Effect.fn.Return<
  Collector[],
  DatabaseError | ConfigError,
  Database
> {
  const [rows, counts] = yield* Effect.all(
    [
      dbQuery(
        (db) => db.select().from(collectors).orderBy(asc(collectors.createdAt), asc(collectors.id)),
        "Could not list collectors.",
      ).pipe(stored.collectors),
      dbQuery(
        (db) =>
          db
            .select({ collectorId: jobPostings.collectorId, postings: count() })
            .from(jobPostings)
            .groupBy(jobPostings.collectorId),
        "Could not count collector postings.",
      ).pipe(stored.counts),
    ],
    { concurrency: "unbounded" },
  );
  const postingsOf = new Map(counts.map((row) => [row.collectorId, row.postings]));

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    label: row.label,
    active: row.active,
    lastRunAt: row.lastRunAt?.toISOString() ?? "",
    lastFound: row.lastFound,
    lastAdded: row.lastAdded,
    lastError: row.lastError,
    postings: postingsOf.get(row.id) ?? 0,
    board: boardOf(row),
  }));
});

/**
 * Makes a collector (409 if the id is taken). Answers its secret, which isn't
 * kept; one the admin runs itself has none, and answers "".
 */
const createCollectorEffect = Effect.fn("collectors.createCollector")(function* (
  id: string,
  type: CollectorType,
  label: string,
  board: AtsBoard | null,
): Effect.fn.Return<
  string,
  BadRequestError | ConflictError | DatabaseError | ConfigError,
  Database
> {
  const pull = isPullCollector(type);

  if (pull && board === null) {
    return yield* new BadRequestError({ message: "A job board collector needs its board." });
  }

  const { secret, secretHash } = pull ? { secret: "", secretHash: null } : newSecret();
  const written = yield* dbQuery(
    (db) =>
      db
        .insert(collectors)
        .values({ id, type, label, secretHash, board: pull ? board : null })
        .onConflictDoNothing()
        .returning({ id: collectors.id }),
    "Could not create collector.",
  ).pipe(
    Effect.catchTag("DatabaseError", (error): Effect.Effect<never, ConflictError | DatabaseError> =>
      isUniqueViolation(error)
        ? new ConflictError({ message: `Collector "${id}" exists.`, cause: error })
        : error,
    ),
  );

  if (written.length === 0) {
    return yield* new ConflictError({ message: `Collector "${id}" exists.` });
  }

  return secret;
});

/** Writes a collector's name and state, and the board of one that reads a board. */
const updateCollectorEffect = Effect.fn("collectors.updateCollector")(function* (
  id: string,
  change: { label: string; active: boolean; board?: AtsBoard },
): Effect.fn.Return<void, NotFoundError | BadRequestError | DatabaseError | ConfigError, Database> {
  const { board, ...rest } = change;
  const outcome = yield* dbQuery<UpdateCollectorOutcome>(async (tx) => {
    const [rows] = await tx.batch([
      tx.select({ type: collectors.type }).from(collectors).where(eq(collectors.id, id)),
      tx
        .update(collectors)
        .set({ ...rest, ...(board === undefined ? {} : { board }), updatedAt: new Date() })
        .where(
          and(
            eq(collectors.id, id),
            board === undefined ? undefined : eq(collectors.type, "ats-board"),
          ),
        ),
    ]);
    const [row] = rows;
    if (!row) return { _tag: "notFound" };
    if (board !== undefined && !isPullCollector(row.type)) return { _tag: "invalidBoard" };
    return { _tag: "updated" };
  }, "Could not update collector.");

  if (outcome._tag === "notFound") {
    return yield* notFound(id);
  }

  if (outcome._tag === "invalidBoard") {
    return yield* new BadRequestError({ message: "Only a job board collector has a board." });
  }

  return undefined;
});

/** Replaces the secret; whatever sends with the old one is refused from now on. */
const renewSecretEffect = Effect.fn("collectors.renewSecret")(function* (
  id: string,
): Effect.fn.Return<
  string,
  NotFoundError | BadRequestError | DatabaseError | ConfigError,
  Database
> {
  const outcome = yield* dbQuery<RenewSecretOutcome>(async (tx) => {
    const { secret, secretHash } = newSecret();
    const [rows] = await tx.batch([
      tx.select({ type: collectors.type }).from(collectors).where(eq(collectors.id, id)),
      tx
        .update(collectors)
        .set({ secretHash, updatedAt: new Date() })
        .where(and(eq(collectors.id, id), eq(collectors.type, "linkedin-email"))),
    ]);
    const [row] = rows;
    if (!row) return { _tag: "notFound" };
    if (isPullCollector(row.type)) return { _tag: "pullCollector" };
    return { _tag: "renewed", secret };
  }, "Could not renew collector secret.");

  if (outcome._tag === "notFound") {
    return yield* notFound(id);
  }

  if (outcome._tag === "pullCollector") {
    return yield* new BadRequestError({
      message: "The admin runs this collector itself: it has no secret.",
    });
  }

  return outcome.secret;
});

/** Deletes a collector; the postings it found stay, as if added by hand. */
const deleteCollectorEffect = Effect.fn("collectors.deleteCollector")(function* (
  id: string,
): Effect.fn.Return<void, NotFoundError | DatabaseError | ConfigError, Database> {
  const deleted = yield* dbQuery(
    (db) => db.delete(collectors).where(eq(collectors.id, id)).returning({ id: collectors.id }),
    "Could not delete collector.",
  );

  if (deleted.length === 0) {
    return yield* notFound(id);
  }

  return undefined;
});

/** Whether the request carries the collector's secret as `Authorization: Bearer <secret>`. */
function hasSecret(request: Request, secretHash: string): boolean {
  const given = /^Bearer (.+)$/u.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  const encoder = new TextEncoder();
  const expected = encoder.encode(secretHash);
  const actual = encoder.encode(hashSecret(given));

  return given !== "" && actual.length === expected.length && timingSafeEqual(actual, expected);
}

interface CollectorRun {
  found: number;
  added: number;
  /** New postings dismissed because their board no longer lists them. */
  closed: number;
}

/** Notes a run on the collector: what it was sent, or why it failed. */
const noteRunEffect = Effect.fn("collectors.noteRun")((
  id: string,
  run: { found: number; added: number; error: string },
): Effect.Effect<void, DatabaseError | ConfigError, Database> => {
  return dbQuery(
    (db) =>
      db
        .update(collectors)
        .set({
          lastRunAt: new Date(),
          lastFound: run.found,
          lastAdded: run.added,
          lastError: run.error,
        })
        .where(eq(collectors.id, id)),
    "Could not record collector run.",
  ).pipe(Effect.asVoid);
});

/**
 * What a collector is sent: checks its secret, reads the body with the
 * collector's type and stores the postings. Notes the run on the collector,
 * a failed one with its reason.
 */
const receiveEffect = Effect.fn("collectors.receive")(function* (
  id: string,
  request: Request,
): Effect.fn.Return<
  CollectorRun,
  UnauthorizedError | ConflictError | BadRequestError | DatabaseError | ConfigError,
  AppServices
> {
  const started = yield* Clock.currentTimeMillis;
  const [row] = yield* dbQuery(
    (db) => db.select().from(collectors).where(eq(collectors.id, id)),
    "Could not load collector.",
  ).pipe(stored.collectors);

  // An unknown id, one nothing sends to and a wrong secret answer alike, so
  // the endpoint gives nothing away.
  if (
    row === undefined ||
    isPullCollector(row.type) ||
    row.secretHash === null ||
    !hasSecret(request, row.secretHash)
  ) {
    return yield* new UnauthorizedError({ message: "Unauthorized." });
  }

  if (!row.active) {
    return yield* new ConflictError({ message: `Collector "${id}" is paused.` });
  }

  const collectorType = row.type;

  return yield* Effect.gen(function* () {
    const body = yield* readJsonEffect(request);
    const found = yield* PUSH_COLLECTORS[collectorType].readEffect(body);
    const added = yield* addPostingsEffect(found, id);
    const now = yield* Clock.currentTimeMillis;

    // Describes the companies of new postings; a source that fails never fails the run.
    yield* checkCompaniesQuietlyEffect({ deadline: now + 20_000 });
    // Mails without a single job usually mean the mail's shape changed.
    yield* noteRunEffect(id, {
      found: found.length,
      added: added.length,
      error: found.length === 0 ? "Found no jobs in what was sent." : "",
    });
    // Then scores them, after the response where the request allows it.
    yield* scoreSoonEffect(added, { started });

    return { found: found.length, added: added.length, closed: 0 };
  }).pipe(
    Effect.tapError((error) =>
      noteRunEffect(id, {
        found: 0,
        added: 0,
        error: runErrorMessage(error),
      }).pipe(Effect.ignore),
    ),
  );
});

/** What a run of a board changed; `added` are the new postings' ids. */
interface BoardRun {
  run: CollectorRun;
  added: string[];
}

/**
 * Stores what a board lists in one batch: the jobs that pass the filters, the
 * end of those it no longer lists, and the note on the collector. Stores
 * nothing if another run took the board over (409).
 */
const storeBoardEffect = Effect.fn("collectors.storeBoard")(function* (
  claim: JobClaim,
  collectorId: string,
  listed: FoundPosting[],
  found: FoundPosting[],
): Effect.fn.Return<BoardRun, ConflictError | DatabaseError | ConfigError, Database> {
  const now = yield* Clock.currentTimeMillis;

  return yield* dbQuery(async (db) => {
    const { ids, existing, writes } = addPostings(db, found, collectorId);
    const [, old, , , closed, ...written] = await db.batch([
      requireOwned(db, claim),
      existing,
      // Before the writes, so it counts the ids that are new.
      db
        .update(collectors)
        .set({
          lastRunAt: new Date(now),
          lastFound: found.length,
          lastAdded: sql`${ids.length} - (select count(*) from ${jobPostings}
              where ${jobPostings}.id in (select value from json_each(${JSON.stringify(ids)})))`,
          // A board without a single job most likely moved or was renamed.
          lastError: listed.length === 0 ? "The board lists no jobs." : "",
        })
        .where(eq(collectors.id, collectorId)),
      markDone(db, [claim], now),
      dismissClosed(
        db,
        collectorId,
        listed.map((posting) => posting.externalId),
        now,
      ),
      ...writes,
    ]);
    const added = newIds(old, written);

    return { run: { found: found.length, added: added.length, closed: closed.length }, added };
  }, "Could not save the board's job postings.").pipe(
    Effect.catchTag("DatabaseError", (error) =>
      Effect.gen(function* () {
        return (yield* lostClaimEffect(claim))
          ? yield* new ConflictError({ message: "Another run took this board over." })
          : yield* error;
      }),
    ),
  );
});

/**
 * Reads a job board collector's board: stores the jobs that pass its
 * filters and dismisses new postings of jobs the board no longer lists.
 * Notes the run on the collector, a failed one with its reason. Leaves the
 * companies and scores to the caller. Undefined where another run reads the
 * board, or did since `row` was read.
 */
const runBoardEffect = Effect.fn("collectors.runBoard")((
  row: CollectorRow,
  { deadline, ...options }: ClaimOptions & { deadline: number },
): Effect.Effect<
  BoardRun | undefined,
  | BadRequestError
  | NotFoundError
  | ConflictError
  | ExternalFetchError
  | DatabaseError
  | ConfigError,
  Database
> => {
  const board = boardOf(row);
  // Every run opens a new window, so the last one is part of the input.
  const revision = revisionOf(row.board, row.lastRunAt?.getTime() ?? 0);

  return runJobEffect("board", { entity: row.id, revision }, options, (claim) =>
    Effect.gen(function* () {
      if (board === null) {
        return yield* new BadRequestError({ message: "The collector has no board." });
      }

      const listed = yield* retryTransientEffect(readBoardEffect(board), {
        deadline,
        minMs: MIN_READ_MS,
        timedOut: () => new ExternalFetchError({ message: "The board did not answer in time." }),
      });
      const found = listed.filter((posting) => matchesBoard(posting, board));

      return yield* storeBoardEffect(claim, row.id, listed, found);
    }).pipe(
      Effect.tapError((error) =>
        noteFailedBoardEffect(claim, runErrorMessage(error)).pipe(Effect.ignore),
      ),
    ),
  );
});

/** Notes why a board run failed, unless another run took the board over. */
const noteFailedBoardEffect = Effect.fn("collectors.noteFailedBoard")(function* (
  claim: JobClaim,
  error: string,
): Effect.fn.Return<void, DatabaseError | ConfigError, Database> {
  const now = yield* Clock.currentTimeMillis;

  yield* dbQuery(
    (db) =>
      db
        .update(collectors)
        .set({ lastRunAt: new Date(now), lastFound: 0, lastAdded: 0, lastError: error })
        .where(and(eq(collectors.id, claim.entity), owned(claim, claim.entity))),
    "Could not record collector run.",
  );
});

/** Runs a collector the admin runs itself, now ("Run now"), also a paused one. */
const runCollectorEffect = Effect.fn("collectors.runCollector")(function* (
  id: string,
): Effect.fn.Return<
  CollectorRun,
  | NotFoundError
  | BadRequestError
  | ConflictError
  | ExternalFetchError
  | DatabaseError
  | ConfigError,
  AppServices
> {
  const started = yield* Clock.currentTimeMillis;
  const row = yield* requireRowEffect(id);

  if (!isPullCollector(row.type)) {
    return yield* new BadRequestError({
      message: "This collector is sent to: it doesn't run on its own.",
    });
  }

  const outcome = yield* runBoardEffect(row, {
    readAt: started,
    deliberate: true,
    deadline: started + 20_000,
  });

  if (outcome === undefined) {
    return yield* new ConflictError({ message: "This collector is running already." });
  }

  const { run, added } = outcome;
  const now = yield* Clock.currentTimeMillis;

  yield* checkCompaniesQuietlyEffect({ deadline: now + 15_000 });
  yield* scoreSoonEffect(added, { started });

  return run;
});

interface DueRun {
  /** e.g. "acme-jobs: 3 found, 1 new, 0 closed". */
  ran: string[];
  failed: { name: string; error: string }[];
  /** Out of time; the next run takes them. */
  left: string[];
}

/**
 * Runs every active job board collector whose last run is older than
 * BOARD_INTERVAL_MS, one at a time, until the deadline. For the scheduled
 * job, which describes the new postings' companies after.
 */
const runDueCollectorsEffect = Effect.fn("collectors.runDueCollectors")(function* ({
  deadline,
}: {
  deadline: number;
}): Effect.fn.Return<DueRun, DatabaseError | ConfigError, Database> {
  const now = yield* Clock.currentTimeMillis;
  const due = yield* dbQuery(
    (db) =>
      db
        .select()
        .from(collectors)
        .where(
          and(
            eq(collectors.type, "ats-board"),
            eq(collectors.active, true),
            or(
              isNull(collectors.lastRunAt),
              lt(collectors.lastRunAt, new Date(now - BOARD_INTERVAL_MS)),
            ),
          ),
        )
        .orderBy(asc(collectors.lastRunAt)),
    "Could not list due collectors.",
  ).pipe(stored.collectors);
  const result: DueRun = { ran: [], failed: [], left: [] };

  // One at a time on purpose: the deadline is checked before each board.
  yield* Effect.forEach(
    due,
    (row) =>
      Effect.gen(function* () {
        const current = yield* Clock.currentTimeMillis;

        if (current > deadline) {
          result.left.push(row.id);

          return;
        }

        const outcome = yield* Effect.result(runBoardEffect(row, { readAt: now, deadline }));

        if (Result.isFailure(outcome)) {
          result.failed.push({
            name: row.id,
            error: runErrorMessage(outcome.failure),
          });
        } else if (outcome.success !== undefined) {
          const { run } = outcome.success;

          result.ran.push(`${row.id}: ${run.found} found, ${run.added} new, ${run.closed} closed`);
        }
      }),
    { concurrency: 1, discard: true },
  );

  return result;
});

/** Reads every posting a collector found again from its stored input; answers how many it read. */
const rereadCollectorEffect = Effect.fn("collectors.rereadCollector")(function* (
  id: string,
): Effect.fn.Return<number, NotFoundError | DatabaseError | ConfigError, Database> {
  const row = yield* requireRowEffect(id);
  const board = boardOf(row);
  const postings = yield* postingsWithRawEffect(id);
  const reread = postings.flatMap((posting) => {
    const found = isPullCollector(row.type)
      ? board === null
        ? undefined
        : rereadBoardJob(posting.raw, board)
      : PUSH_COLLECTORS[row.type].reread(posting.raw, posting.externalId);

    return found === undefined ? [] : [{ id: posting.id, found }];
  });

  yield* updateFoundBatchEffect(reread);

  return reread.length;
});

export {
  createCollectorEffect,
  deleteCollectorEffect,
  listCollectorsEffect,
  receiveEffect,
  renewSecretEffect,
  rereadCollectorEffect,
  runCollectorEffect,
  runDueCollectorsEffect,
  updateCollectorEffect,
};
export type { CollectorRun, DueRun };
