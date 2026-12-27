import { Effect, Fiber, Logger, Result } from "effect";
import { TestClock } from "effect/testing";
import { setImmediate } from "node:timers/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type ClaimOptions,
  type JobClaim,
  claimJobsEffect,
  failJobsEffect,
  markDone,
  reconcileJobsEffect,
  revisionOf,
  runJobEffect,
} from "../src/background-jobs.ts";
import { type Database, DatabaseLive, dbQuery } from "../src/effect/db.ts";
import { type AppError, DatabaseError, ExternalFetchError } from "../src/effect/errors.ts";
import { retryTransientEffect } from "../src/retry.ts";
import { LocalD1, migratedDatabase } from "./fixtures/local-d1.ts";

const bindings = vi.hoisted((): { DB?: unknown } => ({}));
vi.mock("../src/bindings.ts", () => ({ getBindings: async () => bindings }));

const START = Date.parse("2026-03-01T12:00:00Z");
const MINUTE = 60_000;
const PRIVATE = "private-value";
const A = revisionOf("a");
const B = revisionOf("b");

let sqlite = migratedDatabase();
let logs: string[] = [];

beforeEach(() => {
  sqlite = migratedDatabase();
  bindings.DB = new LocalD1(sqlite);
  logs = [];
});

/** Runs with a clock that only moves when told, from START. */
function run<A, E>(effect: Effect.Effect<A, E, Database>): Promise<A> {
  const logger = Logger.make(({ message }) => {
    logs.push(JSON.stringify(message));
  });

  return Effect.runPromise(
    Effect.andThen(TestClock.setTime(START), effect).pipe(
      Effect.provide([TestClock.layer(), DatabaseLive, Logger.layer([logger])]),
    ),
  );
}

function claim(revision: string, options: Partial<ClaimOptions> = {}, entity = "one") {
  return Effect.gen(function* () {
    const readAt =
      options.readAt ?? (yield* TestClock.testClockWith((clock) => clock.currentTimeMillis));
    const [first] = yield* claimJobsEffect("score", [{ entity, revision }], { ...options, readAt });

    return first;
  });
}

function won(held: JobClaim | undefined): JobClaim {
  if (held === undefined) {
    throw new Error("Expected a claim.");
  }

  return held;
}

function finish(held: JobClaim, now: number) {
  return dbQuery((db) => markDone(db, [held], now));
}

function rows() {
  return sqlite
    .prepare(
      "select entity, revision, status, error, attempts from background_jobs order by entity",
    )
    .all();
}

function attempt(
  work: (held: JobClaim) => Effect.Effect<void, AppError, Database>,
  unsafe: boolean,
) {
  return Effect.result(
    runJobEffect("score", { entity: "one", revision: A }, { readAt: START, unsafe }, work),
  );
}

const timedOut = () => new ExternalFetchError({ message: "Timed out." });

/** A call failing with each error in turn, then succeeding; notes when it was called. */
function flaky(...errors: ExternalFetchError[]) {
  const calls: number[] = [];
  const call = Effect.gen(function* () {
    const now = yield* TestClock.testClockWith((clock) => clock.currentTimeMillis);
    const error = errors[calls.length];
    calls.push(now - START);

    return error === undefined ? "answer" : yield* error;
  });

  return { call, calls };
}

function outcome(call: Effect.Effect<string, ExternalFetchError>, budget: number, minMs = 1000) {
  return run(
    Effect.gen(function* () {
      const fiber = yield* Effect.forkChild(
        Effect.result(retryTransientEffect(call, { deadline: START + budget, minMs, timedOut })),
      );
      yield* TestClock.adjust(10 * MINUTE);

      return yield* Fiber.join(fiber);
    }),
  );
}

describe("the ledger's constraints", () => {
  const valid = {
    kind: "score",
    entity: "one",
    revision: A,
    owner: "me",
    status: "running",
    unsafe: 0,
    attempts: 1,
    error: "",
    started_at: 1,
    expires_at: 2,
    next_at: null,
    finished_at: null,
  };

  function insert(change: Record<string, string | number | null>) {
    const row = { ...valid, ...change };
    sqlite
      .prepare(
        `insert into background_jobs(${Object.keys(row).join(",")}) values (${Object.keys(row)
          .map(() => "?")
          .join(",")})`,
      )
      .run(...Object.values(row));
  }

  it.each([
    ["kind", { kind: "other" }],
    ["entity", { entity: " " }],
    ["revision", { revision: "ABC" }],
    ["owner", { owner: "" }],
    ["status", { status: "lost" }],
    ["unsafe", { unsafe: 2 }],
    ["attempts", { attempts: -1 }],
    ["error", { status: "failed", expires_at: null, finished_at: 2, next_at: 3, error: PRIVATE }],
    ["state", { status: "done" }],
    ["state", { status: "failed", expires_at: null, finished_at: 2, next_at: 3 }],
  ])("refuses a bad %s", (name, change) => {
    expect(() => {
      insert(change);
    }).toThrow(`background_jobs_${name}_check`);
  });

  it("keeps one row per piece of work", () => {
    insert({});
    expect(() => {
      insert({ owner: "other" });
    }).toThrow(/UNIQUE/u);
  });
});

