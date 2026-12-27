import type { Effect } from "effect";
import type { FoundPosting } from "../postings/found.ts";
import type { PushCollectorType } from "@christophstach/contracts/data/postings";
import type { BadRequestError } from "../effect/errors.ts";

/**
 * A collector the admin is sent to (push): it reads a request body into
 * postings. Fails with `BadRequestError` for a body it doesn't understand.
 */
interface PushCollector {
  type: PushCollectorType;
  readEffect: (body: unknown) => Effect.Effect<FoundPosting[], BadRequestError>;
  /** Reads one posting's stored raw input again; undefined if it no longer finds it there. */
  reread: (raw: string, externalId: string) => FoundPosting | undefined;
}

export type { FoundPosting, PushCollector };
