import { createQuery } from "../../../lib/query";
import { useHead } from "@solidjs/web";
import { createFileRoute } from "@tanstack/solid-router";
import { CoverLetterDocument } from "../../../components/CoverLetterDocument";
import { COVER_LETTER_MARGIN_MM, COVER_LETTER_WORDING } from "../../../data/cover-letter-wording";
import { adminLetterPrintQuery } from "../../../lib/admin/letters";

function CoverLetterPrint() {
  const params = Route.useParams();
  const letter = createQuery(() => adminLetterPrintQuery(params().id));

  useHead(() => [
    {
      tag: "title",
      props: {
        children: `${COVER_LETTER_WORDING[letter().language].title} - ${letter().profile.name}`,
      },
    },
    { tag: "meta", props: { name: "robots", content: "noindex, nofollow" } },
    {
      tag: "style",
      key: "cover-letter-page-margin",
      props: { children: `@page { size: A4; margin: ${String(COVER_LETTER_MARGIN_MM)}mm; }` },
    },
  ]);

  return (
    <main>
      <CoverLetterDocument letter={letter()} />
    </main>
  );
}

export const Route = createFileRoute("/admin/cover-letter-print/$id")({
  component: CoverLetterPrint,
});
