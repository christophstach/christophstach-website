import { Stream } from "effect";
import { HttpApiSchema } from "effect/http-api";

/** A printed document as the contract's `PublicPdf`. */
export function publicPdf(pdf: Uint8Array, filename: string) {
  return HttpApiSchema.withHeaders({
    body: Stream.make(pdf),
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${filename}"`,
    } as const,
  });
}

/** One only its owner may see, as the contract's `PrivatePdf`: no cache keeps it. */
export function privatePdf(pdf: Uint8Array, filename: string) {
  return HttpApiSchema.withHeaders({
    body: Stream.make(pdf),
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${filename}"`,
      "cache-control": "private, no-store",
    } as const,
  });
}
