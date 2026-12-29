import { For } from "solid-js";
import { Link } from "@tanstack/solid-router";
import { paths } from "../lib/paths";
import { SITE_OWNER } from "../lib/site";
import styles from "./AppFooter.module.css";

const PAGES = [
  { to: paths(), text: "Home" },
  { to: paths.curriculum(), text: "Curriculum" },
] as const;

const PROFILES = [
  { href: SITE_OWNER.linkedinUrl, text: "LinkedIn", label: "LinkedIn profile" },
  { href: SITE_OWNER.githubUrl, text: "GitHub", label: "GitHub profile" },
] as const;

const LEGAL = [
  { to: paths.legalNotice(), text: "Legal notice" },
  { to: paths.privacyPolicy(), text: "Privacy policy" },
] as const;

export function AppFooter() {
  const year = new Date().getFullYear();

  return (
    <footer class={styles.footer}>
      <div class={["container", styles.inner]}>
        <div>
          <p class={styles.name}>{SITE_OWNER.name}</p>
          <small class={styles.copyright}>© 2022–{year}</small>
        </div>

        <nav class={styles.list} aria-label="Pages">
          <For each={PAGES}>
            {(page) => (
              <Link to={page.to} class={styles.link}>
                {page.text}
              </Link>
            )}
          </For>
        </nav>

        <div class={styles.list}>
          <For each={PROFILES}>
            {(profile) => (
              <a
                href={profile.href}
                target="_blank"
                rel="noopener"
                aria-label={profile.label}
                class={styles.link}
              >
                {profile.text}
              </a>
            )}
          </For>
        </div>

        <nav class={styles.list} aria-label="Legal">
          <For each={LEGAL}>
            {(page) => (
              <Link to={page.to} class={styles.link}>
                {page.text}
              </Link>
            )}
          </For>
        </nav>
      </div>
    </footer>
  );
}
