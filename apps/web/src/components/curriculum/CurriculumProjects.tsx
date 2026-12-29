import { For, Show } from "solid-js";
import { CvText } from "../CvText";
import type { CvWebsiteProject } from "../../data/public-api";
import styles from "./curriculum.module.css";

/** The website CV's projects, side by side. */
export function CurriculumProjects(props: { projects: CvWebsiteProject[] }) {
  return (
    <section class={styles.projects} aria-labelledby="curriculum-projects">
      <div class="container">
        <h2 id="curriculum-projects" class="section-title">
          Projects
        </h2>

        <ul class={styles.projects__grid}>
          <For each={props.projects}>
            {(project) => (
              <li class={styles.project}>
                <h3 class={styles.project__title}>
                  <Show when={project.url !== ""} fallback={<CvText text={project.title} />}>
                    <a href={project.url} class="text-link" target="_blank" rel="noopener">
                      {project.title}
                    </a>
                  </Show>
                </h3>

                <p>
                  <CvText text={project.description} />
                </p>

                <ul class={["terms", styles.project__tech]} aria-label="Technologies">
                  <For each={project.tech}>
                    {(tech) => (
                      <li>
                        <CvText text={tech} />
                      </li>
                    )}
                  </For>
                </ul>
              </li>
            )}
          </For>
        </ul>
      </div>
    </section>
  );
}
