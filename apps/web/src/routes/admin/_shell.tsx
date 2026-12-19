import { Outlet, createFileRoute } from "@tanstack/solid-router";
import { AdminShell } from "../../components/admin/AdminShell";
import { getAdminUser } from "../../lib/admin/queries";

function Shell() {
  return (
    <AdminShell>
      <Outlet />
    </AdminShell>
  );
}

export const Route = createFileRoute("/admin/_shell")({
  loader: () => {
    void getAdminUser();
  },
  component: Shell,
});
