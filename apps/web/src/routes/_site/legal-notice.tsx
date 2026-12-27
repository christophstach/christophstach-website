import { Show } from "solid-js";
import { createFileRoute } from "@tanstack/solid-router";
import { EmailReveal } from "../../components/EmailReveal";
import { SITE_OWNER } from "../../lib/site";
import styles from "../../components/legal/legal.module.css";

const streetAddress: string = SITE_OWNER.streetAddress;
const postalCodeCity: string = SITE_OWNER.postalCodeCity;

function LegalNotice() {
  return (
    <article class={["container", styles.page]}>
      <p class={styles.page__kicker}>
        <span class={styles.page__prompt} aria-hidden="true">
          $
        </span>{" "}
        cat legal-notice.md
      </p>

      <h1 class={styles.page__title}>Legal notice (Impressum)</h1>

      <p class={styles.page__intro}>
        Information according to § 5 DDG (German Digital Services Act) and § 18 (2) MStV (German
        Interstate Media Treaty).
      </p>

      <div class={styles.sections}>
        <section class={styles.section} aria-labelledby="legal-provider">
          <h2 id="legal-provider" class={styles.section__heading}>
            Provider and person responsible
          </h2>
          <address class={styles.section__address}>
            {SITE_OWNER.name}
            <br />
            <Show when={streetAddress !== ""} fallback={<>{SITE_OWNER.location}</>}>
              {streetAddress}
              <br />
              <Show when={postalCodeCity !== ""} fallback={<>{SITE_OWNER.location}</>}>
                {postalCodeCity}
                <br />
                Germany
              </Show>
            </Show>
          </address>
        </section>

        <section class={styles.section} aria-labelledby="legal-contact">
          <h2 id="legal-contact" class={styles.section__heading}>
            Contact
          </h2>
          <p class={styles.section__body}>
            Email: <EmailReveal />
          </p>
        </section>

        <section class={styles.section} aria-labelledby="legal-content">
          <h2 id="legal-content" class={styles.section__heading}>
            Responsible for the content according to § 18 (2) MStV
          </h2>
          <p class={styles.section__body}>
            {SITE_OWNER.name}, {SITE_OWNER.location} (contact details as above).
          </p>
        </section>

        <section class={styles.section} aria-labelledby="legal-links">
          <h2 id="legal-links" class={styles.section__heading}>
            Content and external links
          </h2>
          <p class={styles.section__body}>
            This website is a private, non-commercial personal introduction and résumé. Its content
            was prepared with great care. Even so, no guarantee is given that it is correct,
            complete and up to date.
          </p>
          <p class={styles.section__body}>
            The operators of external websites linked here (e.g. GitHub or LinkedIn) are responsible
            for their content. No legal violations were apparent when the links were set.
          </p>
        </section>
      </div>
    </article>
  );
}

export const Route = createFileRoute("/_site/legal-notice")({
  component: LegalNotice,
});
