import "server-only";
import { Effect } from "effect";
import { slugify } from "../../lib/cover-letter";
import { paths } from "../../lib/paths";
import { findApplicationEffect } from "../applications";
import { requireUserEffect } from "../auth";
import { receiveEffect } from "../collector-store";
import { requireCoverLetterEffect } from "../cover-letters";
import { renderPdfEffect } from "../cv-pdf";
import { requireCvEffect } from "../cvs";
import { NotFoundError, runApiEffect } from "../effect";
import { runPageCheckJobEffect } from "../page-check-job";
import { requireSentCopyEffect } from "../sent-copies";

export function handlePageChecks(request: Request): Promise<Response> {
  return runApiEffect(
    runPageCheckJobEffect(request).pipe(
      Effect.map((run) =>
        Response.json(run, { headers: { "Cache-Control": "private, no-store" } }),
      ),
    ),
  );
}

export function handleCollectorPush(request: Request, id: string): Promise<Response> {
  return runApiEffect(
    receiveEffect(id, request).pipe(
      Effect.map((run) =>
        Response.json(run, { headers: { "Cache-Control": "private, no-store" } }),
      ),
    ),
  );
}

export function handleAdminCvPdf(request: Request, rawId: string): Promise<Response> {
  return runApiEffect(
    Effect.gen(function* () {
      yield* requireUserEffect(request);

      const { id } = yield* requireCvEffect(rawId);
      const pdf = yield* renderPdfEffect(request, paths.admin["cv-print"](id), true);

      return new Response(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="christoph-stach-cv-${id}.pdf"`,
          "Cache-Control": "private, no-store",
        },
      });
    }),
  );
}

export function handleAdminCoverLetterPdf(request: Request, rawId: string): Promise<Response> {
  return runApiEffect(
    Effect.gen(function* () {
      yield* requireUserEffect(request);

      const { id, applicationId } = yield* requireCoverLetterEffect(rawId);
      const application = yield* findApplicationEffect(applicationId);
      const company = application?.company ?? id;
      const pdf = yield* renderPdfEffect(request, paths.admin["cover-letter-print"](id), true);

      return new Response(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="christoph-stach-cover-letter-${slugify(company)}.pdf"`,
          "Cache-Control": "private, no-store",
        },
      });
    }),
  );
}

export function handleAdminSentCvPdf(request: Request, id: string): Promise<Response> {
  return runApiEffect(
    Effect.gen(function* () {
      yield* requireUserEffect(request);

      const sent = yield* requireSentCopyEffect(id);

      if (sent.cv === null) {
        return yield* new NotFoundError({ message: `Application "${id}" sent no CV.` });
      }

      const pdf = yield* renderPdfEffect(request, paths.admin["sent-print"](id), true);

      return new Response(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="christoph-stach-cv-${id}.pdf"`,
          "Cache-Control": "private, no-store",
        },
      });
    }),
  );
}

export function handleAdminSentLetterPdf(
  request: Request,
  id: string,
  letter: string,
): Promise<Response> {
  return runApiEffect(
    Effect.gen(function* () {
      yield* requireUserEffect(request);

      const sent = yield* requireSentCopyEffect(id);

      if (!sent.letters.some((copy) => copy.id === letter)) {
        return yield* new NotFoundError({
          message: `Application "${id}" sent no cover letter "${letter}".`,
        });
      }

      const pdf = yield* renderPdfEffect(request, paths.admin["sent-print"](id, letter), true);

      return new Response(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="christoph-stach-cover-letter-${letter}.pdf"`,
          "Cache-Control": "private, no-store",
        },
      });
    }),
  );
}
