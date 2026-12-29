import { createQuery, preloadQuery } from "../../../../lib/query";
import { For, Show, createMemo, createSignal, snapshot } from "solid-js";
import {
  POSTING_SOURCE_LABELS,
  POSTING_STATUSES,
  POSTING_STATUS_LABELS,
} from "../../../../data/postings";
import type { JobPostingRecord, PostingEdit, PostingStatus } from "../../../../data/postings";
import { IconSend, IconSparkles, IconStar, IconTrash } from "../../../../components/icons";
import {
  applyToAdminPosting,
  deleteAdminPosting,
  saveAdminPosting,
  scoreAdminPosting,
  setAdminPostingsStatus,
} from "../../../../lib/admin/postings";
import {
  adminCollectorsQuery,
  adminCompaniesQuery,
  adminCvsQuery,
  adminPostingsQuery,
} from "../../../../lib/admin/queries";
import { companiesByKey, companyFacts } from "../../../../lib/company";
import { useAppNavigate } from "../../../../lib/navigation";
import { AdminFormSection } from "../../../../components/admin/AdminFormSection";
import { AdminMenu } from "../../../../components/admin/AdminMenu";
import { AdminMeta } from "../../../../components/admin/AdminMeta";
import { AdminSaveBar } from "../../../../components/admin/AdminSaveBar";
import { createFileRoute } from "@tanstack/solid-router";
import {
  companyKey,
  findDuplicates,
  fitTone,
  fromTermsForm,
  toTermsForm,
  workplaceLabel,
} from "../../../../lib/posting";
import { AdminJobTerms } from "../../../../components/admin/AdminJobTerms";
import type { JobTermsForm } from "../../../../lib/posting";
import { formatRelative } from "../../../../lib/format";
import { paths } from "../../../../lib/paths";
import styles from "../../../../components/admin/page-postings.module.css";
import { useAdminRequest } from "../../../../lib/admin/request";
import { useDraft } from "../../../../lib/admin/draft";

/** The posting as its form holds it; workplace and salary as in JobTermsForm. */
type PostingForm = Omit<PostingEdit, keyof JobTermsForm> & JobTermsForm & { id: string };

function toForm(posting: JobPostingRecord): PostingForm {
  return {
    id: posting.id,
    company: posting.company,
    title: posting.title,
    location: posting.location,
    description: posting.description,
    postedOn: posting.postedOn,
    ...toTermsForm(posting),
    status: posting.status,
  };
}

function toEdit({ id: _id, ...form }: PostingForm): PostingEdit {
  return { ...form, ...fromTermsForm(form) };
}

const EMPTY_FORM: PostingForm = {
  id: "",
  company: "",
  title: "",
  location: "",
  description: "",
  postedOn: "",
  workplace: "",
  salaryMin: "",
  salaryMax: "",
  salaryCurrency: "",
  status: "new",
};

type TextKey = "company" | "title" | "location" | "description" | "postedOn";