describe("claims", () => {
  it("lets one of two racing runs win, and tells the other nothing was claimed", async () => {
    const claims = await run(Effect.all([claim(A), claim(A)], { concurrency: "unbounded" }));

    expect(claims.filter((held) => held !== undefined)).toHaveLength(1);
    expect(rows()).toMatchObject([{ status: "running", attempts: 1 }]);
  });

  it("claims the free part of a group", async () => {
    const claims = await run(
      Effect.gen(function* () {
        yield* claim(A, {}, "one");

        return yield* claimJobsEffect(
          "score",
          ["one", "two", "three"].map((entity) => ({ entity, revision: A })),
          { readAt: START },
        );
      }),
    );

    expect(claims.map((held) => held.entity).toSorted()).toEqual(["three", "two"]);
  });

  it("skips work done since the state was read, and repeats it for a later read", async () => {
    await run(
      Effect.gen(function* () {
        const first = won(yield* claim(A));
        yield* TestClock.adjust(1000);
        yield* finish(first, START + 1000);
        yield* TestClock.adjust(1000);

        expect(yield* claim(A, { readAt: START })).toBeUndefined();
        expect(yield* claim(A, { readAt: START, deliberate: true })).toBeUndefined();
        // A new intent: the state read after it was done says it is due again.
        expect(won(yield* claim(A)).attempts).toBe(1);
      }),
    );
  });

  it("starts a deliberate rerun only after the active one ended", async () => {
    await run(
      Effect.gen(function* () {
        const active = won(yield* claim(A));
        yield* TestClock.adjust(1000);
        expect(yield* claim(A, { deliberate: true })).toBeUndefined();
        yield* finish(active, START + 1000);
        yield* TestClock.adjust(1000);
        expect(yield* claim(A, { deliberate: true })).toBeDefined();
      }),
    );
  });

  it("gives a changed input a new claim and takes it from the old one", async () => {
    await run(
      Effect.gen(function* () {
        const old = won(yield* claim(A));
        yield* TestClock.adjust(1000);
        yield* claim(B);
        yield* finish(old, START + 2000);
        expect(rows()).toMatchObject([{ revision: B, status: "running" }]);

        // A run that read the old input can't take it back.
        expect(yield* claim(A, { readAt: START })).toBeUndefined();
      }),
    );
  });

  it("lets a later run take over an expired claim, and ignores its old owner", async () => {
    await run(
      Effect.gen(function* () {
        const gone = won(yield* claim(A));
        yield* TestClock.adjust(MINUTE);
        expect(yield* claim(A)).toBeUndefined();
        yield* TestClock.adjust(MINUTE);
        const next = won(yield* claim(A));
        expect(next.attempts).toBe(2);

        yield* finish(gone, START + 3 * MINUTE);
        yield* failJobsEffect([gone], { code: "timeout" });
        expect(rows()).toMatchObject([{ status: "running", error: "" }]);
        yield* finish(next, START + 3 * MINUTE);
        expect(rows()).toMatchObject([{ status: "done", attempts: 2 }]);
      }),
    );
  });

  it("holds an unsafe attempt that vanished for review", async () => {
    await run(
      Effect.gen(function* () {
        yield* claim(A, { unsafe: true });
        yield* TestClock.adjust(3 * MINUTE);
        expect(yield* claim(A, { unsafe: true })).toBeUndefined();
        expect(yield* reconcileJobsEffect()).toEqual([
          { kind: "score", status: "uncertain", error: "interrupted", count: 1 },
        ]);
        yield* TestClock.adjust("90 days");
        yield* reconcileJobsEffect();
        expect(yield* claim(A, { unsafe: true })).toBeUndefined();
        expect(yield* claim(A, { unsafe: true, deliberate: true })).toBeDefined();
      }),
    );
  });

  it("waits longer after each failure, and at least as long as asked", async () => {
    await run(
      Effect.gen(function* () {
        yield* failJobsEffect([won(yield* claim(A))], { code: "upstream" });
        yield* TestClock.adjust(9 * MINUTE);
        expect(yield* claim(A)).toBeUndefined();
        yield* TestClock.adjust(MINUTE);
        yield* failJobsEffect([won(yield* claim(A))], { code: "upstream" });
        yield* TestClock.adjust(19 * MINUTE);
        expect(yield* claim(A)).toBeUndefined();
        yield* TestClock.adjust(MINUTE);
        const now = START + 30 * MINUTE;
        yield* failJobsEffect([won(yield* claim(A))], {
          code: "rate-limited",
          retryAt: now + 120 * MINUTE,
        });
        yield* TestClock.adjust(119 * MINUTE);
        expect(yield* claim(A)).toBeUndefined();
        yield* TestClock.adjust(MINUTE);
        expect(yield* claim(A)).toBeDefined();
      }),
    );
  });

  it("gives deferred work back at once and doesn't count it", async () => {
    await run(
      Effect.gen(function* () {
        yield* failJobsEffect([won(yield* claim(A))], { code: "deferred" });
        expect(yield* reconcileJobsEffect()).toEqual([]);
        expect(won(yield* claim(A)).attempts).toBe(1);
      }),
    );
    expect(logs).toEqual([]);
  });

  it("drops finished rows after 30 days", async () => {
    await run(
      Effect.gen(function* () {
        yield* finish(won(yield* claim(A, {}, "done")), START);
        yield* failJobsEffect([won(yield* claim(A, {}, "failed"))], { code: "upstream" });
        yield* TestClock.adjust("29 days");
        yield* reconcileJobsEffect();
        expect(rows()).toHaveLength(2);
        yield* TestClock.adjust("2 days");
        yield* reconcileJobsEffect();
        expect(rows()).toEqual([]);
      }),
    );
  });
});

