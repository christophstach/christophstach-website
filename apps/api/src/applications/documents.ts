import { slugify } from "@christophstach/contracts/lib/cover-letter";
import { paths } from "@christophstach/contracts/lib/paths";
import { Effect } from "effect";
import { renderPdfEffect } from "../print/cv-pdf.ts";
import { findApplicationEffect } from "./applications.ts";
import { requireCoverLetterEffect } from "./cover-letters.ts";
import { sentCvEffect, sentLetterEffect } from "./sent-copies.ts";

// The private PDFs of an application, each with the name it is saved under.
// `request` is the visitor's: it says where the site is, and Chrome prints with
// its session.

/** A cover letter as it prints now. */
const letterPdfEffect = Effect.fn("documents.letterPdf")(function* (
  request: Request,
  letterId: string,
) {
  const { id, applicationId } = yield* requireCoverLetterEffect(letterId);
  const application = yield* findApplicationEffect(applicationId);
  const company = application?.company ?? id;

  return {
    filename: `christoph-stach-cover-letter-${slugify(company)}.pdf`,
    pdf: yield* renderPdfEffect(request, paths.admin["cover-letter-print"](id), true),
  };
});

/** The CV an application sent, as it printed then. */
const sentCvPdfEffect = Effect.fn("documents.sentCvPdf")(function* (request: Request, id: string) {
  yield* sentCvEffect(id);

  return {
    filename: `christoph-stach-cv-${id}.pdf`,
    pdf: yield* renderPdfEffect(request, paths.admin["sent-print"](id), true),
  };
});

/** A cover letter an application sent, as it printed then. */
const sentLetterPdfEffect = Effect.fn("documents.sentLetterPdf")(function* (
  request: Request,
  id: string,
  letter: string,
) {
  yield* sentLetterEffect(id, letter);

  return {
    filename: `christoph-stach-cover-letter-${letter}.pdf`,
    pdf: yield* renderPdfEffect(request, paths.admin["sent-print"](id, letter), true),
  };
});

export { letterPdfEffect, sentCvPdfEffect, sentLetterPdfEffect };
