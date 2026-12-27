import { Cause, type Context, Effect, Exit, type Option, Tracer } from "effect";
import {
  type Failure,
  type Field,
  errorOf,
  failureOf,
  isCode,
  safeField,
  thrown,
} from "./fields.ts";

/** Where an error came up first: the innermost span it ended, and what it was there. */
interface Origin extends Failure {
  readonly failedIn: string;
}

const origins = new WeakMap<object, Origin>();

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

/** For an error made from another one, as the contract's errors are: it came up where that one did. */
function sameOrigin<E extends object>(from: object, to: E): E {
  const origin = origins.get(from);

  if (origin !== undefined) {
    origins.set(to, origin);
  }

  return to;
}

/** Stands for the real error in an exported span: the exporter writes out message and stack. */
class SpanFailure extends Error {
  constructor({ at, error, reason }: Failure) {
    super([error, reason, at].filter((part) => part !== undefined).join(" "));
    this.name = "Failure";
    this.stack = `${this.name}: ${this.message}`;
  }
}

/** A span that takes in codes and numbers alone, whoever writes to it. */
class SafeSpan implements Tracer.Span {
  readonly _tag = "Span";
  readonly name: string;
  readonly #inner: Tracer.Span;

  constructor(inner: Tracer.Span) {
    this.#inner = inner;
    this.name = inner.name;
  }

  get spanId(): string {
    return this.#inner.spanId;
  }

  get traceId(): string {
    return this.#inner.traceId;
  }

  get parent(): Option.Option<Tracer.AnySpan> {
    return this.#inner.parent;
  }

  get annotations(): Context.Context<never> {
    return this.#inner.annotations;
  }

  get status(): Tracer.SpanStatus {
    return this.#inner.status;
  }

  get attributes(): ReadonlyMap<string, unknown> {
    return this.#inner.attributes;
  }

  get links(): readonly Tracer.SpanLink[] {
    return this.#inner.links;
  }

  get sampled(): boolean {
    return this.#inner.sampled;
  }

  get kind(): Tracer.SpanKind {
    return this.#inner.kind;
  }

  end(endTime: bigint, exit: Exit.Exit<unknown, unknown>): void {
    if (Exit.isSuccess(exit)) {
      // A request answered with a 5xx fails its span, though no error is left by then.
      const failed = this.attributes.get("outcome") === "failed";
      const error = this.attributes.get("error");

      this.#inner.end(
        endTime,
        failed ? Exit.die(new SpanFailure({ error: isCode(error) ? error : "failed" })) : Exit.void,
      );

      return;
    }

    const failure = failureOf(exit.cause) ?? { error: "unknown" };
    const error = errorOf(exit.cause);

    if (isObject(error) && !origins.has(error)) {
      origins.set(error, { ...failure, failedIn: this.name });
    }

    this.#inner.end(
      endTime,
      Cause.hasInterruptsOnly(exit.cause) ? exit : Exit.die(new SpanFailure(failure)),
    );
  }

  attribute(key: string, value: unknown): void {
    const safe: Field | undefined = safeField(key, value);

    if (safe !== undefined) {
      this.#inner.attribute(key, safe);
    }
  }

  /** Dropped: an event has a name and attributes of its own. The log has our events. */
  event(): void {}

  /** Dropped, for their attributes. */
  addLinks(): void {}
}

/** Wraps a tracer, so nothing but names, codes and times reaches it. */
function safeTracer(inner: Tracer.Tracer): Tracer.Tracer {
  return Tracer.make({
    span: (options) =>
      new SafeSpan(
        inner.span({
          ...options,
          name: isCode(options.name) ? options.name : "unnamed",
          links: [],
        }),
      ),
    ...(inner.context && { context: inner.context }),
  });
}

/** An error in codes, with the span it came up in where one is known. */
function explain(error: unknown): Failure | Origin {
  return (isObject(error) ? origins.get(error) : undefined) ?? thrown(error);
}

/** Notes on the current span why its work failed, for the event that ends the request. */
function noteError(error: unknown): Effect.Effect<void> {
  return Effect.annotateCurrentSpan({ ...explain(error) });
}

export { explain, noteError, safeTracer, sameOrigin };