describe("runJobEffect", () => {
  it("records a failure as a code, never its message or cause", async () => {
    const error = new ExternalFetchError({
      message: PRIVATE,
      url: `https://example.com/${PRIVATE}`,
      upstreamStatus: 429,
      cause: new Error(PRIVATE),
    });
    const result = await run(attempt(() => Effect.fail(error), false));

    expect(Result.isFailure(result) && result.failure).toBe(error);
    expect(rows()).toMatchObject([{ status: "failed", error: "rate-limited" }]);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain("rate-limited");
    expect(logs.join("")).not.toContain(PRIVATE);
    expect(JSON.stringify(sqlite.prepare("select * from background_jobs").all())).not.toContain(
      PRIVATE,
    );
  });

  it("retries safe work whose write failed, and holds paid work", async () => {
    const lost = new DatabaseError({ message: "Lost." });

    await run(attempt(() => Effect.fail(lost), false));
    expect(rows()).toMatchObject([{ status: "failed", error: "internal" }]);
    sqlite.exec("delete from background_jobs");
    await run(attempt(() => Effect.fail(lost), true));
    expect(rows()).toMatchObject([{ status: "uncertain", error: "internal" }]);
  });

  it("keeps work done whose answer got lost after the commit", async () => {
    await run(
      attempt(
        (held) =>
          Effect.andThen(finish(held, START), Effect.fail(new DatabaseError({ message: "Lost." }))),
        true,
      ),
    );
    expect(rows()).toMatchObject([{ status: "done", error: "" }]);
  });

  it("records an interrupted attempt", async () => {
    await run(
      Effect.gen(function* () {
        const fiber = yield* Effect.forkChild(attempt(() => Effect.never, false));
        while (rows().length === 0) {
          yield* Effect.promise(() => setImmediate());
        }
        yield* Fiber.interrupt(fiber);
      }),
    );
    expect(rows()).toMatchObject([{ status: "failed", error: "interrupted" }]);
  });
});

describe("retryTransientEffect", () => {
  const busy = new ExternalFetchError({ message: "Busy.", transient: true });

  it("succeeds after transient failures, backing off", async () => {
    const { call, calls } = flaky(busy, busy);

    expect(Result.getOrThrow(await outcome(call, MINUTE))).toBe("answer");
    expect(calls).toHaveLength(3);
    const [first = -1, second = -1, third = -1] = calls;
    expect(first).toBe(0);
    expect(second).toBeGreaterThanOrEqual(400);
    expect(second).toBeLessThanOrEqual(600);
    expect(third - second).toBeGreaterThanOrEqual(800);
    expect(third - second).toBeLessThanOrEqual(1200);
  });

  it("gives up after two retries, and at once on a lasting failure", async () => {
    const often = flaky(busy, busy, busy, busy);
    expect(Result.isFailure(await outcome(often.call, MINUTE))).toBe(true);
    expect(often.calls).toHaveLength(3);

    const lasting = flaky(new ExternalFetchError({ message: "Gone.", upstreamStatus: 404 }));
    expect(Result.isFailure(await outcome(lasting.call, MINUTE))).toBe(true);
    expect(lasting.calls).toEqual([0]);
  });

  it("waits as long as asked, or leaves it to a later run", async () => {
    const asked = new ExternalFetchError({
      message: "Slow down.",
      transient: true,
      retryAfterMs: 7000,
    });
    const patient = flaky(asked);
    expect(Result.isSuccess(await outcome(patient.call, MINUTE))).toBe(true);
    expect(patient.calls).toEqual([0, 7000]);

    const short = flaky(asked);
    expect(Result.isFailure(await outcome(short.call, 7999))).toBe(true);
    expect(short.calls).toEqual([0]);
  });

  it("stops a repeated call at the deadline", async () => {
    let calls = 0;
    const call = Effect.suspend(() => {
      calls += 1;
      return calls === 1 ? Effect.fail(busy) : Effect.never;
    });
    const result = await outcome(call, 5000);

    expect(Result.isFailure(result) && result.failure.message).toBe("Timed out.");
    expect(calls).toBe(2);
  });
});
