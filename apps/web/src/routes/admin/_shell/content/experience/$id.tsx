import { preloadQuery } from "../../../../../lib/query";
import { createFileRoute } from "@tanstack/solid-router";
import { adminContentQuery, adminCvsQuery } from "../../../../../lib/admin/queries";
import { AdminEntryEditor } from "../../../../../components/admin/AdminEntryEditor";

function ExperienceEntry() {
  const params = Route.useParams();

  return <AdminEntryEditor section="experience" id={params().id} />;
}

export const Route = createFileRoute("/admin/_shell/content/experience/$id")({
  loader: () => {
    preloadQuery(adminContentQuery());
    preloadQuery(adminCvsQuery());
  },
  component: ExperienceEntry,
});
