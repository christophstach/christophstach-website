import { Cause } from "effect";

// All that telemetry may say, for both Workers. Whatever isn't named here is dropped where
// a line or a span is written, so a new log can't carry content by accident. A new field or
// event is added here, with the shape its values have. docs/observability.md explains them.

type Field = string | number | boolean;

/** A name from the code: an operation, a tag, a reason. No spaces, no "@", no "/". */
function isCode(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z][\w.-]{0,63}$/u.test(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/** Where in the bundle, e.g. "worker.js:12:34". */
function isPlace(value: unknown): value is string {
  return typeof value === "string" && /^[\w.-]{1,80}:\d{1,7}:\d{1,7}$/u.test(value);
}

function isFlag(value: unknown): value is boolean {
  return typeof value === "boolean";
}

const FIELDS: Readonly<Record<string, (value: unknown) => value is Field>> = {
  worker: isCode,
  operation: isCode,
  span: isCode,
  method: isCode,
  outcome: isCode,
  status: isCount,
  durationMs: isCount,
  error: isCode,
  reason: isCode,
  failedIn: isCode,
  at: isPlace,
  stage: isCode,
  kind: isCode,
  code: isCode,
  items: isCount,
  attempts: isCount,
  uncertain: isFlag,
};

/** What an event may be called. Anything else a library or a new line logs is "Unnamed event.". */
const EVENTS: ReadonlySet<string> = new Set([
  "Request completed.",
  "Schedule completed.",
  "Scheduled stage failed.",
  "Page check failed.",
  "Background work failed.",
  "Database query failed.",
  "Stored data is invalid.",
  "Session lookup failed.",
  "Sign-in library failed.",
  "The API answered outside its contract.",
  "Site code failed.",
  "Telemetry export timed out.",
  "Telemetry export is misconfigured.",
  // Effect's OTLP exporter, after a refused or failed export.
  "Disabling exporter for 60 seconds",
]);

function eventName(message: unknown): string {
  return typeof message === "string" && EVENTS.has(message) ? message : "Unnamed event.";
}

function safeField(name: string, value: unknown): Field | undefined {
  const accepts = Object.hasOwn(FIELDS, name) ? FIELDS[name] : undefined;

  return accepts?.(value) === true ? value : undefined;
}

/** The fields that may be written, of whatever was given. */
function safeFields(values: object): Record<string, Field> {
  const safe: Record<string, Field> = {};

  for (const [name, given] of Object.entries(values)) {
    const value = safeField(name, given);

    if (value !== undefined) {
      safe[name] = value;
    }
  }

  return safe;
}

function read(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

/** Names JavaScript and we give errors. Another one could be anything, so it isn't repeated. */
const ERROR_NAMES: ReadonlySet<string> = new Set([
  "AbortError",
  "APIError",
  "BetterAuthError",
  "DataCloneError",
  "Error",
  "HttpError",
  "NetworkError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "TimeoutError",
  "TypeError",
  "URIError",
]);

/** What kind of error it is: its tag or its class, never its message. */
function errorCode(error: unknown): string {
  const tag = read(error, "_tag");

  if (isCode(tag)) {
    return tag;
  }

  const name = read(error, "name");

  return typeof name === "string" && ERROR_NAMES.has(name) ? name : "unknown";
}

/** The code a tagged error gives for its reason, itself a code or a tagged error. */
function reasonOf(error: unknown): string | undefined {
  const reason = read(error, "reason");
  const code = isCode(reason) ? reason : read(reason, "_tag");

  return isCode(read(error, "_tag")) && isCode(code) ? code : undefined;
}

/** The first line of a stack that names a file, without its folder. */
function placeOf(error: unknown): string | undefined {
  const stack = read(error, "stack");
  const message = read(error, "message");

  if (typeof stack !== "string") {
    return undefined;
  }

  // The stack repeats the message, whose lines could look like places.
  const frames = typeof message === "string" ? stack.replace(message, () => "") : stack;

  return /^\s+at .*?([\w.-]{1,80}:\d{1,7}:\d{1,7})\)?$/mu.exec(frames)?.[1];
}

interface Failure {
  readonly error: string;
  readonly reason?: string | undefined;
  /** The HTTP status it stands for. */
  readonly status?: number | undefined;
  /** For a bug alone: an expected failure is found by its tag. */
  readonly at?: string | undefined;
}

/** A thrown value in codes. */
function thrown(error: unknown): Failure {
  const status = read(error, "status");
  const known = isCount(status) ? { status } : {};

  return isCode(read(error, "_tag"))
    ? { ...known, error: errorCode(error), reason: reasonOf(error) }
    : { ...known, error: errorCode(error), at: placeOf(error) };
}

/** The error a cause is about: the expected failure, or else the bug. */
function errorOf(cause: Cause.Cause<unknown>): unknown {
  const reason =
    cause.reasons.find((entry) => entry._tag === "Fail") ??
    cause.reasons.find((entry) => entry._tag === "Die");

  if (reason?._tag === "Fail") {
    return reason.error;
  }

  return reason?._tag === "Die" ? reason.defect : undefined;
}

/** A cause in codes, or undefined for none. */
function failureOf(cause: Cause.Cause<unknown>): Failure | undefined {
  if (cause.reasons.length === 0) {
    return undefined;
  }

  return Cause.hasInterruptsOnly(cause) ? { error: "Interrupted" } : thrown(errorOf(cause));
}

export { errorCode, errorOf, eventName, failureOf, isCode, safeField, safeFields, thrown };
export type { Failure, Field };
