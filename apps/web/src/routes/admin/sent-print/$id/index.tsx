import { createQuery } from "../../../../lib/query";
import { useHead } from "@solidjs/web";
import { createFileRoute } from "@tanstack/solid-router";
import { CvDocument } from "../../../../components/CvDocument";
import { adminSentCvQuery } from "../../../../lib/admin/applications";

function AdminSentCvPrint() {
  const params = Route.useParams();
  const cv = createQuery(() => adminSentCvQuery(params().id));

  useHead(() => [
    { tag: "title", props: { children: `CV - ${cv().profile.name}` } },
    { tag: "meta", props: { name: "robots", content: "noindex, nofollow" } },
  ]);

  return (
    <main>
      <CvDocument cv={cv()} />
    </main>
  );
}

export const Route = createFileRoute("/admin/sent-print/$id/")({
  component: AdminSentCvPrint,
});
