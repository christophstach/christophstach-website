import { render } from "@solidjs/testing-library";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from "@tanstack/solid-router";
import type { Component } from "solid-js";
import { expect, it, vi } from "vitest";
import { AdminNav } from "../src/components/admin/AdminNav";
import { AppHeader } from "../src/components/AppHeader";
import { paths } from "../src/lib/paths";

async function currentLinks(component: Component, path: string): Promise<string[]> {
  const router = createRouter({
    routeTree: createRootRoute({ component, notFoundComponent: () => null }),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  const { container } = render(() => <RouterProvider router={router} />);

  return vi.waitFor(() => {
    const links = [...container.querySelectorAll('a[aria-current="page"]')];
    expect(links).not.toHaveLength(0);
    return links.map((link) => link.className);
  });
}

it("marks the current public page in the header", async () => {
  const classes = await currentLinks(AppHeader, paths());
  expect(classes.join(" ")).not.toContain("[object");
  expect(classes.some((name) => /_active_/u.test(name))).toBe(true);
});

it("marks the current admin page in the sidebar", async () => {
  const classes = await currentLinks(() => <AdminNav collapsed={false} />, paths.admin());
  expect(classes.join(" ")).not.toContain("[object");
  expect(classes.some((name) => /_admin__link--active_/u.test(name))).toBe(true);
});
