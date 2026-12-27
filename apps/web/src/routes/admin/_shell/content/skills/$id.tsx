import { createQuery, preloadQuery } from "../../../../../lib/query";
import { For, Show, createMemo, createSignal, snapshot } from "solid-js";
import { adminContentQuery, adminCvsQuery } from "../../../../../lib/admin/queries";
import { useAppNavigate } from "../../../../../lib/navigation";
import { AdminFormSection } from "../../../../../components/admin/AdminFormSection";
import { AdminMenu } from "../../../../../components/admin/AdminMenu";
import { AdminMeta } from "../../../../../components/admin/AdminMeta";
import { AdminSaveBar } from "../../../../../components/admin/AdminSaveBar";
import { IconTrash } from "../../../../../components/icons";
import { createFileRoute } from "@tanstack/solid-router";
import type { SkillGroupRecord } from "../../../../../data/cv";
import { cvChecks } from "../../../../../lib/admin/page-checks";
import { paths } from "../../../../../lib/paths";
import { saveAdminSkillGroups } from "../../../../../lib/admin/content";
import styles from "../../../../../components/admin/page-cv-skills-id.module.css";
import { useAdminRequest } from "../../../../../lib/admin/request";
import { useDraft } from "../../../../../lib/admin/draft";

/** The form's state: the skills as one comma-separated line. */
function toForm(group: SkillGroupRecord) {
  return { name: group.name, note: group.note, title: group.title, items: group.items.join(", ") };
}

type GroupForm = ReturnType<typeof toForm>;

const EMPTY_FORM: GroupForm = { name: "", note: "", title: "", items: "" };

/**
 * One skill group's fields. The groups are saved as one list (that is how
 * their order is kept), so a save or delete here writes the whole list with
 * this group changed or left out.
 */
function SkillGroupEditor() {
  const params = Route.useParams();
  const navigate = useAppNavigate();
  const content = createQuery(adminContentQuery);
  const cvs = createQuery(adminCvsQuery);
  const [removing, setRemoving] = createSignal(false);
  // While deleting, the refetched list no longer has the group: keep showing
  // the last one until the page has navigated away.
  const stored = createMemo((previous?: SkillGroupRecord) => {
    const group = content().skills.find((candidate) => candidate.label === params().id);

    if (group !== undefined) {
      return group;
    }

    if (removing() && previous !== undefined) {
      return previous;
    }

    throw Object.assign(new Error(`No skill group "${params().id}".`), { status: 404 });
  });
  const { form, setForm, saved, dirty, reset, leave } = useDraft(
    () => toForm(stored()),
    EMPTY_FORM,
  );
  const request = useAdminRequest();
  const usedBy = () => cvs().cvs.filter((cv) => cv.skills.includes(params().id));
  const heading = () => [form.name, form.title].find((text) => text !== "") ?? params().id;

  const bind = (key: keyof GroupForm) => ({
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
    const changed = { ...draft, label: params().id, items: draft.items.split(",") };
    const groups = content().skills.map((group) => (group.label === params().id ? changed : group));

    if (await request.run(() => saveAdminSkillGroups(groups))) {
      cvChecks.request();
    }
  }

  async function remove() {
    const users = usedBy().map((cv) => cv.label);
    const question =
      users.length > 0
        ? `${users.join(", ")} print "${saved().name}". Delete it anyway?`
        : `Delete the skill group "${saved().name}"?`;

    if (!confirm(question)) {
      return;
    }

    setRemoving(true);

    const groups = content().skills.filter((group) => group.label !== params().id);

    if (await request.run(() => saveAdminSkillGroups(groups))) {
      cvChecks.request();
      leave();
      navigate(paths.admin.content.skills());
    } else {
      setRemoving(false);
    }
  }

  return (
    <form class="admin-page" onSubmit={(event) => void save(event)}>
      <AdminMeta title={`${heading()} · Skills · Admin`} />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">
            <a href={paths.admin.content()}>~/admin/content</a> /{" "}
            <a href={paths.admin.content.skills()}>skills</a> / {params().id}
          </p>
          <h1 class="admin-head__title">{heading()}</h1>
          <p class="admin-head__sub">
            The home page shows every group; the CVs that pick it print it in the PDF.
          </p>
        </div>

        <AdminMenu
          label="Skill group actions"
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
          <div class="field">
            <span class="field__label">id</span>
            <span class={styles.group__id}>{params().id}</span>
            <span class="field__hint">The home page shows it. It can't change.</span>
          </div>
          <label class="field field--wide">
            <span class="field__label">note</span>
            <textarea
              {...bind("note")}
              class="input"
              rows="1"
              placeholder="What this group is for."
            />
          </label>
        </AdminFormSection>

        <AdminFormSection
          title="on the cv"
          description="What the CV and the home page show."
          single
        >
          <label class="field">
            <span class="field__label">title</span>
            <input {...bind("title")} class="input" required />
            <span class="field__hint">The heading the CV prints.</span>
          </label>
          <label class="field">
            <span class="field__label">skills</span>
            <textarea {...bind("items")} class="input" rows="3" />
            <span class="field__hint">Comma-separated, in display order.</span>
          </label>
        </AdminFormSection>

        <AdminFormSection
          title="printed by"
          description="Pick skill groups in a CV's skills table."
          single
        >
          <Show
            when={usedBy().length > 0}
            fallback={<p class={styles.group__none}>No CV prints this group.</p>}
          >
            <ul class="form-rows">
              <For each={usedBy()}>
                {(cv) => (
                  <li>
                    <a href={paths.admin.cvs(cv.id)} class="text-link">
                      {cv.label}
                    </a>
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

export const Route = createFileRoute("/admin/_shell/content/skills/$id")({
  loader: () => {
    preloadQuery(adminContentQuery());
    preloadQuery(adminCvsQuery());
  },
  component: SkillGroupEditor,
});
