import { PAGE_CHECKS_API_PATH } from "@christophstach/contracts/data/endpoints";
import { SITE_URL } from "@christophstach/contracts/lib/site";
import { TRACE_HEADER, traceHeaderOf } from "@christophstach/contracts/telemetry/trace-header";
import { Context, Data, Tracer } from "effect";

/** Why a run failed, without the job's words: those of an answer may quote anything. */
class ScheduleError extends Data.TaggedError("ScheduleError")<{
  readonly message: string;
  readonly reason: "missing-secret" | "job-failed";
  readonly status?: number;
}> {}

function readCronSecret(env: unknown): string | undefined {
  if (typeof env !== "object" || env === null) {
    return undefined;
  }

  const value: unknown = Reflect.get(env, "CRON_SECRET");
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/**
 * Asks this Worker for the job, in the trace of `context`. A failed run throws, so
 * Cloudflare counts it as failed; which stage failed is in the job's own events.
 */
export async function runScheduledPageChecks(
  fetchApp: (request: Request) => Promise<Response> | Response,
  env: unknown,
  context: Context.Context<never> = Context.empty(),
): Promise<{ readonly status: number }> {
  const secret = readCronSecret(env);

  if (secret === undefined) {
    throw new ScheduleError({
      message: "Missing CRON_SECRET binding for scheduled page checks.",
      reason: "missing-secret",
    });
  }

  const span = Context.getOrUndefined(context, Tracer.ParentSpan);
  const response = await fetchApp(
    new Request(`${SITE_URL}${PAGE_CHECKS_API_PATH}`, {
      headers: {
        authorization: `Bearer ${secret}`,
        ...(span?._tag === "Span" && { [TRACE_HEADER]: traceHeaderOf(span) }),
      },
    }),
  );

  if (!response.ok) {
    await response.body?.cancel();
    throw new ScheduleError({
      message: `Scheduled page checks failed (${String(response.status)}).`,
      reason: "job-failed",
      status: response.status,
    });
  }

  return { status: response.status };
}
