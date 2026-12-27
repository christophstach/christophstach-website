import { createQuery, preloadQuery } from "../../../../lib/query";
import { DEFAULT_CV_LAYOUT, sameLayout } from "../../../../data/cv-print-layout";
import { IconCopy, IconFileDownload, IconTrash, IconWorld } from "../../../../components/icons";
import { Show, createMemo, createSignal, snapshot } from "solid-js";
import { deleteAdminCv, markAdminCv, saveAdminCv } from "../../../../lib/admin/cvs";
import {
  adminContentQuery,
  adminProjectsQuery,
  adminCvsQuery,
} from "../../../../lib/admin/queries";
import { useAppNavigate } from "../../../../lib/navigation";
import type { CvLayout } from "../../../../data/cv-print-layout";
import { AdminCvLayout } from "../../../../components/admin/AdminCvLayout";
import { AdminCvPdf } from "../../../../components/admin/AdminCvPdf";
import { AdminMenu } from "../../../../components/admin/AdminMenu";
import { AdminMeta } from "../../../../components/admin/AdminMeta";
import { AdminSaveBar } from "../../../../components/admin/AdminSaveBar";
import type { AdminCv } from "../../../../lib/admin/queries";
import { AdminCvPicks } from "../../../../components/admin/AdminCvPicks";
import type { MenuAction } from "../../../../components/admin/AdminMenu";
import { createFileRoute } from "@tanstack/solid-router";
import type { SetForm } from "../../../../components/admin/AdminCvPicks";
import type { CvInput } from "../../../../lib/admin/cvs";
import { paths } from "../../../../lib/paths";
import styles from "../../../../components/admin/page-cv.module.css";
import { useAdminRequest } from "../../../../lib/admin/request";
import { useDraft } from "../../../../lib/admin/draft";
import { cvContent } from "../../../../lib/admin-cv";

/** The editable part of a CV: its content without the id. */
function toForm(cv: AdminCv): CvInput {
  const { id: _id, ...content } = cvContent(cv);

  return content;
}

const EMPTY_FORM: CvInput = {
  label: "",
  note: "",
  role: "",
  summary: "",
  coreTechnologies: [],
  experience: [],
  education: [],
  projects: [],
  skills: [],
  layout: { ...DEFAULT_CV_LAYOUT },
};

interface CvRailProps {
  id: string;
  primary: boolean;
  revision: number;
  trial: CvLayout | undefined;
  form: CvInput;
  setForm: SetForm;
  saved: CvInput;
  onCheck: () => void;
}

/** The editor's side column: the page check, the layout steps, the admin name and note. */
function CvRail(props: CvRailProps) {
  const bind = (key: "label" | "note") => ({
    value: props.form[key],
    onInput: (event: InputEvent & { currentTarget: HTMLInputElement | HTMLTextAreaElement }) => {
      const { value } = event.currentTarget;

      props.setForm((draft) => {
        draft[key] = value;
      });
    },
  });

  return (
    <aside class={styles.editor__rail}>
      <AdminCvPdf
        cv={props.id}
        primary={props.primary}
        revision={props.revision}
        trial={props.trial}
      />
      <AdminCvLayout
        layout={props.form.layout}
        saved={props.saved.layout}
        checked={props.trial ?? props.saved.layout}
        onChange={(layout) => {
          // Leaf writes, so only readers of the changed step re-run.
          props.setForm((draft) => {
            Object.assign(draft.layout, layout);
          });
        }}
        onCheck={props.onCheck}
      />
      <label class="field">
        <span class="field__label">name in the admin</span>
        <input {...bind("label")} class="input" required />
      </label>
      <label class="field">
        <span class="field__label">note</span>
        <textarea
          {...bind("note")}
          class="input"
          rows="2"
          placeholder="What this CV is for, e.g. which jobs."
        />
        <span class="field__hint">Only the admin shows the name and the note.</span>
      </label>
    </aside>
  );
}

