import { IconArrowRight, IconBrandGithub, IconBrandLinkedin, IconDownload } from "../icons";
import { CV_PDF_PATH } from "../../data/endpoints";
import { SITE_OWNER } from "../../lib/site";
import { CV_DOWNLOAD_LABEL, cvDownloadVisible } from "../../data/cvs";
import styles from "./home.module.css";

interface HomeHeroProps {
  yearsEmployed: number;
  /** The typed link to /curriculum, from the page (see there why). */
  curriculumHref: string;
}

/** The terminal window with name, role, links and the portrait. */
export function HomeHero(props: HomeHeroProps) {
  return (
    <section class={styles.hero}>
      <div class={styles.terminal}>
        <div class={styles.terminal__bar}>
          <span class={styles.terminal__dots} aria-hidden="true">
            {" "}
            <i />
            <i />
            <i />{" "}
          </span>
          <span class={styles.terminal__path}>christoph@berlin: ~</span>
        </div>

        <div class={styles.terminal__body}>
          <div>
            <p class={styles.terminal__cmd}>
              <span class={styles.terminal__prompt} aria-hidden="true">
                $
              </span>{" "}
              whoami
            </p>
            <h1 class={styles.hero__title}>{SITE_OWNER.name}</h1>
            <p class={styles.hero__role}>
              Senior Software Engineer
              <span class={styles.hero__sep} aria-hidden="true">
                //
              </span>
              Berlin
              <span class={styles.hero__sep} aria-hidden="true">
                //
              </span>
              {props.yearsEmployed}+ yrs
            </p>

            <p class={styles.terminal__cmd}>
              <span class={styles.terminal__prompt} aria-hidden="true">
                $
              </span>{" "}
              cat about.txt
            </p>
            <p class={styles.hero__text}>
              At <strong>MBition (Mercedes-Benz)</strong> I own the <strong>Python</strong> platform
              on which multiple teams build and run their <strong>LLM agents</strong>. Its service
              is the cloud backend for the in-car voice assistant in several million vehicles. My
              background is in <strong>web development</strong> with Vue, Nuxt, React and
              TypeScript.
            </p>

            <div class={styles.hero__actions}>
              <a href={props.curriculumHref} class="button button--primary">
                ./curriculum
                <IconArrowRight size={16} />
              </a>

              {cvDownloadVisible && (
                <a href={CV_PDF_PATH} download class="button button--outline button--icon">
                  <IconDownload size={16} />
                  {CV_DOWNLOAD_LABEL}
                </a>
              )}

              <a
                href={SITE_OWNER.linkedinUrl}
                target="_blank"
                rel="noopener"
                aria-label="LinkedIn profile"
                class="button button--outline button--icon"
              >
                <IconBrandLinkedin size={16} />
              </a>

              <a
                href={SITE_OWNER.githubUrl}
                target="_blank"
                rel="noopener"
                aria-label="GitHub profile"
                class="button button--outline button--icon"
              >
                <IconBrandGithub size={16} />
              </a>
            </div>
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
      </div>
    </section>
  );
}
