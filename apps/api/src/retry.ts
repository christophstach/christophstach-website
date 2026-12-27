import { Clock, Duration, Effect, Schedule } from "effect";

// Retries inside one run, for calls that are safe to repeat. Anything longer
// waits in the ledger (background-jobs.ts) for a later run.

/** What a failure says about trying again; see ExternalFetchError and AiScoringError. */
interface Retryable {
  /** The other side had a passing problem; the same call may work in a moment. */
  readonly transient?: boolean | undefined;
  /** How long the other side asks to be left alone. */
  readonly retryAfterMs?: number | undefined;
}

const MAX_RETRIES = 2;
const FIRST_WAIT = "500 millis" as const;

/** Errors that say nothing about it (a missing board, a lost claim) aren't worth repeating. */
function isTransient(error: object): boolean {
  return "transient" in error && error.transient === true;
}

function askedWait(error: object): number {
  return "retryAfterMs" in error && typeof error.retryAfterMs === "number" ? error.retryAfterMs : 0;
}

/** Reads `Retry-After`: seconds, or a date. */
function retryAfter(response: Response, now: number): number | undefined {
  const header = response.headers.get("retry-after")?.trim() ?? "";

  if (/^\d+$/u.test(header)) {
    return Number(header) * 1000;
  }

  const date = Date.parse(header);

  return Number.isNaN(date) ? undefined : Math.max(0, date - now);
}

/** For the error of a refused request: its status, and whether trying again helps. */
function refusalEffect(
  response: Response,
): Effect.Effect<Retryable & { readonly upstreamStatus: number }> {
  return Effect.map(Clock.currentTimeMillis, (now) => ({
    upstreamStatus: response.status,
    transient: response.status === 408 || response.status === 429 || response.status >= 500,
    retryAfterMs: retryAfter(response, now),
  }));
}

/**
 * Repeats a call after a transient failure: at most twice, after 0.5 and 1 s
 * give or take, or as long as the other side asks. It gives up when the wait
 * leaves less than `minMs` before the deadline, and stops a repeated call at
 * the deadline. `before` runs before each repeat, e.g. to extend a claim.
 */
function retryTransientEffect<A, E extends object, R, E2 extends object = never, R2 = never>(
  call: Effect.Effect<A, E, R>,
  {
    deadline,
    minMs,
    timedOut,
    before = Effect.void,
  }: {
    deadline: number;
    minMs: number;
    /** The failure of a repeated call the deadline stopped. */
    timedOut: () => E;
    before?: Effect.Effect<void, E2, R2>;
  },
): Effect.Effect<A, E | E2, R | R2> {
  const schedule = Schedule.exponential(FIRST_WAIT).pipe(
    Schedule.jittered,
    Schedule.upTo({ times: MAX_RETRIES }),
    Schedule.while(({ input }: Schedule.Metadata<unknown, E | E2>) => isTransient(input)),
    Schedule.modifyDelay(({ input, duration }) =>
      Effect.succeed(Math.max(Duration.toMillis(duration), askedWait(input))),
    ),
    Schedule.while(({ duration, now }) => now + Duration.toMillis(duration) + minMs <= deadline),
  );

  return Effect.suspend(() => {
    let repeated = false;

    return Effect.suspend((): Effect.Effect<A, E | E2, R | R2> => {
      if (!repeated) {
        repeated = true;

        return call;
      }

      return Effect.gen(function* () {
        yield* before;

        const now = yield* Clock.currentTimeMillis;

        return yield* call.pipe(
          Effect.timeoutOrElse({
            duration: Duration.millis(Math.max(0, deadline - now)),
            orElse: () => Effect.fail(timedOut()),
          }),
        );
      });
    }).pipe(Effect.retry(schedule));
  });
}

export { refusalEffect, retryTransientEffect };
