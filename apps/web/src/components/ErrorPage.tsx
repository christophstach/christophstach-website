import { SiteLayout } from "./SiteLayout";
import { SiteMeta } from "../seo";
import { httpStatus } from "@solidjs/web";
import { Link, useLocation } from "@tanstack/solid-router";
import styles from "./ErrorPage.module.css";
import { Show, untrack } from "solid-js";

interface ErrorPageProps {
  status: number;
  /** What went wrong; a 404 names the address instead. */
  message?: string;
}

/** The themed error page, for unknown paths and failed renders. */
export function ErrorPage(props: ErrorPageProps) {
  const location = useLocation();

  // The response answers with the page's status during SSR (a no-op in the browser).
  httpStatus(untrack(() => props.status));
  const notFound = () => props.status === 404;

  const heading = () => (notFound() ? "Page not found" : "Something went wrong");

  return (
    <SiteLayout>
      <SiteMeta
        path={location().pathname}
        title={notFound() ? "Page not found" : "Error"}
        robots="noindex"
      />

      <div class={["container", styles.error]}>
        <h1 class={styles.heading}>{heading()}</h1>

        <p class={styles.message}>
          <Show
            when={notFound()}
            fallback={`Error ${String(props.status)}. ${props.message ?? "Something went wrong on this end."}`}
          >
            Error {String(props.status)}. There is nothing at{" "}
            <span class={styles.path}>{location().pathname}</span>.
          </Show>
        </p>

        <div class={styles.actions}>
          <Link to="/" class="button button--primary button--large">
            Go to the home page
          </Link>

          <Link to="/curriculum" class="button button--outline button--large">
            Curriculum
          </Link>
        </div>
      </div>
    </SiteLayout>
  );
}