function PostingEditor() {
  const params = Route.useParams();
  const navigate = useAppNavigate();
  const postings = createQuery(adminPostingsQuery);
  const collectors = createQuery(adminCollectorsQuery);
  const companies = createQuery(adminCompaniesQuery);
  const [removing, setRemoving] = createSignal(false);
  // While deleting, the refetched list no longer has it: keep the last one.
  const stored = createMemo((previous?: JobPostingRecord) => {
    const posting = postings().find((candidate) => candidate.id === params().id);

    if (posting !== undefined) {
      return posting;
    }

    if (removing() && previous !== undefined) {
      return previous;
    }

    throw Object.assign(new Error(`No posting "${params().id}".`), { status: 404 });
  });
  const { form, setForm, saved, dirty, reset, leave } = useDraft(
    () => toForm(stored()),
    EMPTY_FORM,
  );
  const request = useAdminRequest();
  const duplicates = createMemo(() => findDuplicates(postings()).get(params().id) ?? []);
  const collector = () =>
    collectors().find((candidate) => candidate.id === stored().collectorId)?.label ??
    "Added by hand";
  // The company described in the admin, by the stored name.
  const company = createMemo(() => companiesByKey(companies()).get(companyKey(stored().company)));
  const cvs = createQuery(adminCvsQuery);
  // The CV its score suggests, while that CV exists.
  const suggestedCv = createMemo(() =>
    cvs().cvs.find((cv) => cv.id !== "" && cv.id === stored().score?.cvId),
  );
  const [scoring, setScoring] = createSignal(false);

  const bind = (key: TextKey) => ({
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
    await request.run(() => saveAdminPosting(params().id, toEdit(snapshot(form))));
  }

  /** The quick sort: unsaved changes would be overwritten, so they come first. */
  async function mark(status: PostingStatus) {
    if (dirty()) {
      alert("Save or discard your changes first.");

      return;
    }

    await request.run(() => setAdminPostingsStatus([params().id], status));
  }

  async function apply() {
    if (dirty()) {
      alert("Save or discard your changes first: the application copies the saved posting.");

      return;
    }

    let applicationId = "";

    if (
      await request.run(async () => {
        applicationId = await applyToAdminPosting(params().id);
      })
    ) {
      navigate(paths.admin.applications(applicationId));
    }
  }

  /** Scores the stored posting; a run that couldn't score says why. */
  async function score() {
    setScoring(true);
    await request.run(async () => {
      const run = await scoreAdminPosting(params().id);

      if (run.error !== "") {
        throw new Error(run.error);
      }
    });
    setScoring(false);
  }

  async function remove() {
    if (!confirm(`Delete the posting "${saved().title || params().id}"?`)) {
      return;
    }

    setRemoving(true);

    if (await request.run(() => deleteAdminPosting(params().id))) {
      leave();
      navigate(paths.admin.postings());
    } else {
      setRemoving(false);
    }
  }

  return (
    <form class="admin-page" onSubmit={(event) => void save(event)}>
      <AdminMeta title={`${saved().title || params().id} · Postings · Admin`} />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">
            <a href={paths.admin.postings()}>Postings</a> / {params().id}
          </p>
          <h1 class="admin-head__title">{form.title || params().id}</h1>
          <p class="admin-head__sub">
            {[form.company, form.location].filter((part) => part !== "").join(", ") || "–"}
          </p>
        </div>

        <AdminMenu
          label="Posting actions"
          actions={[{ label: "Delete", icon: IconTrash, run: () => void remove(), danger: true }]}
        />
      </header>

      <div class={styles.actions}>
        <Show
          when={stored().applicationId}
          fallback={
            <button
              type="button"
              class="button button--primary"
              disabled={request.busy()}
              onClick={() => void apply()}
            >
              <IconSend size={16} />
              Create application
            </button>
          }
        >
          {(applicationId) => (
            <a href={paths.admin.applications(applicationId())} class="button button--primary">
              Open the application
            </a>
          )}
        </Show>
        <Show when={saved().status === "new" || saved().status === "dismissed"}>
          <button
            type="button"
            class="button button--outline"
            disabled={request.busy()}
            onClick={() => void mark("favourite")}
          >
            <IconStar size={16} />
            Favourite
          </button>
        </Show>
        <Show when={saved().status === "favourite"}>
          <button
            type="button"
            class="button button--outline"
            disabled={request.busy()}
            onClick={() => void mark("new")}
          >
            Unfavourite
          </button>
        </Show>
        <Show when={saved().status === "new" || saved().status === "favourite"}>
          <button
            type="button"
            class="button button--outline"
            disabled={request.busy()}
            onClick={() => void mark("dismissed")}
          >
            Dismiss
          </button>
        </Show>
        <a href={stored().url} class="button button--outline" target="_blank" rel="noopener">
          Open the ad
        </a>
      </div>

      <Show when={request.error() !== "" && !dirty()}>
        <p class="admin-error" role="alert">
          {request.error()}
        </p>
      </Show>

      <div class="panels">
        <section class="panel" aria-labelledby="panel-fit">
          <header class="panel__head">
            <h2 id="panel-fit" class="panel__title">
              Fit
            </h2>
            <button
              type="button"
              class="button button--outline panel__end"
              disabled={request.busy()}
              onClick={() => void score()}
            >
              <IconSparkles size={16} />
              {scoring() ? "Scoring…" : stored().score === null ? "Score" : "Score again"}
            </button>
          </header>
          <div class={["panel__body", styles["fit-panel"]]}>
            <Show
              when={stored().score}
              fallback={
                <p class={styles.hint}>
                  Not scored yet. The scheduled job scores new postings against your CV content and{" "}
                  <a href={paths.admin.postings.scoring()} class="text-link">
                    search notes
                  </a>
                  ; or score it now.
                </p>
              }
            >
              {(fit) => (
                <>
                  <div class={styles["fit-panel__head"]}>
                    <span
                      class={[
                        styles.fit,
                        styles["fit-panel__big"],
                        styles[`fit--${fitTone(stored())}`],
                        stored().description === "" ? styles["fit--guess"] : undefined,
                      ]}
                    >
                      {fit().score}
                    </span>
                    <Show when={suggestedCv()}>
                      {(cv) => (
                        <span>
                          Send{" "}
                          <a href={paths.admin.cvs(cv().id)} class="text-link">
                            {cv().label}
                          </a>
                        </span>
                      )}
                    </Show>
                    <span class={styles["fit-panel__meta"]}>
                      {fit().model}, {formatRelative(fit().scoredAt)}
                    </span>
                  </div>
                  <Show
                    when={stored().description !== ""}
                    fallback={
                      <p class={styles.hint}>
                        Scored without the ad's text: by title, company, place and terms. The
                        company's boards had no job by this title; paste the ad's text into the
                        description and score it again.
                      </p>
                    }
                  >
                    <Show when={stored().adTextUrl}>
                      {(url) => (
                        <p class={styles.hint}>
                          The text is from{" "}
                          <a href={url()} class="text-link" target="_blank" rel="noreferrer">
                            the company's own board
                          </a>
                          .
                        </p>
                      )}
                    </Show>
                  </Show>
                  <div class={styles["fit-panel__lists"]}>
                    <div>
                      <h3 class={styles["fit-panel__title"]}>Fits</h3>
                      <ul class={styles["fit-panel__list"]}>
                        <For each={fit().reasons} fallback={<li>Nothing stood out.</li>}>
                          {(line) => <li>{line}</li>}
                        </For>
                      </ul>
                    </div>
                    <div>
                      <h3 class={styles["fit-panel__title"]}>Concerns</h3>
                      <ul class={styles["fit-panel__list"]}>
                        <For each={fit().concerns} fallback={<li>None.</li>}>
                          {(line) => <li>{line}</li>}
                        </For>
                      </ul>
                    </div>
                  </div>
                </>
              )}
            </Show>
          </div>
        </section>

        <Show when={duplicates().length > 0}>
          <section class="panel" aria-labelledby="panel-duplicates">
            <header class="panel__head">
              <h2 id="panel-duplicates" class="panel__title">
                Likely duplicates
              </h2>
              <p class={["panel__end", styles.hint]}>
                Same company and title: a repost, or the job in another city.
              </p>
            </header>
            <ul class="panel__rows">
              <For each={duplicates()} keyed={(other) => other.id}>
                {(other) => (
                  <li>
                    <a href={paths.admin.postings(other().id)} class="panel-row">
                      <span class="panel-row__label">{other().title}</span>
                      <span class="panel-row__meta">
                        <span>
                          {[other().location, workplaceLabel(other().workplace)]
                            .filter((part) => part !== "")
                            .join(", ") || "–"}
                        </span>
                        <span>{POSTING_STATUS_LABELS[other().status]}</span>
                        <span>found {formatRelative(other().createdAt)}</span>
                      </span>
                    </a>
                  </li>
                )}
              </For>
            </ul>
          </section>
        </Show>

        <AdminFormSection title="Job ad" description="The job, as its source describes it.">
          <label class="field">
            <span class="field__label">Job title</span>
            <input {...bind("title")} class="input" />
          </label>
          <label class="field">
            <span class="field__label">Company</span>
            <input {...bind("company")} class="input" />
            <Show when={stored().company.trim() !== ""}>
              <span class="field__hint">
                <Show
                  when={company()}
                  fallback={
                    <a
                      href={paths.admin.companies({ new: "1", name: stored().company.trim() })}
                      class="text-link"
                    >
                      Describe the company
                    </a>
                  }
                >
                  {(described) => (
                    <a href={paths.admin.companies(described().id)} class="text-link">
                      {companyFacts(described()) || "The company"}
                    </a>
                  )}
                </Show>
              </span>
            </Show>
          </label>
          <label class="field">
            <span class="field__label">Location</span>
            <input {...bind("location")} class="input" />
          </label>
          <label class="field">
            <span class="field__label">Posted on</span>
            <input {...bind("postedOn")} class="input" type="date" />
          </label>
          <AdminJobTerms
            terms={form}
            onChange={(patch) => {
              setForm((draft) => {
                Object.assign(draft, patch);
              });
            }}
          />
          <label class="field">
            <span class="field__label">Status</span>
            {/* `selected` on the options: see the CV select in /admin/cvs. */}
            <select
              class="input"
              onChange={(event) => {
                const status = POSTING_STATUSES.find(
                  (option) => option === event.currentTarget.value,
                );

                if (status !== undefined) {
                  setForm((draft) => {
                    draft.status = status;
                  });
                }
              }}
            >
              <For each={POSTING_STATUSES}>
                {(status) => (
                  <option value={status} selected={status === form.status}>
                    {POSTING_STATUS_LABELS[status]}
                  </option>
                )}
              </For>
            </select>
          </label>
          <dl class={["field", styles.facts]}>
            <dt>Source</dt>
            <dd>{POSTING_SOURCE_LABELS[stored().source]}</dd>
            <dt>Found by</dt>
            <dd>{collector()}</dd>
            <dt>Found</dt>
            <dd>{formatRelative(stored().createdAt)}</dd>
          </dl>
          <label class="field field--wide">
            <span class="field__label">Description</span>
            <textarea {...bind("description")} class="input" rows="12" />
            <span class="field__hint">
              LinkedIn's mails carry none: paste it from the ad, so it stays once the ad is gone. An
              application made from the posting copies it.
            </span>
          </label>
        </AdminFormSection>
      </div>

      <Show when={dirty()}>
        <AdminSaveBar busy={request.busy()} error={request.error()} onDiscard={reset} />
      </Show>
    </form>
  );
}

export const Route = createFileRoute("/admin/_shell/postings/$id")({
  loader: () => {
    preloadQuery(adminPostingsQuery());
    preloadQuery(adminCollectorsQuery());
    preloadQuery(adminCompaniesQuery());
    preloadQuery(adminCvsQuery());
  },
  component: PostingEditor,
});
