import { createQuery, preloadQuery } from "../../../../lib/query";
import {
  COVER_LETTER_LANGUAGES,
  COVER_LETTER_WORDING,
} from "../../../../data/cover-letter-wording";
import type {
  CoverLetter,
  CoverLetterLanguage,
  CoverLetterRecord,
} from "../../../../data/cover-letters";
import { For, Show, createStore } from "solid-js";
import { rewordLetter, slugify } from "../../../../lib/cover-letter";
import { useAppNavigate, useUrlSearchParams } from "../../../../lib/navigation";
import { AdminMeta } from "../../../../components/admin/AdminMeta";
import { AdminTable } from "../../../../components/admin/AdminTable";
import type { AdminTableColumn, AdminTableFilter } from "../../../../components/admin/AdminTable";
import { IconPlus } from "../../../../components/icons";
import { createFileRoute } from "@tanstack/solid-router";
import { formatDay } from "../../../../lib/format";
import { applicationName, today } from "../../../../lib/application";
import { adminApplicationsQuery, adminCoverLettersQuery } from "../../../../lib/admin/queries";
import type { ApplicationRecord } from "../../../../data/applications";
import { letterChecks } from "../../../../lib/admin/page-checks";
import { letterStatus } from "../../../../lib/cv-layout";
import { paths } from "../../../../lib/paths";
import { saveAdminLetter } from "../../../../lib/admin/letters";
import styles from "../../../../components/admin/page-cover-letters-index.module.css";
import { useAdminRequest } from "../../../../lib/admin/request";

/** A letter's page status: a running check first, then the stored result. */
function status(letter: { id: string; pageFills: number[] }) {
  return letterChecks.running().includes(letter.id)
    ? { tone: "none" as const, text: "checking pages…" }
    : letterStatus(letter.pageFills);
}

const LETTER_COLUMNS: AdminTableColumn<CoverLetterRecord>[] = [
  {
    id: "application",
    header: "application",
    primary: true,
    cell: (letter) => (
      <span class={styles.letter}>
        <span class={styles.letter__label}>{letter.label}</span>
        <Show when={letter.note !== ""}>
          <span class="admin-note">{letter.note}</span>
        </Show>
      </span>
    ),
    sort: (letter) => letter.label,
    search: (letter) =>
      `${letter.label} ${letter.application.company} ${letter.application.jobTitle} ${letter.note}`,
  },
  {
    id: "pages",
    header: "pages",
    cell: (letter) => (
      <span class={`admin-status admin-status--${status(letter).tone}`}>{status(letter).text}</span>
    ),
  },
  {
    id: "date",
    header: "date",
    cell: (letter) => (letter.letterDate === "" ? "–" : formatDay(letter.letterDate, "en")),
    sort: (letter) => letter.letterDate,
    firstDirection: "desc",
  },
  {
    id: "language",
    header: "language",
    cell: (letter) => COVER_LETTER_WORDING[letter.language].name,
    sort: (letter) => COVER_LETTER_WORDING[letter.language].name,
  },
];

const LETTER_FILTERS: AdminTableFilter<CoverLetterRecord>[] = [
  {
    id: "language",
    label: "language",
    options: COVER_LETTER_LANGUAGES.map((language) => ({
      value: language,
      label: COVER_LETTER_WORDING[language].name,
    })),
    value: (letter) => letter.language,
  },
  {
    id: "pages",
    label: "pages",
    options: [
      { value: "ok", label: "fits" },
      { value: "warn", label: "too long" },
      { value: "none", label: "not checked" },
    ],
    value: (letter) => status(letter).tone,
  },
];

interface CreateForm {
  id: string;
  applicationId: string;
  language: CoverLetterLanguage;
}

/** A new letter with the default wording in English, before it is reworded for the form. */
function blank(): CoverLetter {
  const { salutation, closing, subject } = COVER_LETTER_WORDING.en;

  return {
    id: "",
    label: "",
    note: "",
    applicationId: "",
    recipient: "",
    language: "en",
    letterDate: "",
    subject: subject(""),
    salutation,
    body: "",
    closing,
  };
}

interface CreateLetterProps {
  /** The letter to duplicate, from "?from=<id>". */
  source: CoverLetter | undefined;
  /** The application to write for, from "?application=<id>". */
  applicationId: string | undefined;
  applications: ApplicationRecord[];
  letters: CoverLetterRecord[];
}

/**
 * The form for a new letter, opened by "?new": for an application
 * ("&application=<id>") or as a copy of a letter ("&from=<id>").
 */
