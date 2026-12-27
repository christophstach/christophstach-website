import { createQuery } from "../../../lib/query";
import { useHead } from "@solidjs/web";
import { createFileRoute } from "@tanstack/solid-router";
import { Result } from "effect";
import { CvDocument } from "../../../components/CvDocument";
import { type CvLayout, decodeCvLayout } from "../../../data/cv-print-layout";
import { adminCvPrintQuery } from "../../../lib/admin/cvs";
import { useUrlSearchParams } from "../../../lib/navigation";

function withTrial(id: string, trial: CvLayout | undefined) {
  return trial === undefined ? { id } : { id, trial };
}

function AdminCvPrint() {
  const params = Route.useParams();
  const [search] = useUrlSearchParams();
  const trial = () => {
    const current = search();
    const parsed = decodeCvLayout({
      spacing: current.spacing,
      textSize: current.textSize,
      margin: current.margin,
    });

    return Result.isSuccess(parsed) ? parsed.success : undefined;
  };
  const cv = createQuery(() => adminCvPrintQuery(withTrial(params().id, trial())));

  useHead([
    { tag: "title", props: { children: "CV - Christoph Stach" } },
    { tag: "meta", props: { name: "robots", content: "noindex, nofollow" } },
  ]);

  return (
    <main>
      <CvDocument cv={cv()} />
    </main>
  );
}

export const Route = createFileRoute("/admin/cv-print/$id")({
  component: AdminCvPrint,
});
