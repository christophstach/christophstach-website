import { createFileRoute } from "@tanstack/solid-router";
import { getAdminContent, getAdminCvs } from "../../../../../lib/admin/queries";
import { AdminEntryEditor } from "../../../../../components/admin/AdminEntryEditor";

function ExperienceEntry() {
  const params = Route.useParams();

  return <AdminEntryEditor section="experience" id={params().id} />;
}

export const Route = createFileRoute("/admin/_shell/content/experience/$id")({
  loader: () => {
    void getAdminContent();
    void getAdminCvs();
  },
  component: ExperienceEntry,
});
