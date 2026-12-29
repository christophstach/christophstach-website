import { Show } from "solid-js";
import { createFileRoute } from "@tanstack/solid-router";
import { CV_PDF_PATH } from "../../data/endpoints";
import { IconDownload } from "../../components/icons";
import { CurriculumProjects } from "../../components/curriculum/CurriculumProjects";
import { CvTimeline } from "../../components/CvTimeline";
import { CV_DOWNLOAD_LABEL, cvDownloadVisible } from "../../data/cvs";
import type { PrintedCv } from "../../lib/cv";
import styles from "../../components/curriculum/curriculum.module.css";

async function getCurriculumData(): Promise<PrintedCv> {
  "use server";

  const { callApi } = await import("../../server/private-api");

  return callApi((api) => api.publicData.websiteCv());
}

function Curriculum() {
  const cv = Route.useLoaderData();

  return (
    <>
      <div class={["container", styles.head]}>
        <h1 class={styles.head__title}>Curriculum</h1>

        <div>
          <p class={styles.head__intro}>
            A concise overview of my professional experience and education: over a decade of
            full-stack engineering with Vue/Nuxt, React/Next.js, and NestJS, more recently extending
            into Python for AI and LLM agents at MBition (Mercedes-Benz), and a B.Sc. and M.Sc. in
            Applied Computer Science focused on AI, bioinformatics, deep learning, and data science.
          </p>

          {cvDownloadVisible && (
            <p class={styles.head__actions}>
              <a
                href={CV_PDF_PATH}
                download
                class="button button--primary button--large button--icon"
              >
                <IconDownload size={20} />
                {CV_DOWNLOAD_LABEL}
              </a>
            </p>
          )}
        </div>
      </div>

      <section class={["container", styles.section]} aria-labelledby="curriculum-experience">
        <h2 id="curriculum-experience" class="section-title">
          Experience
        </h2>
        <CvTimeline entries={cv().experience} />
      </section>

      <section class={["container", styles.section]} aria-labelledby="curriculum-education">
        <h2 id="curriculum-education" class="section-title">
          Education
        </h2>
        <CvTimeline entries={cv().education} />
      </section>

      <Show when={cv().projects.length > 0}>
        <CurriculumProjects projects={cv().projects} />
      </Show>
    </>
  );
}

export const Route = createFileRoute("/_site/curriculum")({
  loader: () => getCurriculumData(),
  component: Curriculum,
});
