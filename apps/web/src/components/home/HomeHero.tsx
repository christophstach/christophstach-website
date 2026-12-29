import { IconBrandGithub, IconBrandLinkedin, IconDownload } from "../icons";
import { CV_PDF_PATH } from "../../data/endpoints";
import type { Career } from "../../lib/career";
import { SITE_OWNER } from "../../lib/site";
import { CV_DOWNLOAD_LABEL, cvDownloadVisible } from "../../data/cvs";
import { CareerChart } from "./CareerChart";
import styles from "./home.module.css";

interface HomeHeroProps {
  yearsEmployed: number;
  career: Career;
  /** The typed link to /curriculum, from the page (see there why). */
  curriculumHref: string;
}

/**
 * Who this is and what they do now, under the whole career drawn to scale. The name
 * comes first in the page's order, and on phones; a wide screen shows the career above it.
 */
export function HomeHero(props: HomeHeroProps) {
  return (
    <section class={["container", styles.hero]}>
      <div class={styles.hero__intro}>
        <h1 class={styles.hero__title}>{SITE_OWNER.name}</h1>

        <div class={styles.hero__text}>
          <p class={styles.hero__role}>
            Senior Software Engineer in Berlin, {String(props.yearsEmployed)}+ years
          </p>
          <p class={styles.hero__lead}>
            At <strong>MBition (Mercedes-Benz)</strong> I own the <strong>Python</strong> platform
            on which multiple teams build and run their <strong>LLM agents</strong>: the cloud
            backend for the in-car voice assistant in several million vehicles.
          </p>
        </div>

        <div class={styles.hero__actions}>
          <a href={props.curriculumHref} class="button button--primary button--large">
            Read the curriculum
          </a>

          {cvDownloadVisible && (
            <a
              href={CV_PDF_PATH}
              download
              class="button button--outline button--large button--icon"
            >
              <IconDownload size={20} />
              {CV_DOWNLOAD_LABEL}
            </a>
          )}

          <a
            href={SITE_OWNER.linkedinUrl}
            target="_blank"
            rel="noopener"
            aria-label="LinkedIn profile"
            class="button button--outline button--large button--icon"
          >
            <IconBrandLinkedin size={20} />
          </a>

          <a
            href={SITE_OWNER.githubUrl}
            target="_blank"
            rel="noopener"
            aria-label="GitHub profile"
            class="button button--outline button--large button--icon"
          >
            <IconBrandGithub size={20} />
          </a>
        </div>

        <img
          src="/images/hero.webp"
          alt="Portrait of Christoph Stach"
          width="272"
          height="288"
          decoding="async"
          fetchpriority="high"
          class={styles.hero__portrait}
        />
      </div>

      <CareerChart career={props.career} />
    </section>
  );
}
