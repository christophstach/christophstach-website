import {
  Clock,
  Context,
  Effect,
  Exit,
  Layer,
  Option,
  References,
  Result,
  Scope,
  Tracer,
} from "effect";
import { FetchHttpClient } from "effect/http";
import { OtlpExporter, OtlpSerialization, OtlpTracer } from "effect/observability";
import { type ExportSettings, readExportSettings } from "./export-settings.ts";
import { safeFields, thrown } from "./fields.ts";
import { TelemetryLogger } from "./logger.ts";
import { noteError, safeTracer } from "./tracer.ts";

/** An export ends after this long, answered or not. Work after an answer has 30 s in all. */
const EXPORT_MS = 2000;

interface Worker {
  readonly worker: "api" | "site";
  /** Read for the export's settings alone. */
  readonly bindings: unknown;
  /** `ctx.waitUntil`. */
  readonly waitUntil: (work: Promise<unknown>) => void;
}

/** One request or run of the schedule, from start to finish. */
interface Operation {
  /** From the code or the contract, never an address: "adminReads.cvs". */
  readonly name: string;
  readonly method?: string;
  /** The span this was asked in, by a caller we trust. */
  readonly parent?: Tracer.AnySpan | undefined;
  readonly event?: "Request completed." | "Schedule completed.";
}

/** What an operation's work runs with. */
interface Observed {
  /** The logger, the tracer and the operation's span, for `Effect.runPromiseWith` and the like. */
  readonly context: Context.Context<never>;
  /** `waitUntil` for work that goes on after the answer: its spans are exported too. */
  readonly keep: (work: Promise<unknown>) => void;
}

interface Exporter {
  readonly tracer: Tracer.Tracer;
  /** Sends what is waiting; the last time, it closes too. Never fails, never takes long. */
  readonly flush: (last: boolean) => Promise<void>;
}

/**
 * An exporter for this request alone: in Workers a request can't use another one's
 * connections or timers. It has no timer; it sends when it is flushed.
 */
function openExporter(
  { url, headers }: ExportSettings,
  worker: Worker["worker"],
  logging: Context.Context<never>,
): Exporter {
  const scope = Scope.makeUnsafe();
  const services = Effect.runSyncWith(logging)(
    Layer.buildWithScope(
      OtlpTracer.layer({
        url,
        headers,
        resource: { serviceName: `christophstach-${worker}` },
        exportInterval: "Infinity",
        shutdownTimeout: 0,
      }).pipe(Layer.provide([OtlpSerialization.layerJson, FetchHttpClient.layer])),
      scope,
    ),
  );
  const flush = Context.get(services, OtlpExporter.Flusher).flush.pipe(
    Effect.timeoutOption(EXPORT_MS),
    Effect.flatMap((sent) =>
      Option.isSome(sent) ? Effect.void : Effect.logWarning("Telemetry export timed out."),
    ),
  );

  return {
    tracer: Context.get(services, Tracer.Tracer),
    flush: (last) =>
      Effect.runPromiseWith(logging)(
        (last ? Effect.ensuring(flush, Scope.close(scope, Exit.void)) : flush).pipe(
          Effect.ignoreCause,
        ),
      ),
  };
}

/** The exporter the bindings ask for, if they ask for one. */
function exporterFor(
  bindings: unknown,
  worker: Worker["worker"],
  logging: Context.Context<never>,
): Exporter | undefined | "invalid" {
  const settings = readExportSettings(bindings);

  if (typeof settings !== "object") {
    return settings;
  }

  try {
    return openExporter(settings, worker, logging);
  } catch {
    // Telemetry never costs a request its answer.
    return "invalid";
  }
}

/** What a response says of its request: "refused" is the caller's doing, "failed" ours. */
function outcomeOf(status: number): "ok" | "refused" | "failed" {
  if (status >= 500) {
    return "failed";
  }

  return status >= 400 ? "refused" : "ok";
}

/**
 * Runs an operation in a span of its own and logs one event when it ends, with its outcome,
 * status and duration, and where it failed. An export only starts then, after the answer.
 * What `run` throws is thrown on as a code: Cloudflare logs it with its message.
 */
async function observe<A extends { readonly status: number }>(
  { bindings, waitUntil, worker }: Worker,
  { event = "Request completed.", method, name, parent }: Operation,
  run: (observed: Observed) => Promise<A>,
): Promise<A> {
  const logging = Context.make(References.CurrentLoggers, new Set([TelemetryLogger])).pipe(
    Context.add(References.CurrentLogAnnotations, { worker, operation: name }),
  );
  const exporter = exporterFor(bindings, worker, logging);
  const sending = exporter === "invalid" ? undefined : exporter;
  // The operation itself, and everything kept.
  let open = 1;

  const done = async (): Promise<void> => {
    open -= 1;
    await sending?.flush(open === 0);
  };
  const keep = (work: Promise<unknown>) => {
    open += 1;
    waitUntil(
      (async () => {
        try {
          // Awaited here, so a failure of `work` is seen as before.
          await work;
        } finally {
          await done();
        }
      })(),
    );
  };

  const observed = Effect.gen(function* () {
    const started = yield* Clock.currentTimeMillis;
    const span = yield* Effect.currentSpan.pipe(Effect.orDie);
    const context = yield* Effect.context();

    if (exporter === "invalid") {
      yield* Effect.logWarning("Telemetry export is misconfigured.");
    }

    const answer = yield* Effect.promise(async (): Promise<Result.Result<A, unknown>> => {
      try {
        return Result.succeed(await run({ context, keep }));
      } catch (error) {
        return Result.fail(error);
      }
    });

    if (Result.isFailure(answer)) {
      yield* noteError(answer.failure);
    }

    const status = Result.isSuccess(answer) ? answer.success.status : undefined;

    yield* Effect.annotateCurrentSpan({
      ...(method === undefined ? {} : { method }),
      ...(status === undefined ? {} : { status }),
      outcome: outcomeOf(status ?? 500),
      durationMs: (yield* Clock.currentTimeMillis) - started,
    });

    const fields = safeFields(Object.fromEntries(span.attributes));

    yield* fields["outcome"] === "failed"
      ? Effect.logError(event, fields)
      : Effect.logInfo(event, fields);

    return answer;
  }).pipe(
    Effect.withSpan(name, {
      kind: "server",
      ...(parent === undefined ? { root: true } : { parent }),
    }),
  );
  const answer = await Effect.runPromiseWith(
    Context.add(logging, Tracer.Tracer, safeTracer(sending?.tracer ?? Tracer.nativeTracer)),
  )(observed);

  if (sending !== undefined) {
    waitUntil(done());
  }

  if (Result.isFailure(answer)) {
    const { error, reason, status } = thrown(answer.failure);
    const why = [error, reason, status].filter((part) => part !== undefined).join(" ");

    throw new Error(`${name} failed: ${why}.`);
  }

  return answer.success;
}

export { observe };
export type { Observed, Operation, Worker };
