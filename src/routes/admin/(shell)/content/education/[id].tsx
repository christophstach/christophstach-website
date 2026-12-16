import { getAdminContent, getAdminCvs } from "../../../../../lib/admin/queries";
import { AdminEntryEditor } from "../../../../../components/admin/AdminEntryEditor";
import type { RouteDefinition } from "@solidjs/router";
import { useParams } from "@solidjs/router";

export default function EducationEntry() {
  const params = useParams<{ id: string }>();

  return <AdminEntryEditor section="education" id={params.id} />;
}

export const route = {
  preload: () => {
    void getAdminContent();
    void getAdminCvs();
  },
} satisfies RouteDefinition;
