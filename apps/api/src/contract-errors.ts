import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  InternalError,
  NotFoundError,
  UnauthorizedError,
  UnavailableError,
  UpstreamError,
} from "@christophstach/contracts";
import { sameOrigin } from "@christophstach/contracts/telemetry/tracer";
import type { AppError } from "./effect/errors.ts";

/** A service's failure, by its tag, and what the contract calls it. */
interface Contracts {
  BadRequestError: BadRequestError;
  UnauthorizedError: UnauthorizedError;
  ForbiddenError: ForbiddenError;
  NotFoundError: NotFoundError;
  ConflictError: ConflictError;
  ServiceUnavailableError: UnavailableError;
  DatabaseError: InternalError;
  PdfRenderError: InternalError;
  ConfigError: InternalError;
  ExternalFetchError: UpstreamError;
  AiScoringError: UpstreamError;
}

type Tag = AppError["_tag"];

const MAKE: { [T in Tag]: (message: string) => Contracts[T] } = {
  BadRequestError: (message) => new BadRequestError({ message }),
  UnauthorizedError: (message) => new UnauthorizedError({ message }),
  ForbiddenError: (message) => new ForbiddenError({ message }),
  NotFoundError: (message) => new NotFoundError({ message }),
  ConflictError: (message) => new ConflictError({ message }),
  ServiceUnavailableError: (message) => new UnavailableError({ message }),
  DatabaseError: (message) => new InternalError({ message }),
  PdfRenderError: (message) => new InternalError({ message }),
  ConfigError: (message) => new InternalError({ message }),
  ExternalFetchError: (message) => new UpstreamError({ message }),
  AiScoringError: (message) => new UpstreamError({ message }),
};

/**
 * The failure as the contract declares it, with its message and nothing else. A
 * handler ends with `Effect.mapError(toContract)`; one its endpoint doesn't
 * declare is then a type error.
 */
export function toContract<T extends Tag>(error: {
  readonly _tag: T;
  readonly message: string;
}): Contracts[T] {
  return sameOrigin(error, MAKE[error._tag](error.message));
}
