import { Outlet, createRootRoute, createRoute, lazyRouteComponent } from "@tanstack/solid-router";
import { Loading } from "solid-js";
import { paths } from "../../src/lib/paths";

// As in the site: each page is a chunk of its own, under the root's Loading.
const pages = () => import("./router-pages");

const root = createRootRoute({
  component: () => (
    <Loading>
      <Outlet />
    </Loading>
  ),
});

export const routeTree = root.addChildren([
  createRoute({
    getParentRoute: () => root,
    path: paths(),
    component: lazyRouteComponent(pages, "Counter"),
  }),
  createRoute({
    getParentRoute: () => root,
    path: paths.curriculum(),
    component: lazyRouteComponent(pages, "Other"),
  }),
]);
