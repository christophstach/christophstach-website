import { IconBrandGithub, IconBrandLinkedin, IconCopy, IconDownload, IconMail } from "../icons";
import { Show, createSignal, onSettled } from "solid-js";
import { CV_DOWNLOAD_LABEL, cvDownloadVisible } from "../../data/cvs";
import { resolveOwnerEmail } from "../../lib/site";
import styles from "./home.module.css";

export interface HomeContactCtaProps {
  githubUrl: string;
  linkedinUrl: string;
  curriculumHref: string;
  cvPdfHref: string;
}

/** The end of the page, on ink: email first, then the other ways to continue. */
export function HomeContactCta(props: HomeContactCtaProps) {
  const [revealed, setRevealed] = createSignal<string | null>(null);
  const [status, setStatus] = createSignal<"idle" | "copied" | "error">("idle");
  let resetTimer: ReturnType<typeof setTimeout> | undefined;

  onSettled(() => () => {
    if (resetTimer !== undefined) {
      clearTimeout(resetTimer);
    }
  });

  function revealEmail() {
    setRevealed(resolveOwnerEmail());
  }

  async function copyEmail() {
    if (resetTimer !== undefined) {
      clearTimeout(resetTimer);
      resetTimer = undefined;
    }

    try {
      await navigator.clipboard.writeText(revealed() ?? resolveOwnerEmail());
      setStatus("copied");
      resetTimer = setTimeout(() => {
        setStatus("idle");
        resetTimer = undefined;
      }, 2500);
    } catch {
      setStatus("error");
    }
  }

  const statusMessage = () => {
    if (status() === "copied") {
      return "Email copied to clipboard.";
    }

    if (status() === "error") {
      return revealed() === null
        ? "Could not copy email. Reveal and use the mail link directly."
        : "Could not copy email. Use the mail link directly.";
    }

    return "";
  };

  return (
    <section class={["on-ink", styles.contact]} aria-labelledby="home-contact-heading">
      <div class={["container", styles.contact__inner]}>
        <div>
          <h2 id="home-contact-heading" class={styles.contact__title}>
            Write to me
          </h2>
          <p class={styles.lead}>Full work history, downloadable CV, or direct contact by email.</p>
        </div>

        <div>
          <div class={styles.contact__mail}>
            <Show
              when={revealed()}
              fallback={
                <button
                  type="button"
                  class="button button--outline button--large button--icon"
                  onClick={revealEmail}
                >
                  <IconMail size={20} />
                  Reveal email
                </button>
              }
            >
              {(email) => (
                <a
                  href={`mailto:${email()}`}
                  class={["text-link", styles.contact__link, styles.contact__address]}
                >
                  <IconMail size={20} />
                  {email()}
                </a>
              )}
            </Show>

            <button
              type="button"
              class="button button--outline button--large button--icon"
              onClick={() => {
                void copyEmail();
              }}
            >
              <IconCopy size={20} />
              {status() === "copied" ? "Copied" : "Copy email"}
            </button>

            <span
              class={[
                styles.contact__status,
                { [styles["contact__status--error"] ?? ""]: status() === "error" },
              ]}
              role="status"
              aria-live="polite"
            >
              {statusMessage()}
            </span>
          </div>

          <div class={styles.contact__actions}>
            <a href={props.curriculumHref} class={["text-link", styles.contact__link]}>
              Curriculum
            </a>

            <Show when={cvDownloadVisible && props.cvPdfHref !== ""}>
              <a href={props.cvPdfHref} download class={["text-link", styles.contact__link]}>
                <IconDownload size={20} />
                {CV_DOWNLOAD_LABEL}
              </a>
            </Show>

            <a
              href={props.linkedinUrl}
              target="_blank"
              rel="noopener"
              class={["text-link", styles.contact__link]}
            >
              <IconBrandLinkedin size={20} />
              LinkedIn
            </a>

            <a
              href={props.githubUrl}
              target="_blank"
              rel="noopener"
              class={["text-link", styles.contact__link]}
            >
              <IconBrandGithub size={20} />
              GitHub
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
