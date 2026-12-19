import { createFileRoute } from "@tanstack/solid-router";
import { getAdminContent, getAdminCvs } from "../../../../../lib/admin/queries";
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
    void getAdminContent();
    void getAdminCvs();
  },
  component: EducationList,
});
