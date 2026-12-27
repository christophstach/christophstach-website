import { createQuery } from "../../lib/query";
import { IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand } from "../icons";
import { Show, createEffect, createSignal } from "solid-js";
import { AdminNav } from "./AdminNav";
import { AdminSession } from "./AdminSession";
import type { ParentProps } from "solid-js";
import { adminCoverLettersQuery, adminCvsQuery } from "../../lib/admin/queries";
import { letterChecks, cvChecks } from "../../lib/admin/page-checks";
import { checkAdminLetterPages } from "../../lib/admin/letters";
import { checkCvPages } from "../../lib/admin/cvs";
import { pageCookie } from "../../lib/cookies";
import { paths } from "../../lib/paths";
import "@christophstach/ui/styles/admin";
import styles from "./AdminLayout.module.css";

// A cookie rather than localStorage, so the server renders the sidebar in the
// state it was left in and nothing jumps on hydration.
const COLLAPSED_COOKIE = "admin-sidebar-collapsed";

/** The admin's frame: the sidebar with its sections, the session, the page. */
export function AdminShell(props: ParentProps) {
  const cvs = createQuery(adminCvsQuery);
  const letters = createQuery(adminCoverLettersQuery);

  // After a deploy no CV or letter has a page check on the new build, nor
  // does one written straight to the database; run them in the background
  // (browser only) so the lists show every page status. Only a request starts
  // them, never a refetched list.
  createEffect(
    () => ({ list: cvs().cvs, request: cvChecks.pending() }),
    ({ list, request }) => {
      if (request !== undefined) {
        void cvChecks.run(request, list, (id) => checkCvPages({ id }));
      }
    },
  );
  createEffect(
    () => ({ list: letters(), request: letterChecks.pending() }),
    ({ list, request }) => {
      if (request !== undefined) {
        void letterChecks.run(request, list, (id) => checkAdminLetterPages(id));
      }
    },
  );

  const [collapsed, setCollapsed] = createSignal(pageCookie(COLLAPSED_COOKIE) === "true");

  function toggleCollapsed() {
    const next = !collapsed();

    setCollapsed(next);
    document.cookie = `${COLLAPSED_COOKIE}=${String(next)}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }

  return (
    <div class={[styles.admin, { [styles["admin--collapsed"] ?? ""]: collapsed() }]}>
      <a class="skip-link" href="#main">
        Skip to content
      </a>

      <aside class={styles.admin__sidebar}>
        <div class={styles.admin__top}>
          {/* A shell path: `~` leads back to the public site, `/admin` to the admin. */}
          <p class={styles.admin__path}>
            <a href={paths()} class={styles["admin__path-home"]} title="Back to the site">
              ~
            </a>
            <a href={paths.admin()} class={[styles["admin__path-admin"], styles.admin__label]}>
              /admin
            </a>
          </p>

          <button
            type="button"
            class={["icon-button", styles.admin__collapse]}
            aria-label={collapsed() ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed() ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={collapsed() ? "false" : "true"}
            aria-controls="admin-sidebar-body"
            onClick={toggleCollapsed}
          >
            <Show when={collapsed()} fallback={<IconLayoutSidebarLeftCollapse size={20} />}>
              <IconLayoutSidebarLeftExpand size={20} />
            </Show>
          </button>
        </div>

        <AdminNav collapsed={collapsed()} />

        <AdminSession collapsed={collapsed()} />
      </aside>

      <main id="main" class={styles.admin__main} tabindex="-1">
        {props.children}
      </main>
    </div>
  );
}
