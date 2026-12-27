import { preloadQuery } from "../../../../../lib/query";
import { createFileRoute } from "@tanstack/solid-router";
import { adminContentQuery, adminCvsQuery } from "../../../../../lib/admin/queries";
import { AdminEntryList } from "../../../../../components/admin/AdminEntryList";
import { AdminMeta } from "../../../../../components/admin/AdminMeta";

function ExperienceList() {
  return (
    <>
      <AdminMeta title="Experience · CV · Admin" />
      <AdminEntryList section="experience" />
    </>
  );
}

export const Route = createFileRoute("/admin/_shell/content/experience/")({
  loader: () => {
    preloadQuery(adminContentQuery());
    preloadQuery(adminCvsQuery());
  },
  component: ExperienceList,
});