function CreateLetter(props: CreateLetterProps) {
  const navigate = useAppNavigate();
  const request = useAdminRequest();
  // An application has at most one letter: only those without one can take it.
  const open = () => props.applications.filter((candidate) => candidate.letter === null);
  // Follows the letter to duplicate and the application asked for.
  const [form, setForm] = createStore<CreateForm>(
    () => ({
      id: "",
      applicationId:
        open().find((candidate) => candidate.id === props.applicationId)?.id ?? open()[0]?.id ?? "",
      language: props.source?.language ?? "en",
    }),
    { id: "", applicationId: "", language: "en" },
  );
  const application = () =>
    props.applications.find((candidate) => candidate.id === form.applicationId);
  const jobTitle = (applicationId: string) =>
    props.applications.find((candidate) => candidate.id === applicationId)?.jobTitle ?? "";
  // The application's id, or with the language when another letter has it.
  const generatedId = () => {
    const taken = new Set(props.letters.map((letter) => letter.id));
    const base = form.applicationId;

    return base === "" || !taken.has(base) ? base : slugify(`${base} ${form.language}`);
  };

  async function create(event: SubmitEvent) {
    event.preventDefault();

    const id = form.id.trim() === "" ? generatedId() : form.id.trim();
    const start = props.source ?? blank();
    const letter: CoverLetter = {
      ...rewordLetter(start, {
        language: form.language,
        jobTitle: jobTitle(form.applicationId),
        previousJobTitle: props.source === undefined ? "" : jobTitle(props.source.applicationId),
      }),
      id,
      label: applicationName(application() ?? { company: id, jobTitle: "" }),
      applicationId: form.applicationId,
      // A copy for another application keeps only the text.
      recipient:
        props.source !== undefined && form.applicationId !== props.source.applicationId
          ? ""
          : start.recipient,
      letterDate: today(),
    };

    if (await request.run(() => saveAdminLetter(letter, { create: true }))) {
      navigate(paths.admin["cover-letters"](id));
    }
  }

  return (
    <form class={styles.create} onSubmit={(event) => void create(event)}>
      <h2 class={styles.create__title}>
        {props.source === undefined ? "New letter" : `Duplicate ${props.source.label}`}
      </h2>

      <Show
        when={open().length > 0}
        fallback={
          <p>
            {props.applications.length === 0
              ? "A letter belongs to an application."
              : "Every application has its letter already."}{" "}
            <a href={paths.admin.applications({ new: "1" })} class="text-link">
              Create an application first
            </a>
            .
          </p>
        }
      >
        <div class={styles.create__fields}>
          <label class="field">
            <span class="field__label">application</span>
            {/* `selected` on the options: see the CV select in /admin/cvs. */}
            <select
              class="input"
              onChange={(event) => {
                const { value } = event.currentTarget;

                setForm((draft) => {
                  draft.applicationId = value;
                });
              }}
            >
              <For each={open()}>
                {(candidate) => (
                  <option value={candidate.id} selected={candidate.id === form.applicationId}>
                    {applicationName(candidate)}
                  </option>
                )}
              </For>
            </select>
            <span class="field__hint">
              One without a letter. Its job and CV: the subject names the job.
            </span>
          </label>

          <label class="field">
            <span class="field__label">language</span>
            <select
              class="input"
              onChange={(event) => {
                const language = COVER_LETTER_LANGUAGES.find(
                  (option) => option === event.currentTarget.value,
                );

                if (language !== undefined) {
                  setForm((draft) => {
                    draft.language = language;
                  });
                }
              }}
            >
              <For each={COVER_LETTER_LANGUAGES}>
                {(language) => (
                  <option value={language} selected={language === form.language}>
                    {COVER_LETTER_WORDING[language].name}
                  </option>
                )}
              </For>
            </select>
            <span class="field__hint">Sets the date format and the default wording.</span>
          </label>

          <label class="field">
            <span class="field__label">id</span>
            <input
              value={form.id}
              onInput={(event) => {
                const { value } = event.currentTarget;

                setForm((draft) => {
                  draft.id = value;
                });
              }}
              class="input"
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              placeholder={generatedId() === "" ? "acme-frontend" : generatedId()}
            />
            <span class="field__hint">The URL slug. Left empty, it is the one shown here.</span>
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
            {request.busy() ? "Creating…" : "Create letter"}
          </button>
          <a href={paths.admin["cover-letters"]()} class="button button--outline">
            Cancel
          </a>
        </div>
      </Show>
    </form>
  );
}

function CoverLetters() {
  const [search] = useUrlSearchParams();
  const letters = createQuery(adminCoverLettersQuery);
  const applications = createQuery(adminApplicationsQuery);
  const creating = () => search().new !== undefined;
  const source = () => letters().find((letter) => letter.id === search().from);
  const applicationParam = () => {
    const raw = search().application;
    return typeof raw === "string" ? raw : undefined;
  };

  return (
    <div class="admin-page">
      <AdminMeta title="Cover letters · Admin" />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">~/admin/cover-letters</p>
          <h1 class="admin-head__title">Cover letters</h1>
          <p class="admin-head__sub">Each belongs to an application. Private, only in the admin.</p>
        </div>

        <Show when={!creating()}>
          <a href={paths.admin["cover-letters"]({ new: "1" })} class="button button--primary">
            <IconPlus size={16} />
            New letter
          </a>
        </Show>
      </header>

      <Show when={creating()}>
        <CreateLetter
          source={source()}
          applicationId={applicationParam()}
          applications={applications()}
          letters={letters()}
        />
      </Show>

      <Show
        when={letters().length > 0}
        fallback={
          <Show when={!creating()}>
            <p class="panel panel__empty">No cover letters yet.</p>
          </Show>
        }
      >
        <AdminTable
          title="applications"
          noun={["letter", "letters"]}
          rows={letters()}
          rowKey={(letter) => letter.id}
          rowHref={(letter) => paths.admin["cover-letters"](letter.id)}
          initialSort={{ column: "date", direction: "desc" }}
          columns={LETTER_COLUMNS}
          filters={LETTER_FILTERS}
        />
      </Show>
    </div>
  );
}

export const Route = createFileRoute("/admin/_shell/cover-letters/")({
  loader: () => {
    preloadQuery(adminCoverLettersQuery());
    preloadQuery(adminApplicationsQuery());
  },
  component: CoverLetters,
});
