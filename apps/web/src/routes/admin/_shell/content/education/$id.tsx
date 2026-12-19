import { createFileRoute } from "@tanstack/solid-router";
import { getAdminContent, getAdminCvs } from "../../../../../lib/admin/queries";
import { AdminEntryEditor } from "../../../../../components/admin/AdminEntryEditor";

function EducationEntry() {
  const params = Route.useParams();

  return <AdminEntryEditor section="education" id={params().id} />;
}

export const Route = createFileRoute("/admin/_shell/content/education/$id")({
  loader: () => {
    void getAdminContent();
    void getAdminCvs();
  },
  component: EducationEntry,
});
