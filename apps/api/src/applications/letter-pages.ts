import { COVER_LETTER_MARGIN_MM } from "@christophstach/contracts/data/cover-letter-wording";
import { paths } from "@christophstach/contracts/lib/paths";
import { Clock, Effect } from "effect";
import { type ClaimOptions, revisionOf, runJobEffect } from "../background-jobs.ts";
import { Deployment } from "../deployment.ts";
import { ConflictError } from "../effect/errors.ts";
import { renderPdfEffect } from "../print/cv-pdf.ts";
import { letterInputs, readInputsEffect } from "../print/inputs.ts";
import { pageFillsEffect, points } from "../print/pdf-pages.ts";
import { requireCoverLetterEffect, storeCoverLetterFillsEffect } from "./cover-letters.ts";

/**
 * How full each page of the letter's PDF is; stored with the letter. Undefined
 * where another run checks them, or just did. Checks no session: the caller
 * does, and `request` carries the one Chrome uses.
 */
const letterPagesEffect = Effect.fn("coverLetters.letterPages")(function* (
  request: Request,
  id: string,
  options: ClaimOptions,
) {
  const { webBuild } = yield* Deployment;
  const letter = yield* requireCoverLetterEffect(id);
  const inputs = yield* readInputsEffect(letterInputs(letter.id));

  return yield* runJobEffect(
    "page-check",
    { entity: `letter/${letter.id}`, revision: revisionOf(webBuild, inputs) },
    options,
    (claim) =>
      Effect.gen(function* () {
        const path = paths.admin["cover-letter-print"](letter.id);
        const pdf = yield* renderPdfEffect(request, path, true);
        const pages = yield* pageFillsEffect(pdf, points(COVER_LETTER_MARGIN_MM));

        yield* storeCoverLetterFillsEffect(
          letter.id,
          pages.map((page) => page.fill),
          { claim, inputs },
        );

        return pages;
      }),
  );
});

/** The same because the admin asked: a conflict where another run is at it. */
const checkLetterPagesEffect = Effect.fn("coverLetters.checkLetterPages")(function* (
  request: Request,
  id: string,
) {
  const readAt = yield* Clock.currentTimeMillis;
  const pages = yield* letterPagesEffect(request, id, { readAt, deliberate: true });

  if (pages === undefined) {
    return yield* new ConflictError({ message: "Another run is checking these pages." });
  }

  return { pages };
});

export { checkLetterPagesEffect, letterPagesEffect };
