import { preloadQuery } from "../../../../../lib/query";
import { createFileRoute } from "@tanstack/solid-router";
import { adminContentQuery, adminCvsQuery } from "../../../../../lib/admin/queries";
import { AdminEntryList } from "../../../../../components/admin/AdminEntryList";
import { AdminMeta } from "../../../../../components/admin/AdminMeta";

function EducationList() {
  return (
    <>
      <AdminMeta title="Education · CV · Admin" />
      <AdminEntryList section="education" />
    </>
  );
}

export const Route = createFileRoute("/admin/_shell/content/education/")({
  loader: () => {
    preloadQuery(adminContentQuery());
    preloadQuery(adminCvsQuery());
  },
  component: EducationList,
});
