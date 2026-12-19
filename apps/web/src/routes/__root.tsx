import { Errored, Loading } from "solid-js";
import { Outlet, createRootRoute, useLocation } from "@tanstack/solid-router";
import { ErrorPage } from "../components/ErrorPage";
import { reloadForStaleBuild } from "../lib/stale-build";

function errorStatus(error: unknown): number {
  if (typeof error === "object" && error !== null && "status" in error) {
    const { status } = error;
    return typeof status === "number" ? status : 500;
  }

  return 500;
}

function errorMessage(error: unknown): { message?: string } {
  return error instanceof Error ? { message: error.message } : {};
}

function RootError(props: { error: unknown }) {
  const location = useLocation();
  const target = () => `${location().pathname}${location().searchStr}${location().hash}`;

  return reloadForStaleBuild(props.error, target()) ? null : (
    <ErrorPage status={errorStatus(props.error)} {...errorMessage(props.error)} />
  );
}

function RootLayout() {
  return (
    <Loading>
      <Errored fallback={(error) => <RootError error={error()} />}>
        <Outlet />
      </Errored>
    </Loading>
  );
}

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: () => <ErrorPage status={404} />,
  errorComponent: (props) => <RootError error={props.error} />,
});
