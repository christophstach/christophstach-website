import { preloadQuery } from "../../lib/query";
import { Outlet, createFileRoute } from "@tanstack/solid-router";
import { AdminShell } from "../../components/admin/AdminShell";
import { adminUserQuery } from "../../lib/admin/queries";

function Shell() {
  return (
    <AdminShell>
      <Outlet />
    </AdminShell>
  );
}

export const Route = createFileRoute("/admin/_shell")({
  loader: () => {
    preloadQuery(adminUserQuery());
  },
  component: Shell,
});
