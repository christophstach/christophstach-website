import { Show } from "solid-js";
import { createFileRoute } from "@tanstack/solid-router";
import { EmailReveal } from "../../components/EmailReveal";
import { SITE_OWNER } from "../../lib/site";
import styles from "../../components/legal/legal.module.css";

const streetAddress: string = SITE_OWNER.streetAddress;
const postalCodeCity: string = SITE_OWNER.postalCodeCity;

function PrivacyPolicy() {
  return (
    <article class={["container", styles.page]}>
      <p class={styles.page__kicker}>
        <span class={styles.page__prompt} aria-hidden="true">
          $
        </span>{" "}
        cat privacy-policy.md
      </p>

      <h1 class={styles.page__title}>Privacy policy</h1>

      <p class={styles.page__intro}>
        How this website processes personal data (Art. 13 GDPR) and uses cookies (§ 25 TDDDG, the
        German law on privacy in telecommunications and digital services).
      </p>

      <div class={styles.sections}>
        <section class={styles.section} aria-labelledby="privacy-controller">
          <h2 id="privacy-controller" class={styles.section__heading}>
            1. Controller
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
            <br />
            Email: <EmailReveal />
          </address>
        </section>

        <section class={styles.section} aria-labelledby="privacy-hosting">
          <h2 id="privacy-hosting" class={styles.section__heading}>
            2. Hosting and server logs (Cloudflare)
          </h2>
          <p class={styles.section__body}>
            This website is hosted by Cloudflare Inc. (101 Townsend Street, San Francisco, CA 94107,
            USA) on its global edge network. When you open a page, the hosting provider
            automatically processes technically necessary access data in server logs, in particular
            your IP address, the date and time of the request, the requested URL, the HTTP status
            code, the amount of data transferred, the referrer URL, and information about your
            browser and operating system.
          </p>
          <p class={styles.section__body}>
            This is done to provide the website securely and reliably and to prevent abuse, based on
            Art. 6 (1) (f) GDPR (legitimate interest). Cloudflare may also process data in the USA.
            The safeguards for international data transfers, including the EU Standard Contractual
            Clauses, are described in{" "}
            <a href="https://www.cloudflare.com/cloudflare-customer-dpa/">
              Cloudflare’s data processing addendum
            </a>
            .
          </p>
        </section>

        <section class={styles.section} aria-labelledby="privacy-database">
          <h2 id="privacy-database" class={styles.section__heading}>
            3. Public résumé data and edge caching (Cloudflare D1)
          </h2>
          <p class={styles.section__body}>
            The public content of this website (work experience, education, skills and projects) is
            stored in Cloudflare D1 and loaded when needed. Cloudflare Browser Run creates the PDF
            version of the résumé. Public pages, data and the public PDF are cached in the
            Cloudflare network. No personal data of visitors is stored in this database when they
            visit the public pages.
          </p>
        </section>

        <section class={styles.section} aria-labelledby="privacy-cookies">
          <h2 id="privacy-cookies" class={styles.section__heading}>
            4. Cookies and technically necessary storage (§ 25 TDDDG)
          </h2>
          <p class={styles.section__body}>
            This website only sets technically necessary cookies within the meaning of § 25 (2) no.
            2 TDDDG. It uses no tracking, analytics or marketing cookies.
          </p>
          <ul class={styles.section__list}>
            <li>
              <code class={styles.section__code}>color-mode</code>: stores the color scheme you
              chose (<code class={styles.section__code}>system</code>,{" "}
              <code class={styles.section__code}>light</code> or{" "}
              <code class={styles.section__code}>dark</code>) when you use the theme switch (kept
              for 1 year, <code class={styles.section__code}>SameSite=Lax</code>). The legal basis
              is § 25 (2) no. 2 TDDDG and Art. 6 (1) (f) GDPR.
            </li>
            <li>
              <code class={styles.section__code}>__Secure-better-auth.state</code> (kept for 5
              minutes), <code class={styles.section__code}>__Secure-better-auth.session_token</code>{" "}
              (7 days) and{" "}
              <code class={styles.section__code}>__Secure-better-auth.session_data</code> (5
              minutes): only used when the website’s owner signs in to the protected admin area (
              <code class={styles.section__code}>/admin</code>) with Google OAuth. Regular visitors
              don’t receive these cookies, and a connection to Google is only made when the owner’s
              sign-in is actively opened.
            </li>
          </ul>
        </section>

        <section class={styles.section} aria-labelledby="privacy-fonts">
          <h2 id="privacy-fonts" class={styles.section__heading}>
            5. Self-hosted fonts
          </h2>
          <p class={styles.section__body}>
            The fonts used here (IBM Plex Sans and JetBrains Mono) are delivered as part of this
            website through Fontsource. Loading them makes no connection to external servers such as
            Google Fonts.
          </p>
        </section>

        <section class={styles.section} aria-labelledby="privacy-analytics">
          <h2 id="privacy-analytics" class={styles.section__heading}>
            6. Audience measurement with Cloudflare Web Analytics
          </h2>
          <p class={styles.section__body}>
            This website uses Cloudflare Web Analytics, a service of Cloudflare Inc. (address in
            section 2). For this, your browser loads a script from{" "}
            <code class={styles.section__code}>static.cloudflareinsights.com</code> and sends
            measurements to Cloudflare. They cover the page you opened, the page you came from
            (referrer), your browser, operating system, type of device and country, as well as
            loading times and other technical performance data. For technical reasons, your IP
            address is processed during the transfer too.
          </p>
          <p class={styles.section__body}>
            The service sets no cookies. According to Cloudflare, individual visitors are not
            tracked across different websites. I only see aggregated statistics. Cloudflare keeps
            the full measurements for 7 days and only a sample after that; the statistics are
            available for up to six months.
          </p>
          <p class={styles.section__body}>
            The measurements serve to understand and improve how the website is used and how fast it
            loads. The legal basis is Art. 6 (1) (f) GDPR (legitimate interest). You can object to
            the processing under Art. 21 GDPR or block the script in your browser; the website works
            without it. For processing in the USA, section 2 applies.
          </p>
        </section>

        <section class={styles.section} aria-labelledby="privacy-links">
          <h2 id="privacy-links" class={styles.section__heading}>
            7. No advertising, and external links
          </h2>
          <p class={styles.section__body}>
            This website uses no advertising networks and no embedded social media plugins.
            References to external profiles (e.g. GitHub or LinkedIn) are plain links; data is only
            sent to these providers when you actively click a link.
          </p>
        </section>

        <section class={styles.section} aria-labelledby="privacy-contact">
          <h2 id="privacy-contact" class={styles.section__heading}>
            8. Contact by email
          </h2>
          <p class={styles.section__body}>
            If you write to me by email, the information you send (e.g. email address, name and
            message) is processed only to handle your request (Art. 6 (1) (b) GDPR for
            pre-contractual requests, otherwise Art. 6 (1) (f) GDPR). The data is deleted once it is
            no longer needed for this purpose and no statutory retention obligations apply.
          </p>
        </section>

        <section class={styles.section} aria-labelledby="privacy-rights">
          <h2 id="privacy-rights" class={styles.section__heading}>
            9. Your rights as a data subject
          </h2>
          <p class={styles.section__body}>
            Under the GDPR you have the right to access the personal data concerning you (Art. 15
            GDPR), to have inaccurate data corrected (Art. 16 GDPR), to erasure (Art. 17 GDPR), to
            restriction of processing (Art. 18 GDPR), to data portability (Art. 20 GDPR), and to
            object to processing on grounds relating to your particular situation (Art. 21 GDPR).
          </p>
          <p class={styles.section__body}>
            You also have the right to lodge a complaint with a data protection supervisory
            authority (Art. 77 GDPR), in particular the one responsible for Berlin:
          </p>
          <address class={styles.section__address}>
            <span lang="de">Berliner Beauftragte für Datenschutz und Informationsfreiheit</span>
            <br />
            Alt-Moabit 59–61
            <br />
            10555 Berlin, Germany
            <br />
            <a
              href="https://www.datenschutz-berlin.de"
              target="_blank"
              rel="noopener"
              class="text-link"
            >
              Website of the Berlin data protection authority
            </a>
          </address>
        </section>
      </div>
    </article>
  );
}

export const Route = createFileRoute("/_site/privacy-policy")({
  component: PrivacyPolicy,
});
