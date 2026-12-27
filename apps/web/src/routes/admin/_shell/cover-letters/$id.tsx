import { createQuery, preloadQuery } from "../../../../lib/query";
import { IconCopy, IconTrash } from "../../../../components/icons";
import { Show, createMemo, createSignal, snapshot } from "solid-js";
import { deleteAdminLetter, saveAdminLetter } from "../../../../lib/admin/letters";
import {
  adminApplicationsQuery,
  adminCoverLettersQuery,
  adminCvsQuery,
  adminProfileQuery,
} from "../../../../lib/admin/queries";
import { useAppNavigate } from "../../../../lib/navigation";
import { COVER_LETTER_MARGIN_MM } from "../../../../data/cover-letter-wording";
import type { CoverLetter } from "../../../../data/cover-letters";
import { CoverLetterDocument } from "../../../../components/CoverLetterDocument";
import { AdminCoverLetterPages } from "../../../../components/admin/AdminCoverLetterPages";
import { AdminLetterFields } from "../../../../components/admin/AdminLetterFields";
import { AdminMenu } from "../../../../components/admin/AdminMenu";
import { AdminMeta } from "../../../../components/admin/AdminMeta";
import { AdminSaveBar } from "../../../../components/admin/AdminSaveBar";
import { createFileRoute } from "@tanstack/solid-router";
import { paths } from "../../../../lib/paths";
import { printedLetter } from "../../../../lib/cover-letter";
import styles from "../../../../components/admin/page-cover-letters-id.module.css";
import { useAdminRequest } from "../../../../lib/admin/request";
import { useDraft } from "../../../../lib/admin/draft";

/** The form's state: the letter without its page check. */
function toForm(letter: CoverLetter): CoverLetter {
  return {
    id: letter.id,
    label: letter.label,
    note: letter.note,
    applicationId: letter.applicationId,
    recipient: letter.recipient,
    language: letter.language,
    letterDate: letter.letterDate,
    subject: letter.subject,
    salutation: letter.salutation,
    body: letter.body,
    closing: letter.closing,
  };
}

const EMPTY_FORM: CoverLetter = toForm({
  id: "",
  label: "",
  note: "",
  applicationId: "",
  recipient: "",
  language: "en",
  letterDate: "",
  subject: "",
  salutation: "",
  body: "",
  closing: "",
});

function CoverLetterEditor() {
  const params = Route.useParams();
  const navigate = useAppNavigate();
  const letters = createQuery(adminCoverLettersQuery);
  const cvs = createQuery(adminCvsQuery);
  const applications = createQuery(adminApplicationsQuery);
  const profile = createQuery(adminProfileQuery);
  const [removing, setRemoving] = createSignal(false);
  // While deleting, the refetched list no longer has the letter: keep
  // showing the last one until the page has navigated away.
  const stored = createMemo((previous?: CoverLetter) => {
    const letter = letters().find((candidate) => candidate.id === params().id);

    if (letter !== undefined) {
      return letter;
    }

    if (removing() && previous !== undefined) {
      return previous;
    }

    throw Object.assign(new Error(`No cover letter "${params().id}".`), { status: 404 });
  });
  const { form, setForm, saved, dirty, reset, leave } = useDraft(
    () => toForm(stored()),
    EMPTY_FORM,
  );
  const request = useAdminRequest();
  // Bumped after every save, so the page check runs again.
  const [revision, setRevision] = createSignal(0);
  // The role of the CV of the application the draft belongs to.
  const linkedRole = () => {
    const application = applications().find((candidate) => candidate.id === form.applicationId);

    return cvs().cvs.find((cv) => cv.id === application?.cvId)?.role;
  };
  // The sheet in the rail shows the draft, before it is saved.
  const preview = () => printedLetter(form, profile(), linkedRole());

  async function save(event: SubmitEvent) {
    event.preventDefault();

    if (await request.run(() => saveAdminLetter(snapshot(form), { create: false }))) {
      setRevision((value) => value + 1);
    }
  }

  async function remove() {
    if (!confirm(`Delete the cover letter "${saved().label}"?`)) {
      return;
    }

    setRemoving(true);

    if (await request.run(() => deleteAdminLetter(params().id))) {
      leave();
      navigate(paths.admin["cover-letters"]());
    } else {
      setRemoving(false);
    }
  }

  return (
    <div class="admin-page editor">
      <AdminMeta
        title={`${saved().label === "" ? params().id : saved().label} · Cover letters · Admin`}
      />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">
            <a href={paths.admin["cover-letters"]()}>~/admin/cover-letters</a> / {params().id}
          </p>
          <h1 class="admin-head__title">{form.label === "" ? params().id : form.label}</h1>
          <p class="admin-head__sub">Private, only in the admin.</p>
        </div>

        <AdminMenu
          label="Letter actions"
          actions={[
            {
              label: "Duplicate",
              icon: IconCopy,
              run: () => {
                navigate(paths.admin["cover-letters"]({ new: "1", from: params().id }));
              },
            },
            { label: "Delete", icon: IconTrash, run: () => void remove(), danger: true },
          ]}
        />
      </header>

      <Show when={request.error() !== "" && !dirty()}>
        <p class="admin-error" role="alert">
          {request.error()}
        </p>
      </Show>

      <form class={styles.editor__body} onSubmit={(event) => void save(event)}>
        <AdminLetterFields form={form} setForm={setForm} applications={applications()} />

        <aside class={styles.editor__rail}>
          <AdminCoverLetterPages id={params().id} revision={revision()} />

          <section class={styles.preview} aria-labelledby="letter-preview-title">
            <h2 id="letter-preview-title" class={styles.preview__title}>
              Preview
            </h2>
            <div class={styles.preview__frame}>
              <div class={styles.preview__sheet} style={{ padding: `${COVER_LETTER_MARGIN_MM}mm` }}>
                <CoverLetterDocument letter={preview()} />
              </div>
            </div>
          </section>
        </aside>

        <Show when={dirty()}>
          <AdminSaveBar busy={request.busy()} error={request.error()} onDiscard={reset} />
        </Show>
      </form>
    </div>
  );
}

export const Route = createFileRoute("/admin/_shell/cover-letters/$id")({
  loader: () => {
    preloadQuery(adminCoverLettersQuery());
    preloadQuery(adminApplicationsQuery());
    preloadQuery(adminCvsQuery());
    preloadQuery(adminProfileQuery());
  },
  component: CoverLetterEditor,
});
