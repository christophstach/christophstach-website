import { createQuery } from "../../lib/query";
import { Bullets, EMPTY_ENTRY_FORM, Links, bind, toForm } from "./AdminEntryParts";
import { Show, createMemo, createSignal, snapshot } from "solid-js";
import { deleteAdminEntry, saveAdminEntry } from "../../lib/admin/content";
import { adminContentQuery, adminCvsQuery } from "../../lib/admin/queries";
import { AdminFormSection } from "./AdminFormSection";
import { AdminMenu } from "./AdminMenu";
import { AdminMeta } from "./AdminMeta";
import { AdminSaveBar } from "./AdminSaveBar";
import type { EntryRecord } from "../../data/cv";
import { IconTrash } from "../icons";
import type { Section } from "./AdminEntryParts";
import { cvChecks } from "../../lib/admin/page-checks";
import { paths } from "../../lib/paths";
import styles from "./AdminEntryEditor.module.css";
import { useAdminRequest } from "../../lib/admin/request";
import { useDraft } from "../../lib/admin/draft";
import { useAppNavigate } from "../../lib/navigation";

/** An error the error page shows with its status, e.g. an unknown id. */
function notFound(message: string): Error {
  return Object.assign(new Error(message), { status: 404 });
}

/** Edits one timeline entry: its fields, bullets and links. */
export function AdminEntryEditor(props: { section: Section; id: string }) {
  const navigate = useAppNavigate();
  const content = createQuery(adminContentQuery);
  const cvs = createQuery(adminCvsQuery);
  const [removing, setRemoving] = createSignal(false);
  // While deleting, the refetched content no longer has the entry: keep
  // showing the last one until the page has navigated away.
  const stored = createMemo((previous?: EntryRecord) => {
    const entry = content().entries.find(
      (candidate) => candidate.id === props.id && candidate.section === props.section,
    );

    if (entry !== undefined) {
      return entry;
    }

    if (removing() && previous !== undefined) {
      return previous;
    }

    throw notFound(`No ${props.section} entry "${props.id}".`);
  });
  const { form, setForm, saved, dirty, reset, leave } = useDraft(
    () => toForm(stored()),
    EMPTY_ENTRY_FORM,
  );
  const request = useAdminRequest();
  const sectionName = () => (props.section === "experience" ? "Experience" : "Education");

  /** Names of the CVs that print a bullet (or, without one, the entry). */
  const usedBy = (bulletId?: string) =>
    cvs()
      .cvs.filter((cv) =>
        cv[props.section].some(
          (pick) =>
            pick.id === props.id && (bulletId === undefined || pick.bullets.includes(bulletId)),
        ),
      )
      .map((cv) => cv.label);

  async function save(event: SubmitEvent) {
    event.preventDefault();

    const draft = snapshot(form);
    const entry = { ...draft, id: props.id, section: props.section, tech: draft.tech.split(",") };

    if (await request.run(() => saveAdminEntry(entry, { create: false }))) {
      cvChecks.request();
    }
  }

  async function remove() {
    const users = usedBy();
    const note = users.length > 0 ? ` ${users.join(", ")} print it and will drop it.` : "";
    const label = saved().name === "" ? saved().title : saved().name;

    if (!confirm(`Delete "${label}"?${note}`)) {
      return;
    }

    setRemoving(true);

    if (await request.run(() => deleteAdminEntry(props.id))) {
      cvChecks.request();
      leave();
      navigate(paths.admin.content[props.section]());
    } else {
      setRemoving(false);
    }
  }

  const heading = () => [form.name, form.title, props.id].find((text) => text !== "") ?? props.id;

  return (
    <form class="admin-page" onSubmit={(event) => void save(event)}>
      <AdminMeta title={`${heading()} · CV · Admin`} />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">
            <a href={paths.admin.content()}>Content</a> /{" "}
            <a href={paths.admin.content[props.section]()}>{sectionName()}</a> / {props.id}
          </p>
          <h1 class="admin-head__title">{heading()}</h1>
          <p class="admin-head__sub">
            {form.title} at {form.organization}{" "}
            <span class={styles.entry__used}>
              {usedBy().length > 0 ? `in ${usedBy().join(", ")}` : "in no CV"}
            </span>
          </p>
        </div>

        <AdminMenu
          label="Entry actions"
          actions={[{ label: "Delete", icon: IconTrash, run: () => void remove(), danger: true }]}
        />
      </header>

      <Show when={request.error() !== "" && !dirty()}>
        <p class="admin-error" role="alert">
          {request.error()}
        </p>
      </Show>

      <div class="panels">
        <AdminFormSection
          title="In the admin"
          description="Only you see these, never the CV or the site."
        >
          <label class="field">
            <span class="field__label">Name</span>
            <input {...bind(form, setForm, "name")} class="input" required />
          </label>
          <label class="field field--wide">
            <span class="field__label">Note</span>
            <textarea
              {...bind(form, setForm, "note")}
              class="input"
              rows="2"
              placeholder="What this entry is for, e.g. which jobs it fits."
            />
          </label>
        </AdminFormSection>

        <AdminFormSection title="Basics" description="What you did, and where.">
          <label class="field field--wide">
            <span class="field__label">Title</span>
            <input {...bind(form, setForm, "title")} class="input" required />
          </label>
          <label class="field">
            <span class="field__label">Organization</span>
            <input {...bind(form, setForm, "organization")} class="input" required />
          </label>
          <label class="field">
            <span class="field__label">Location</span>
            <input {...bind(form, setForm, "location")} class="input" placeholder="Berlin" />
          </label>
        </AdminFormSection>

        <AdminFormSection title="Period" description="An empty end means it is ongoing.">
          <label class="field">
            <span class="field__label">From</span>
            <input {...bind(form, setForm, "from")} class="input" type="month" required />
          </label>
          <label class="field">
            <span class="field__label">To</span>
            <input {...bind(form, setForm, "to")} class="input" type="month" />
          </label>
        </AdminFormSection>

        <AdminFormSection title="Technologies" description="Shown under the entry." single>
          <label class="field">
            <span class="field__label">Technologies</span>
            <textarea
              {...bind(form, setForm, "tech")}
              class="input"
              rows="1"
              placeholder="TypeScript, Vue, Nuxt"
            />
            <span class="field__hint">Comma-separated, in display order.</span>
          </label>
        </AdminFormSection>

        <Bullets form={form} setForm={setForm} usedBy={usedBy} />
        <Links form={form} setForm={setForm} />
      </div>

      <Show when={dirty()}>
        <AdminSaveBar busy={request.busy()} error={request.error()} onDiscard={reset} />
      </Show>
    </form>
  );
}
