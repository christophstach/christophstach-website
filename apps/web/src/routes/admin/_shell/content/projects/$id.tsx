import { createQuery, preloadQuery } from "../../../../../lib/query";
import { For, Show, createMemo, createSignal, snapshot } from "solid-js";
import { deleteAdminProject, saveAdminProject } from "../../../../../lib/admin/content";
import { adminProjectsQuery, adminCvsQuery } from "../../../../../lib/admin/queries";
import { useAppNavigate } from "../../../../../lib/navigation";
import { AdminFormSection } from "../../../../../components/admin/AdminFormSection";
import { AdminMenu } from "../../../../../components/admin/AdminMenu";
import { AdminMeta } from "../../../../../components/admin/AdminMeta";
import { AdminSaveBar } from "../../../../../components/admin/AdminSaveBar";
import { IconTrash } from "../../../../../components/icons";
import type { ProjectRecord } from "../../../../../data/projects";
import { createFileRoute } from "@tanstack/solid-router";
import { cvChecks } from "../../../../../lib/admin/page-checks";
import { paths } from "../../../../../lib/paths";
import styles from "../../../../../components/admin/page-cv-projects-id.module.css";
import { useAdminRequest } from "../../../../../lib/admin/request";
import { useDraft } from "../../../../../lib/admin/draft";

/** The form's state: tech as one comma-separated line. */
function toForm(project: ProjectRecord) {
  return {
    name: project.name,
    note: project.note,
    title: project.title,
    description: project.description,
    tech: project.tech.join(", "),
    url: project.url,
  };
}

type ProjectForm = ReturnType<typeof toForm>;

const EMPTY_FORM: ProjectForm = {
  name: "",
  note: "",
  title: "",
  description: "",
  tech: "",
  url: "",
};

function ProjectEditor() {
  const params = Route.useParams();
  const navigate = useAppNavigate();
  const projects = createQuery(adminProjectsQuery);
  const cvs = createQuery(adminCvsQuery);
  const [removing, setRemoving] = createSignal(false);
  // While deleting, the refetched list no longer has the project: keep
  // showing the last one until the page has navigated away.
  const stored = createMemo((previous?: ProjectRecord) => {
    const project = projects().find((candidate) => candidate.id === params().id);

    if (project !== undefined) {
      return project;
    }

    if (removing() && previous !== undefined) {
      return previous;
    }

    throw Object.assign(new Error(`No project "${params().id}".`), { status: 404 });
  });
  const { form, setForm, saved, dirty, reset, leave } = useDraft(
    () => toForm(stored()),
    EMPTY_FORM,
  );
  const request = useAdminRequest();
  const usedBy = () => cvs().cvs.filter((cv) => cv.projects.includes(params().id));
  const heading = () => [form.name, form.title].find((text) => text !== "") ?? params().id;

  const bind = (key: keyof ProjectForm) => ({
    value: form[key],
    onInput: (event: InputEvent & { currentTarget: HTMLInputElement | HTMLTextAreaElement }) => {
      const { value } = event.currentTarget;

      setForm((draft) => {
        draft[key] = value;
      });
    },
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();

    const draft = snapshot(form);
    const project = { ...draft, id: params().id, tech: draft.tech.split(",") };

    if (await request.run(() => saveAdminProject(project, { create: false }))) {
      cvChecks.request();
    }
  }

  async function remove() {
    const label = saved().name === "" ? saved().title : saved().name;

    if (!confirm(`Delete the project "${label}"? Cvs that show it drop it.`)) {
      return;
    }

    setRemoving(true);

    if (await request.run(() => deleteAdminProject(params().id))) {
      cvChecks.request();
      leave();
      navigate(paths.admin.content.projects());
    } else {
      setRemoving(false);
    }
  }

  return (
    <form class="admin-page" onSubmit={(event) => void save(event)}>
      <AdminMeta title={`${heading()} · Projects · Admin`} />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">
            <a href={paths.admin.content()}>~/admin/content</a> /{" "}
            <a href={paths.admin.content.projects()}>projects</a> / {params().id}
          </p>
          <h1 class="admin-head__title">{heading()}</h1>
          <p class="admin-head__sub">
            Printed by the CVs that pick it; /curriculum shows the website CV's.
          </p>
        </div>

        <AdminMenu
          label="Project actions"
          actions={[{ label: "Delete", icon: IconTrash, run: () => void remove(), danger: true }]}
        />
      </header>

      <Show when={request.error() !== "" && !dirty()}>
        <p class="admin-error" role="alert">
          {request.error()}
        </p>
      </Show>

      <div class="panels">
        <AdminFormSection title="in the admin" description="Only you see these, never the site.">
          <label class="field">
            <span class="field__label">name</span>
            <input {...bind("name")} class="input" required />
          </label>
          <label class="field field--wide">
            <span class="field__label">note</span>
            <textarea
              {...bind("note")}
              class="input"
              rows="2"
              placeholder="What this project is for, e.g. which jobs it fits."
            />
          </label>
        </AdminFormSection>

        <AdminFormSection
          title="basics"
          description="The title links to the url when there is one."
        >
          <label class="field">
            <span class="field__label">title</span>
            <input {...bind("title")} class="input" required />
          </label>
          <label class="field">
            <span class="field__label">url</span>
            <input {...bind("url")} class="input" type="url" placeholder="https://…" />
            <span class="field__hint">Optional.</span>
          </label>
        </AdminFormSection>

        <AdminFormSection title="description" description="A few sentences on what it is." single>
          <label class="field">
            <span class="field__label">text</span>
            <textarea {...bind("description")} class="input" rows="5" />
          </label>
        </AdminFormSection>

        <AdminFormSection title="tech" description="Shown as chips under the project." single>
          <label class="field">
            <span class="field__label">technologies</span>
            <input {...bind("tech")} class="input" placeholder="Vue, Nuxt, TypeScript" />
            <span class="field__hint">Comma-separated, in display order.</span>
          </label>
        </AdminFormSection>

        <AdminFormSection
          title="shown by"
          description="Pick projects in a CV's projects table."
          single
        >
          <Show
            when={usedBy().length > 0}
            fallback={<p class={styles.project__none}>No CV shows this project.</p>}
          >
            <ul class="form-rows">
              <For each={usedBy()}>
                {(cv) => (
                  <li class={styles.project__cv}>
                    <a href={paths.admin.cvs(cv.id)} class="text-link">
                      {cv.label}
                    </a>
                    <Show when={cv.id === cvs().websiteId}>
                      <span class="role-tag">/curriculum</span>
                    </Show>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </AdminFormSection>
      </div>

      <Show when={dirty()}>
        <AdminSaveBar busy={request.busy()} error={request.error()} onDiscard={reset} />
      </Show>
    </form>
  );
}

export const Route = createFileRoute("/admin/_shell/content/projects/$id")({
  loader: () => {
    preloadQuery(adminProjectsQuery());
    preloadQuery(adminCvsQuery());
  },
  component: ProjectEditor,
});
