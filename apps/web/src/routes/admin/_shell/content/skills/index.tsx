import { createQuery, preloadQuery } from "../../../../../lib/query";
import { Show, createStore } from "solid-js";
import { adminContentQuery, adminCvsQuery } from "../../../../../lib/admin/queries";
import { useAppNavigate, useUrlSearchParams } from "../../../../../lib/navigation";
import { AdminMeta } from "../../../../../components/admin/AdminMeta";
import { AdminSaveBar } from "../../../../../components/admin/AdminSaveBar";
import { AdminTable } from "../../../../../components/admin/AdminTable";
import { IconPlus } from "../../../../../components/icons";
import { createFileRoute } from "@tanstack/solid-router";
import type { SkillGroupRecord } from "../../../../../data/cv";
import { cvChecks } from "../../../../../lib/admin/page-checks";
import { inOrder, setItems } from "../../../../../lib/admin/picks";
import { paths } from "../../../../../lib/paths";
import { saveAdminSkillGroups } from "../../../../../lib/admin/content";
import styles from "../../../../../components/admin/page-cv-skills.module.css";
import { useAdminRequest } from "../../../../../lib/admin/request";
import { useDraft } from "../../../../../lib/admin/draft";

const EMPTY_FORM = { label: "", name: "", title: "" };

/** The form for a new group, opened by "?new"; the group goes to the end of the list. */
function CreateGroup(props: { groups: SkillGroupRecord[] }) {
  const navigate = useAppNavigate();
  const request = useAdminRequest();
  const [form, setForm] = createStore({ ...EMPTY_FORM });

  const bind = (key: keyof typeof EMPTY_FORM) => ({
    value: form[key],
    onInput: (event: InputEvent & { currentTarget: HTMLInputElement }) => {
      const { value } = event.currentTarget;

      setForm((draft) => {
        draft[key] = value;
      });
    },
  });

  async function create(event: SubmitEvent) {
    event.preventDefault();

    const label = form.label.trim();
    const group = { label, name: form.name, note: "", title: form.title, items: [] };

    // The server refuses a list with a taken id.
    if (await request.run(() => saveAdminSkillGroups([...props.groups, group]))) {
      cvChecks.request();
      setForm(() => ({ ...EMPTY_FORM }));
      navigate(paths.admin.content.skills(label));
    }
  }

  return (
    <form class={styles.create} onSubmit={(event) => void create(event)}>
      <h2 class={styles.create__title}>New group</h2>

      <div class={styles.create__fields}>
        <label class="field">
          <span class="field__label">id</span>
          <input
            {...bind("label")}
            class="input"
            required
            pattern="[a-z0-9][a-z0-9_\-]*"
            placeholder="cloud"
          />
          <span class="field__hint">The home page shows it. Can't change later.</span>
        </label>
        <label class="field">
          <span class="field__label">name</span>
          <input {...bind("name")} class="input" required placeholder="Cloud" />
          <span class="field__hint">Only the admin shows it.</span>
        </label>
        <label class="field">
          <span class="field__label">title</span>
          <input {...bind("title")} class="input" required placeholder="Cloud & DevOps" />
          <span class="field__hint">The heading the CV prints.</span>
        </label>
      </div>

      <Show when={request.error()}>
        {(error) => (
          <p class={styles.create__error} role="alert">
            {error()}
          </p>
        )}
      </Show>

      <div class={styles.create__actions}>
        <button type="submit" class="button button--primary" disabled={request.busy()}>
          {request.busy() ? "Creating…" : "Create group"}
        </button>
        <a href={paths.admin.content.skills()} class="button button--outline">
          Cancel
        </a>
      </div>
    </form>
  );
}

