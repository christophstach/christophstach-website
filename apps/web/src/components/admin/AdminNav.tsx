import { For, Show, createMemo } from "solid-js";
import { Link, useLocation } from "@tanstack/solid-router";
import type { AdminSection } from "../../data/admin";
import { adminSections } from "../../data/admin";
import { paths } from "../../lib/paths";
import styles from "./AdminLayout.module.css";

/** The admin sections, each with its pages under it while the sidebar is open. */
export function AdminNav(props: { collapsed: boolean }) {
  const location = useLocation();

  // The overview is active on /admin only, a section on its subpages too.
  const isActive = (to: string) =>
    to === paths.admin()
      ? location().pathname === to
      : location().pathname === to || location().pathname.startsWith(`${to}/`);

  const hasActiveChild = (section: AdminSection) =>
    section.pages?.some((link) => isActive(link.to)) === true;

  // Below 48rem the nested lists under each section are hidden; surface the
  // active section's child routes in a compact horizontal strip instead.
  const activeSubnav = createMemo(() => {
    const match = adminSections.find((section) => isActive(section.to) || hasActiveChild(section));

    return match?.pages !== undefined && match.pages.length > 0
      ? { label: match.label, pages: match.pages }
      : undefined;
  });

  return (
    <nav id="admin-sidebar-body" class={styles.admin__nav} aria-label="Admin sections">
      <ul class={styles["admin__nav-list"]}>
        <For each={adminSections}>
          {(section) => (
            <li class={{ [styles["admin__nav-home"] ?? ""]: section.to === paths.admin() }}>
              <Link
                to={section.to}
                title={props.collapsed ? section.label : undefined}
                aria-current={isActive(section.to) && !hasActiveChild(section) ? "page" : undefined}
                class={[
                  styles.admin__item,
                  styles.admin__link,
                  {
                    [styles["admin__link--active"] ?? ""]:
                      isActive(section.to) && !hasActiveChild(section),
                    [styles["admin__link--parent"] ?? ""]: hasActiveChild(section),
                  },
                ]}
              >
                <section.icon size={18} class={styles.admin__icon} />
                <span class={styles.admin__label}>{section.label}</span>
              </Link>

              <Show when={!props.collapsed && section.pages}>
                <ul class={styles.admin__content} aria-label={section.label}>
                  <For each={section.pages}>
                    {(link) => (
                      <li>
                        <Link
                          to={link.to}
                          aria-current={isActive(link.to) ? "page" : undefined}
                          class={[
                            styles["admin__content-link"],
                            {
                              [styles["admin__content-link--active"] ?? ""]: isActive(link.to),
                            },
                          ]}
                        >
                          <link.icon size={14} />
                          {link.label}
                        </Link>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
            </li>
          )}
        </For>
      </ul>

      <Show when={activeSubnav()}>
        {(subnav) => (
          <ul class={styles.admin__subnav} aria-label={`${subnav().label} pages`}>
            <For each={subnav().pages}>
              {(link) => (
                <li>
                  <Link
                    to={link.to}
                    aria-current={isActive(link.to) ? "page" : undefined}
                    class={[
                      styles["admin__subnav-link"],
                      {
                        [styles["admin__subnav-link--active"] ?? ""]: isActive(link.to),
                      },
                    ]}
                  >
                    <link.icon size={14} class={styles.admin__icon} />
                    {link.label}
                  </Link>
                </li>
              )}
            </For>
          </ul>
        )}
      </Show>
    </nav>
  );
}
