import { Data } from "effect";

/**
 * Typed application and infrastructure errors.
 *
 * Every `message` must be safe to surface to the client (written in our own
 * words, never a raw driver/SDK error string). Attach raw underlying errors to
 * `cause` for server-side diagnostics.
 */

export class BadRequestError extends Data.TaggedError("BadRequestError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {
  readonly status = 400 as const;
}

export class UnauthorizedError extends Data.TaggedError("UnauthorizedError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {
  readonly status = 401 as const;
}

export class ForbiddenError extends Data.TaggedError("ForbiddenError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {
  readonly status = 403 as const;
}

export class NotFoundError extends Data.TaggedError("NotFoundError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {
  readonly status = 404 as const;
}

export class ConflictError extends Data.TaggedError("ConflictError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {
  readonly status = 409 as const;
}

export class ServiceUnavailableError extends Data.TaggedError("ServiceUnavailableError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {
  readonly status = 503 as const;
}

export class DatabaseError extends Data.TaggedError("DatabaseError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {
  readonly status = 500 as const;
}

export class ExternalFetchError extends Data.TaggedError("ExternalFetchError")<{
  readonly message: string;
  readonly url?: string | undefined;
  readonly upstreamStatus?: number | undefined;
  /** Whether the same request may work in a moment; see retry.ts. */
  readonly transient?: boolean | undefined;
  /** How long the other side asks to be left alone. */
  readonly retryAfterMs?: number | undefined;
  readonly cause?: unknown;
}> {
  readonly status = 502 as const;
}

export class PdfRenderError extends Data.TaggedError("PdfRenderError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {
  readonly status = 500 as const;
}

export class AiScoringError extends Data.TaggedError("AiScoringError")<{
  readonly message: string;
  /** The code the ledger keeps; see background-jobs.ts. */
  readonly reason?:
    | "quota"
    | "rate-limited"
    | "timeout"
    | "upstream"
    | "unexpected-answer"
    | "internal"
    | undefined;
  readonly transient?: boolean | undefined;
  readonly retryAfterMs?: number | undefined;
  /** The model may have answered, and been charged, all the same. */
  readonly uncertain?: boolean | undefined;
  readonly cause?: unknown;
}> {
  readonly status = 502 as const;
}

export class ConfigError extends Data.TaggedError("ConfigError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {
  readonly status = 500 as const;
}

export type AppError =
  | BadRequestError
  | UnauthorizedError
  | ForbiddenError
  | NotFoundError
  | ConflictError
  | ServiceUnavailableError
  | DatabaseError
  | ExternalFetchError
  | PdfRenderError
  | AiScoringError
  | ConfigError;
