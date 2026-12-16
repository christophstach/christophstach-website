import { getAdminContent, getAdminCvs } from "../../../../../lib/admin/queries";
import { AdminEntryEditor } from "../../../../../components/admin/AdminEntryEditor";
import type { RouteDefinition } from "@solidjs/router";
import { useParams } from "@solidjs/router";

export default function ExperienceEntry() {
  const params = useParams<{ id: string }>();

  return <AdminEntryEditor section="experience" id={params.id} />;
}

export const route = {
  preload: () => {
    void getAdminContent();
    void getAdminCvs();
  },
} satisfies RouteDefinition;
