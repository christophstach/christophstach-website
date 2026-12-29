import styles from "./home.module.css";

/** What Christoph works on and has worked on, in prose. */
export function HomeAbout() {
  return (
    <section class={[styles.about, "reveal--scroll"]}>
      <h2 class="section-label">about</h2>

      <div class={styles.about__content}>
        <p>
          At <strong>MBition</strong>, I re-architected the agent platform from synchronous to fully
          asynchronous <strong>Python</strong>, which removed the need for multiple worker
          processes. I also rebuilt its CI/CD pipelines and gave every merge request its own{" "}
          <strong>Kubernetes</strong> pod, so contributors can validate their changes.
        </p>

        <p>
          Before that, on the company's speech platform, I built a no-code platform for configuring
          and deploying speech applications, shipping features end-to-end in{" "}
          <strong>Vue and Nuxt</strong> with strict <strong>TypeScript</strong>. I owned code
          quality across the team and consolidated multiple products into a pnpm monorepo.
        </p>

        <p>
          Earlier, alongside my studies at DERICON, I built and owned a graph-based no-code workflow
          builder in <strong>React and Remix</strong>. At SLH, I modernized a legacy PHP application
          into a modular frontend/backend architecture.
        </p>

        <p>
          I hold a <strong>B.Sc.</strong> and an <strong>M.Sc. in Applied Computer Science</strong>{" "}
          from{" "}
          <a href="https://www.htw-berlin.de/" target="_blank" rel="noopener" class="text-link">
            HTW Berlin
          </a>
          , specializing in data science and health computing, with theses on style transfer for
          low-power hardware and nanopore-based DNA sequencing.
        </p>
      </div>
    </section>
  );
}
