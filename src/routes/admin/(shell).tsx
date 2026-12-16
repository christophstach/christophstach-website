import { AdminShell } from "../../components/admin/AdminShell";
import type { ParentProps } from "solid-js";
import type { RouteDefinition } from "@solidjs/router";
import { getAdminUser } from "../../lib/admin/queries";

/** Admin pages: the sidebar frame around each. Print pages sit outside it. */
export default function Shell(props: ParentProps) {
  return <AdminShell>{props.children}</AdminShell>;
}

// Started with the page's own reads, not after them.
export const route = {
  preload: () => {
    void getAdminUser();
  },
} satisfies RouteDefinition;
