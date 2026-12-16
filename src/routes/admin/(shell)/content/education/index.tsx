import { getAdminContent, getAdminCvs } from "../../../../../lib/admin/queries";
import { AdminEntryList } from "../../../../../components/admin/AdminEntryList";
import { AdminMeta } from "../../../../../components/admin/AdminMeta";
import type { RouteDefinition } from "@solidjs/router";

export default function EducationList() {
  return (
    <>
      <AdminMeta title="Education · CV · Admin" />
      <AdminEntryList section="education" />
    </>
  );
}

export const route = {
  preload: () => {
    void getAdminContent();
    void getAdminCvs();
  },
} satisfies RouteDefinition;
