import { createQuery, preloadQuery } from "../../../../lib/query";
import { Show, createSignal } from "solid-js";
import { adminJobSearchQuery, adminPostingsQuery } from "../../../../lib/admin/queries";
import { saveAdminJobSearch, scoreAdminPostings } from "../../../../lib/admin/postings";
import type { AdminScoreRun } from "../../../../lib/admin/postings";
import { AdminFormSection } from "../../../../components/admin/AdminFormSection";
import { AdminMeta } from "../../../../components/admin/AdminMeta";
import { AdminSaveBar } from "../../../../components/admin/AdminSaveBar";
import { IconSparkles } from "../../../../components/icons";
import { createFileRoute } from "@tanstack/solid-router";
import { formatRelative } from "../../../../lib/format";
import { FREE_SCORES_PER_DAY, isScoreDue, scoredToday } from "../../../../lib/posting";
import { paths } from "../../../../lib/paths";
import styles from "../../../../components/admin/page-postings.module.css";
import { useAdminRequest } from "../../../../lib/admin/request";
import { useDraft } from "../../../../lib/admin/draft";

const PLACEHOLDER = `e.g.
Senior or staff frontend / full-stack roles, TypeScript, React or Solid.
Remote anywhere (EU, US or worldwide); avoid on-site or location-locked roles.
High base salary; equity or stock options are a strong plus.
Product companies over agencies; AI and developer tools welcome.
No consulting, no on-call heavy ops roles.`;

function Scoring() {
  const search = createQuery(adminJobSearchQuery);
  const postings = createQuery(adminPostingsQuery);
  const { form, setForm, dirty, reset } = useDraft(
    () => ({ id: "search", notes: search().notes }),
    { id: "search", notes: "" },
  );
  const request = useAdminRequest();
  const [run, setRun] = createSignal<AdminScoreRun>();
  const due = () =>
    postings().filter((posting) => isScoreDue(posting, search().updatedAt, search().model)).length;
  const scored = () => postings().filter((posting) => posting.score !== null).length;
  // Ad texts from company boards, for postings that came without one (see ad-texts.ts).
  const textsSearched = () => postings().filter((posting) => posting.adTextCheckedAt !== "").length;
  const textsFound = () => postings().filter((posting) => posting.adTextUrl !== "").length;
  const textsWaiting = () =>
    postings().filter(
      (posting) =>
        posting.description === "" &&
        posting.adTextCheckedAt === "" &&
        posting.status !== "dismissed",
    ).length;

  async function save(event: SubmitEvent) {
    event.preventDefault();
    await request.run(() => saveAdminJobSearch(form.notes));
  }

  async function scoreNow() {
    if (dirty()) {
      alert("Save or discard your notes first: scores use the saved ones.");

      return;
    }

    await request.run(async () => {
      const result = await scoreAdminPostings();

      setRun(result);

      if (result.error !== "") {
        throw new Error(result.error);
      }
    });
  }

  return (
    <form class="admin-page" onSubmit={(event) => void save(event)}>
      <AdminMeta title="Scoring · Postings · Admin" />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">
            <a href={paths.admin.postings()}>~/admin/postings</a> / scoring
          </p>
          <h1 class="admin-head__title">Scoring</h1>
          <p class="admin-head__sub">
            A language model scores each posting 0–100 against your CV content and these notes, and
            picks the CV to send.
          </p>
        </div>
      </header>

      <Show when={request.error() !== "" && !dirty()}>
        <p class="admin-error" role="alert">
          {request.error()}
        </p>
      </Show>

      <div class="panels">
        <AdminFormSection
          title="search notes"
          description="What you look for and what you don't, in your own words. They outweigh the CV."
          single
        >
          <label class="field field--wide">
            <span class="field__label">notes</span>
            <textarea
              value={form.notes}
              onInput={(event) => {
                const { value } = event.currentTarget;

                setForm((draft) => {
                  draft.notes = value;
                });
              }}
              class="input"
              rows="10"
              placeholder={PLACEHOLDER}
            />
            <span class="field__hint">
              Role and level, stack, places, salary, kinds of company, deal breakers. Changing them
              makes every score stale: the postings are scored again, newest first.
              <Show when={search().updatedAt}>{(at) => <> Saved {formatRelative(at())}.</>}</Show>
            </span>
          </label>
        </AdminFormSection>

        <AdminFormSection
          title="model"
          description="Runs on Cloudflare Workers AI inside the 10,000 free Neurons/day limit."
          single
        >
          <dl class={["field", styles.facts]}>
            <dt>model</dt>
            <dd>{search().model}</dd>
            <dt>scored</dt>
            <dd>
              {scored()} of {postings().length} postings
            </dd>
            <dt>due</dt>
            <dd>{due()}</dd>
            <dt>today</dt>
            <dd>{`${scoredToday(postings())} of ~${FREE_SCORES_PER_DAY} free scores used`}</dd>
            <dt>ad texts</dt>
            <dd>
              found {textsFound()} of {textsSearched()} searched; {textsWaiting()} waiting
            </dd>
          </dl>
          <p class={styles.hint}>
            The scheduled job scores what is due every 15 minutes within Cloudflare Workers AI's
            free 10,000 Neurons/day allowance (about {FREE_SCORES_PER_DAY} postings a day,
            hard-capped with no overage charges). Set <code>JOB_SCORE_MODEL</code> for another
            Workers AI model. Postings that came without the ad's text (LinkedIn's mails) are
            searched for on the company's own job board first, once each.
          </p>
          <div class={styles.actions}>
            <button
              type="button"
              class="button button--outline"
              disabled={request.busy() || due() === 0}
              onClick={() => void scoreNow()}
            >
              <IconSparkles size={16} />
              {request.busy() && !dirty() ? "Scoring…" : "Score now"}
            </button>
          </div>
          <Show when={run()}>
            {(result) => (
              <p class={styles.hint} role="status">
                Scored {result().scored.length}; {result().left} left
                {result().left > 0 ? " for the next run or another click" : ""}.
              </p>
            )}
          </Show>
        </AdminFormSection>
      </div>

      <Show when={dirty()}>
        <AdminSaveBar busy={request.busy()} error={request.error()} onDiscard={reset} />
      </Show>
    </form>
  );
}

export const Route = createFileRoute("/admin/_shell/postings/scoring")({
  loader: () => {
    preloadQuery(adminJobSearchQuery());
    preloadQuery(adminPostingsQuery());
  },
  component: Scoring,
});
