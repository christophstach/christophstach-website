import { Effect, Schema } from "effect";
import { WORKPLACE_LABELS } from "@christophstach/contracts/data/postings";
import type { AtsBoard, AtsProvider } from "@christophstach/contracts/data/postings";
import type { AtsReader } from "./types.ts";
import type { FoundPosting } from "../types.ts";
import type { ExternalFetchError, NotFoundError } from "../../effect/errors.ts";
import { AtsBoardSchema } from "@christophstach/contracts/schemas/bodies";
import { ashby } from "./ashby.ts";
import { mapBoardNotFound } from "./fetch.ts";
import { greenhouse } from "./greenhouse.ts";
import { lever } from "./lever.ts";
import { personio } from "./personio.ts";

// Company job boards: each provider's reader, and the filters a collector
// puts on what its board lists.

const ATS_READERS: Record<AtsProvider, AtsReader> = { greenhouse, lever, ashby, personio };

const decodeAtsBoardOption = Schema.decodeUnknownOption(AtsBoardSchema);

/** Whether a text has one of the words, ignoring case. */
function hasAny(value: string, words: string[]): boolean {
  const lower = value.toLowerCase();

  return words.some((word) => lower.includes(word.toLowerCase()));
}

/** Whether a job passes the collector's filters; an empty list lets every job through. */
function matchesBoard(posting: FoundPosting, board: AtsBoard): boolean {
  // A remote job matches "remote" even where its location doesn't say so.
  const place = `${posting.location} ${posting.workplace === "" ? "" : WORKPLACE_LABELS[posting.workplace]}`;

  return (
    (board.titleIncludes.length === 0 || hasAny(posting.title, board.titleIncludes)) &&
    !hasAny(posting.title, board.titleExcludes) &&
    (board.locations.length === 0 || hasAny(place, board.locations))
  );
}

/** Every job the board lists (Effect). */
const readBoardEffect = Effect.fn("boards.readBoard")((
  board: AtsBoard,
): Effect.Effect<FoundPosting[], ExternalFetchError | NotFoundError> => {
  return mapBoardNotFound(ATS_READERS[board.provider].readEffect(board));
});

/** One job again from its stored raw input. */
function rereadBoardJob(raw: string, board: AtsBoard): FoundPosting | undefined {
  return ATS_READERS[board.provider].reread(raw, board);
}

export { decodeAtsBoardOption, matchesBoard, readBoardEffect, rereadBoardJob };
