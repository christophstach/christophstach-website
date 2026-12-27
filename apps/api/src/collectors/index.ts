import type { PushCollector } from "./types.ts";
import type { PushCollectorType } from "@christophstach/contracts/data/postings";
import { linkedinEmail } from "./linkedin-email.ts";

// The collectors, by type. A new source is a module here: one the admin is
// sent to reads what it is sent into FoundPostings; one the admin runs itself
// (a company's job board, ats/) fetches them. The admin stores, deduplicates
// and lists them the same for every source.

const PUSH_COLLECTORS: Record<PushCollectorType, PushCollector> = {
  "linkedin-email": linkedinEmail,
};

export { PUSH_COLLECTORS };
export { assertSafePublicUrl, isDisallowedHost, readUrlEffect } from "./url.ts";
export {
  decodeAtsBoardOption,
  matchesBoard,
  readBoardEffect,
  rereadBoardJob,
} from "./ats/index.ts";
export type { FoundPosting, PushCollector } from "./types.ts";
