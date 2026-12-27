import { For } from "solid-js";
import { Link, useLocation } from "@tanstack/solid-router";
import { ThemeToggle } from "./ThemeToggle";
import { linkClass } from "../lib/link-class";
import { paths } from "../lib/paths";
import styles from "./AppHeader.module.css";

const LINKS = [
  { id: "nav-home", to: paths(), text: "Home" },
  { id: "nav-curriculum", to: paths.curriculum(), text: "Curriculum" },
] as const;

export function AppHeader() {
  const location = useLocation();

  return (
    <header class={styles.header}>
      <div class={["container", styles.inner]}>
        <Link id="header-brand" to="/" class={styles.brand}>
          <span class={styles.brandLong}>Christoph</span>
          <span class={styles.brandShort}>C.</span>
          <span class={styles.brandAccent}>Stach</span>
        </Link>

        <div class={styles.actions}>
          <nav id="primary-nav" class={styles.nav} aria-label="Primary">
            <For each={LINKS}>
              {(link) => (
                <Link
                  id={link.id}
                  to={link.to}
                  aria-current={location().pathname === link.to ? "page" : undefined}
                  class={linkClass(styles.link, location().pathname === link.to && styles.active)}
                >
                  {link.text}
                </Link>
              )}
            </For>
          </nav>

          <div id="header-theme-control" class={styles.control}>
            <ThemeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}
