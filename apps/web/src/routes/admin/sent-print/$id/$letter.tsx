import { createQuery } from "../../../../lib/query";
import { useHead } from "@solidjs/web";
import { createFileRoute } from "@tanstack/solid-router";
import { CoverLetterDocument } from "../../../../components/CoverLetterDocument";
import {
  COVER_LETTER_MARGIN_MM,
  COVER_LETTER_WORDING,
} from "../../../../data/cover-letter-wording";
import { adminSentLetterQuery } from "../../../../lib/admin/applications";

function AdminSentLetterPrint() {
  const params = Route.useParams();
  const letter = createQuery(() => adminSentLetterQuery(params().id, params().letter));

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
      key: "sent-letter-page-margin",
      props: { children: `@page { size: A4; margin: ${String(COVER_LETTER_MARGIN_MM)}mm; }` },
    },
  ]);

  return (
    <main>
      <CoverLetterDocument letter={letter()} />
    </main>
  );
}

export const Route = createFileRoute("/admin/sent-print/$id/$letter")({
  component: AdminSentLetterPrint,
});