function SkillsPage() {
  const [search] = useUrlSearchParams();
  const content = createQuery(adminContentQuery);
  const cvs = createQuery(adminCvsQuery);
  const creating = () => search().new !== undefined;
  // Only the order is edited here; each group's fields have their own page.
  const { form, setForm, dirty, reset } = useDraft<{ order: string[] }>(
    () => ({ order: content().skills.map((group) => group.label) }),
    { order: [] },
  );
  const request = useAdminRequest();
  const rows = () => inOrder(form.order, content().skills, (group) => group.label);

  /** Names of the CVs that print this skill group. */
  const usedBy = (label: string) =>
    cvs()
      .cvs.filter((cv) => cv.skills.includes(label))
      .map((cv) => cv.label);

  async function save(event: SubmitEvent) {
    event.preventDefault();

    if (await request.run(() => saveAdminSkillGroups(rows()))) {
      cvChecks.request();
    }
  }

  return (
    <div class="admin-page">
      <AdminMeta title="Skills · CV · Admin" />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">
            <a href={paths.admin.content()}>~/admin/content</a> / skills
          </p>
          <h1 class="admin-head__title">Skills</h1>
          <p class="admin-head__sub">
            The home page shows every group in this order; CVs pick which ones the PDF prints.
          </p>
        </div>

        <Show when={!creating()}>
          <a href={paths.admin.content.skills({ new: "1" })} class="button button--primary">
            <IconPlus size={16} />
            New group
          </a>
        </Show>
      </header>

      <Show when={creating()}>
        {/* The list as shown, so a new group keeps an unsaved reorder instead of resetting it. */}
        <CreateGroup groups={rows()} />
      </Show>

      <Show when={request.error() !== "" && !dirty()}>
        <p class="admin-error" role="alert">
          {request.error()}
        </p>
      </Show>

      <Show
        when={content().skills.length > 0}
        fallback={<p class="panel panel__empty">No skill groups yet.</p>}
      >
        <form onSubmit={(event) => void save(event)}>
          <AdminTable
            title="groups"
            noun={["group", "groups"]}
            rows={rows()}
            rowKey={(group) => group.label}
            rowHref={(group) => paths.admin.content.skills(group.label)}
            reorder={{
              label: (group) => group.name,
              onReorder: (labels) => {
                setForm((draft) => {
                  setItems(draft.order, labels);
                });
              },
            }}
            columns={[
              {
                id: "group",
                header: "group",
                primary: true,
                cell: (group) => (
                  <span class={styles.group}>
                    <span class={styles.group__name}>{group.name}</span>
                    <Show when={group.title !== group.name}>
                      <span class={styles.group__title}>{group.title}</span>
                    </Show>
                    <Show when={group.note !== ""}>
                      <span class="admin-note">{group.note}</span>
                    </Show>
                  </span>
                ),
                sort: (group) => group.name,
                search: (group) =>
                  [group.label, group.name, group.title, group.note].concat(group.items).join(" "),
              },
              {
                id: "skills",
                header: "skills",
                align: "end",
                cell: (group) => group.items.length,
                sort: (group) => group.items.length,
                firstDirection: "desc",
              },
              {
                id: "cvs",
                header: "printed by",
                cell: (group) =>
                  usedBy(group.label).length > 0 ? usedBy(group.label).join(", ") : "no CV",
                sort: (group) => usedBy(group.label).length,
                firstDirection: "desc",
              },
            ]}
            filters={[
              {
                id: "printed",
                label: "printed",
                options: [
                  { value: "yes", label: "by a CV" },
                  { value: "no", label: "by none" },
                ],
                value: (group) => (usedBy(group.label).length > 0 ? "yes" : "no"),
              },
            ]}
          />

          <Show when={dirty()}>
            <AdminSaveBar busy={request.busy()} error={request.error()} onDiscard={reset} />
          </Show>
        </form>
      </Show>
    </div>
  );
}

export const Route = createFileRoute("/admin/_shell/content/skills/")({
  loader: () => {
    preloadQuery(adminContentQuery());
    preloadQuery(adminCvsQuery());
  },
  component: SkillsPage,
});
