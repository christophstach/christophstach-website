import { Context, Logger, References, Tracer } from "effect";
import { type Field, eventName, failureOf, safeFields } from "./fields.ts";

/** The allowed fields of everything after an event's name. */
function details(parts: readonly unknown[]): Record<string, Field> {
  const all: Record<string, Field> = {};

  for (const part of parts) {
    if (typeof part === "object" && part !== null) {
      Object.assign(all, safeFields(part));
    }
  }

  return all;
}

/**
 * One JSON object per event: its name, the trace and span it belongs to, and the allowed
 * fields of its annotations and details. A cause becomes codes. The rest is dropped.
 */
const line = Logger.make(({ cause, date, fiber, logLevel, message }) => {
  const parts: readonly unknown[] = Array.isArray(message) ? message : [message];
  const span = Context.getOrUndefined(fiber.context, Tracer.ParentSpan);

  return JSON.stringify({
    timestamp: date.toISOString(),
    level: logLevel,
    event: eventName(parts[0]),
    ...(span && { traceId: span.traceId, spanId: span.spanId }),
    ...safeFields(fiber.getRef(References.CurrentLogAnnotations)),
    ...(span?._tag === "Span" && safeFields({ span: span.name })),
    ...details(parts.slice(1)),
    ...safeFields(failureOf(cause) ?? {}),
  });
});

/** The only logger either Worker has. */
const TelemetryLogger = Logger.withLeveledConsole(line);

export { TelemetryLogger };
