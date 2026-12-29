import styles from "./home.module.css";

/** What Christoph has worked on, place by place, the current one first. */
export function HomeAbout() {
  return (
    <section class={["container", styles.work]} aria-labelledby="home-work-heading">
      <div class={styles.work__head}>
        <h2 id="home-work-heading" class="section-title">
          Work and studies
        </h2>
        <p class={styles.lead}>
          My background is in <strong>web development</strong> with Vue, Nuxt, React and TypeScript.
        </p>
      </div>

      <div class={styles.work__rows}>
        <div class={styles.work__row}>
          <h3 class={styles.work__place}>
            MBition, agent platform <span class="state">Now</span>
          </h3>
          <p>
            I re-architected the agent platform from synchronous to fully asynchronous{" "}
            <strong>Python</strong>, which removed the need for multiple worker processes. I also
            rebuilt its CI/CD pipelines and gave every merge request its own{" "}
            <strong>Kubernetes</strong> pod, so contributors can validate their changes.
          </p>
        </div>

        <div class={styles.work__row}>
          <h3 class={styles.work__place}>MBition, speech platform</h3>
          <p>
            I built a no-code platform for configuring and deploying speech applications, shipping
            features end-to-end in <strong>Vue and Nuxt</strong> with strict{" "}
            <strong>TypeScript</strong>. I owned code quality across the team and consolidated
            multiple products into a pnpm monorepo.
          </p>
        </div>

        <div class={styles.work__row}>
          <h3 class={styles.work__place}>DERICON</h3>
          <p>
            Alongside my studies, I built and owned a graph-based no-code workflow builder in{" "}
            <strong>React and Remix</strong>.
          </p>
        </div>

        <div class={styles.work__row}>
          <h3 class={styles.work__place}>SLH</h3>
          <p>I modernized a legacy PHP application into a modular frontend/backend architecture.</p>
        </div>

        <div class={styles.work__row}>
          <h3 class={styles.work__place}>
            <a href="https://www.htw-berlin.de/" target="_blank" rel="noopener" class="text-link">
              HTW Berlin
            </a>
          </h3>
          <p>
            I hold a <strong>B.Sc.</strong> and an{" "}
            <strong>M.Sc. in Applied Computer Science</strong>, specializing in data science and
            health computing, with theses on style transfer for low-power hardware and
            nanopore-based DNA sequencing.
          </p>
        </div>
      </div>
    </section>
  );
}
