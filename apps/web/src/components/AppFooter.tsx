import { Link } from "@tanstack/solid-router";
import { IconBrandGithub, IconBrandLinkedin } from "./icons";
import { SITE_OWNER } from "../lib/site";
import styles from "./AppFooter.module.css";

export function AppFooter() {
  const year = new Date().getFullYear();

  return (
    <footer class={styles.footer}>
      <div class={["container", styles.inner]}>
        <div class={styles.meta}>
          <small>
            © 2022–{year} {SITE_OWNER.name}
          </small>

          <nav class={styles.legal} aria-label="Legal">
            <Link to="/legal-notice" class={styles.legal__link}>
              Legal notice
            </Link>
            <Link to="/privacy-policy" class={styles.legal__link}>
              Privacy policy
            </Link>
          </nav>
        </div>

        <div class={styles.social}>
          <a
            href={SITE_OWNER.linkedinUrl}
            target="_blank"
            rel="noopener"
            aria-label="LinkedIn profile"
            class="icon-button"
          >
            <IconBrandLinkedin size={20} />
          </a>
          <a
            href={SITE_OWNER.githubUrl}
            target="_blank"
            rel="noopener"
            aria-label="GitHub profile"
            class="icon-button"
          >
            <IconBrandGithub size={20} />
          </a>
        </div>
      </div>
    </footer>
  );
}
