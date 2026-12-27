import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import { CV_PDF_PATH } from "../data/endpoints.ts";
import { InternalText, NotFoundText, UnavailableText } from "../errors.ts";
import { AdminDocumentSession, PrivatePdf, PublicPdf } from "./shared.ts";

const id = { id: Schema.String };
const FAILURES = [NotFoundText, InternalText, UnavailableText] as const;

/** The CV anyone may download. */
class PublicDocuments extends HttpApiGroup.make("publicDocuments").add(
  HttpApiEndpoint.get("cv", CV_PDF_PATH, { success: PublicPdf, error: FAILURES }),
) {}

/** The admin's PDFs, printed on request; the sent ones as they printed then. */
class AdminDocuments extends HttpApiGroup.make("adminDocuments")
  .add(
    HttpApiEndpoint.get("cv", "/api/admin/cv/:id", {
      params: id,
      success: PrivatePdf,
      error: FAILURES,
    }),
    HttpApiEndpoint.get("letter", "/api/admin/cover-letters/:id/pdf", {
      params: id,
      success: PrivatePdf,
      error: FAILURES,
    }),
    HttpApiEndpoint.get("sentCv", "/api/admin/applications/:id/sent-cv", {
      params: id,
      success: PrivatePdf,
      error: FAILURES,
    }),
    HttpApiEndpoint.get("sentLetter", "/api/admin/applications/:id/sent-letters/:letter", {
      params: { ...id, letter: Schema.String },
      success: PrivatePdf,
      error: FAILURES,
    }),
  )
  .middleware(AdminDocumentSession) {}

export { AdminDocuments, PublicDocuments };
