import { Clock, Effect } from "effect";
import {
  CV_LAYOUT_STEPS,
  type CvLayout,
  layoutQuery,
  sameLayout,
} from "@christophstach/contracts/data/cv-print-layout";
import { paths } from "@christophstach/contracts/lib/paths";
import { type ClaimOptions, revisionOf, runJobEffect } from "../background-jobs.ts";
import {
  listCvsEffect,
  printStoredCvEffect,
  requireCvEffect,
  storePageFillsEffect,
} from "../cv/cvs.ts";
import { Deployment } from "../deployment.ts";
import { ConflictError, NotFoundError } from "../effect/errors.ts";
import { renderPdfEffect } from "./cv-pdf.ts";
import { cvInputs, readInputsEffect } from "./inputs.ts";
import { pageFillsEffect, points } from "./pdf-pages.ts";

// What the admin prints of a CV, and its page checks. None checks a session:
// the caller does, and `request` carries the one Chrome uses.

/** A CV's printed content, with trial layout steps when given. */
const printCvByIdEffect = Effect.fn("print.printCvById")(function* (
  id: string,
  layout: CvLayout | undefined,
) {
  const cv = yield* printStoredCvEffect(yield* requireCvEffect(id));

  return layout === undefined ? cv : { ...cv, layout };
});

/**
 * The primary CV prints from its public page, which needs no session. Always anew:
 * the public PDF in the site's cache is the site's alone.
 */
const cvPdfEffect = Effect.fn("print.cvPdf")((request: Request, id: string, primaryId: string) => {
  return id === primaryId
    ? renderPdfEffect(request, paths["cv-print"]())
    : renderPdfEffect(request, paths.admin["cv-print"](id), true);
});

/** The pages of a CV printed with trial steps; never stored. */
const trialPagesEffect = Effect.fn("print.trialPages")(function* (
  request: Request,
  id: string,
  layout: CvLayout,
) {
  const path = paths.admin["cv-print"](id, layoutQuery(layout));
  const pdf = yield* renderPdfEffect(request, path, true);

  return yield* pageFillsEffect(pdf, points(CV_LAYOUT_STEPS.margin[layout.margin]));
});

/**
 * The pages of a CV with its stored steps; the result is stored with it.
 * Undefined where another run checks them, or just did.
 */
const storedPagesEffect = Effect.fn("print.storedPages")(function* (
  request: Request,
  cv: { id: string; layout: CvLayout },
  primaryId: string,
  options: ClaimOptions,
) {
  const { webBuild } = yield* Deployment;
  const inputs = yield* readInputsEffect(cvInputs(cv.id));

  return yield* runJobEffect(
    "page-check",
    { entity: `cv/${cv.id}`, revision: revisionOf(webBuild, inputs) },
    options,
    (claim) =>
      Effect.gen(function* () {
        const margin = points(CV_LAYOUT_STEPS.margin[cv.layout.margin]);
        const pdf = yield* cvPdfEffect(request, cv.id, primaryId);
        const pages = yield* pageFillsEffect(pdf, margin);

        yield* storePageFillsEffect(
          cv.id,
          pages.map((page) => page.fill),
          { claim, inputs },
        );

        return pages;
      }),
  );
});

/**
 * How full each page of a CV's PDF is. Steps that differ from the
 * stored ones are a trial: printed with them, shown, never stored. Otherwise
 * the result is stored with the CV for the overview.
 */
const checkPagesEffect = Effect.fn("print.checkPages")(function* (
  request: Request,
  id: string,
  trial: CvLayout | undefined,
) {
  const readAt = yield* Clock.currentTimeMillis;
  const { cvs, primaryId } = yield* listCvsEffect();
  const cv = cvs.find((candidate) => candidate.id === id);

  if (cv === undefined) {
    return yield* new NotFoundError({ message: `No CV "${id}".` });
  }

  if (trial !== undefined && !sameLayout(trial, cv.layout)) {
    return { pages: yield* trialPagesEffect(request, cv.id, trial), trial: true };
  }

  const pages = yield* storedPagesEffect(request, cv, primaryId, { readAt, deliberate: true });

  if (pages === undefined) {
    return yield* new ConflictError({ message: "Another run is checking these pages." });
  }

  return { pages, trial: false };
});

export { checkPagesEffect, printCvByIdEffect, storedPagesEffect };