function CvEditor() {
  const params = Route.useParams();
  const navigate = useAppNavigate();
  const data = createQuery(adminCvsQuery);
  const [removing, setRemoving] = createSignal(false);
  // While deleting, the refetched list no longer has the CV: keep
  // showing the last one until the page has navigated away.
  const stored = createMemo((previous?: AdminCv) => {
    const cv = data().cvs.find((candidate) => candidate.id === params().id);

    if (cv !== undefined) {
      return cv;
    }

    if (removing() && previous !== undefined) {
      return previous;
    }

    throw Object.assign(new Error(`No CV "${params().id}".`), { status: 404 });
  });
  const { form, setForm, saved, dirty, reset, leave } = useDraft(
    () => toForm(stored()),
    EMPTY_FORM,
  );
  const request = useAdminRequest();
  const isPrimary = () => data().primaryId === params().id;
  const isWebsite = () => data().websiteId === params().id;
  // Bumped after every save, so the page check runs again.
  const [revision, setRevision] = createSignal(0);
  // Steps the page check prints before they are saved; undefined checks the stored ones.
  const [trial, setTrial] = createSignal<CvLayout | undefined>();

  const purpose = () => {
    if (isPrimary()) {
      return "The CV visitors download.";
    }

    return isWebsite() ? "Feeds the curriculum page." : "Private, only in the admin.";
  };

  async function save(event: SubmitEvent) {
    event.preventDefault();

    if (await request.run(() => saveAdminCv(params().id, snapshot(form), { create: false }))) {
      setTrial(undefined);
      setRevision((value) => value + 1);
    }
  }

  async function remove() {
    if (!confirm(`Delete the cv "${saved().label}"?`)) {
      return;
    }

    setRemoving(true);

    if (await request.run(() => deleteAdminCv(params().id))) {
      leave();
      navigate(paths.admin.cvs());
    } else {
      setRemoving(false);
    }
  }

  const actions = (): MenuAction[] => [
    ...(isPrimary()
      ? []
      : [
          {
            label: "Make primary (PDF)",
            icon: IconFileDownload,
            run: () => void request.run(() => markAdminCv(params().id, "primary")),
          },
        ]),
    ...(isWebsite()
      ? []
      : [
          {
            label: "Use on website",
            icon: IconWorld,
            run: () => void request.run(() => markAdminCv(params().id, "website")),
          },
        ]),
    {
      label: "Duplicate",
      icon: IconCopy,
      run: () => {
        navigate(paths.admin.cvs({ new: "1", from: params().id }));
      },
    },
    ...(isPrimary() || isWebsite()
      ? []
      : [{ label: "Delete", icon: IconTrash, run: () => void remove(), danger: true }]),
  ];

  return (
    <div class="admin-page editor">
      <AdminMeta title={`${saved().label === "" ? params().id : saved().label} · CV · Admin`} />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">
            <a href={paths.admin.cvs()}>~/admin/cvs</a> / {params().id}
          </p>
          <h1 class="admin-head__title">{form.label === "" ? params().id : form.label}</h1>
          <p class={["admin-head__sub", styles.editor__role]}>
            <Show when={isPrimary()}>
              <span class="role-tag">PDF</span>
            </Show>
            <Show when={isWebsite()}>
              <span class="role-tag">/curriculum</span>
            </Show>
            <span>{purpose()}</span>
          </p>
          <Show when={form.note !== ""}>
            <p class={["admin-note", styles.editor__note]}>{form.note}</p>
          </Show>
        </div>

        <AdminMenu actions={actions()} label="Cv actions" />
      </header>

      <Show when={request.error() !== "" && !dirty()}>
        <p class="admin-error" role="alert">
          {request.error()}
        </p>
      </Show>

      <form class={styles.editor__body} onSubmit={(event) => void save(event)}>
        <AdminCvPicks form={form} setForm={setForm} />

        <CvRail
          id={params().id}
          primary={isPrimary()}
          revision={revision()}
          trial={trial()}
          form={form}
          setForm={setForm}
          saved={saved()}
          onCheck={() => {
            setTrial(sameLayout(form.layout, saved().layout) ? undefined : { ...form.layout });
          }}
        />

        <Show when={dirty()}>
          <AdminSaveBar
            busy={request.busy()}
            error={request.error()}
            onDiscard={() => {
              reset();
              setTrial(undefined);
            }}
          />
        </Show>
      </form>
    </div>
  );
}

export const Route = createFileRoute("/admin/_shell/cvs/$id")({
  loader: () => {
    preloadQuery(adminCvsQuery());
    preloadQuery(adminContentQuery());
    preloadQuery(adminProjectsQuery());
  },
  component: CvEditor,
});
