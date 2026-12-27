import { createQuery, preloadQuery } from "../../../../lib/query";
import {
  ATS_PROVIDER_LABELS,
  COLLECTOR_TYPE_LABELS,
  isPullCollector,
} from "../../../../data/postings";
import { NEW_BOARD_FORM, boardForm, toBoard } from "../../../../lib/admin/board-form";
import type { BoardForm } from "../../../../lib/admin/board-form";
import type { Collector } from "../../../../data/postings";
import { Show, createMemo, createSignal, onCleanup, snapshot } from "solid-js";
import {
  deleteAdminCollector,
  renewAdminCollectorSecret,
  rereadAdminCollector,
  runAdminCollector,
  updateAdminCollector,
} from "../../../../lib/admin/postings";
import { AdminBoardFields } from "../../../../components/admin/AdminBoardFields";
import { boardUrl } from "../../../../lib/ats-board";
import { forgetSecret, secretOf, showSecret } from "../../../../lib/admin/collector-secret";
import { getRequestEvent, isServer } from "@solidjs/web";
import { useAppNavigate } from "../../../../lib/navigation";
import { IconPlayerPlay, IconRefresh, IconTrash } from "../../../../components/icons";
import { AdminFormSection } from "../../../../components/admin/AdminFormSection";
import { AdminMenu } from "../../../../components/admin/AdminMenu";
import { AdminMeta } from "../../../../components/admin/AdminMeta";
import { AdminSaveBar } from "../../../../components/admin/AdminSaveBar";
import { createFileRoute } from "@tanstack/solid-router";
import { collectorEndpointPath } from "../../../../data/endpoints";
import { formatRelative } from "../../../../lib/format";
import { adminCollectorsQuery } from "../../../../lib/admin/queries";
import { paths } from "../../../../lib/paths";
import styles from "../../../../components/admin/page-postings.module.css";
import { useAdminRequest } from "../../../../lib/admin/request";
import { useDraft } from "../../../../lib/admin/draft";

interface CollectorForm {
  id: string;
  label: string;
  active: boolean;
  /** A job board collector's board; the blank form for the others, never sent. */
  board: BoardForm;
}

const EMPTY_FORM: CollectorForm = { id: "", label: "", active: true, board: NEW_BOARD_FORM };

/** The site's own origin, on the server from the request. */
function origin(): string {
  if (isServer) {
    const url = getRequestEvent()?.request.url;

    return url === undefined ? "" : new URL(url).origin;
  }

  return location.origin;
}

function CollectorEditor() {
  const params = Route.useParams();
  const navigate = useAppNavigate();
  const collectors = createQuery(adminCollectorsQuery);
  const [removing, setRemoving] = createSignal(false);
  const [notice, setNotice] = createSignal("");
  // While deleting, the refetched list no longer has it: keep the last one.
  const stored = createMemo((previous?: Collector) => {
    const collector = collectors().find((candidate) => candidate.id === params().id);

    if (collector !== undefined) {
      return collector;
    }

    if (removing() && previous !== undefined) {
      return previous;
    }

    throw Object.assign(new Error(`No collector "${params().id}".`), { status: 404 });
  });
  const { form, setForm, saved, dirty, reset, leave } = useDraft(
    (): CollectorForm => ({
      id: stored().id,
      label: stored().label,
      active: stored().active,
      board: boardForm(stored().board),
    }),
    EMPTY_FORM,
  );
  const request = useAdminRequest();
  const pull = () => isPullCollector(stored().type);
  const secret = () => secretOf(params().id);
  const endpoint = () => `${origin()}${collectorEndpointPath(params().id)}`;
  const careersPage = () => {
    const board = stored().board;

    return board === null ? "" : boardUrl(board);
  };

  // The secret shows on this visit only.
  onCleanup(forgetSecret);

  async function save(event: SubmitEvent) {
    event.preventDefault();

    const { label, active, board } = snapshot(form);

    await request.run(async () => {
      if (!pull()) {
        await updateAdminCollector(params().id, { label: label.trim(), active });

        return;
      }

      const parsed = toBoard(board);

      if (parsed === undefined) {
        throw new Error("The address names no Greenhouse, Lever, Ashby or Personio board.");
      }

      await updateAdminCollector(params().id, { label: label.trim(), active, board: parsed });
    });
  }

  async function run() {
    let result = { found: 0, added: 0, closed: 0 };

    setNotice("");

    if (
      await request.run(async () => {
        result = await runAdminCollector(params().id);
      })
    ) {
      setNotice(
        `${result.found} ${result.found === 1 ? "job passes" : "jobs pass"} the filters, ${result.added} new. ${result.closed === 0 ? "No posting closed." : `Dismissed ${result.closed} new ${result.closed === 1 ? "posting" : "postings"} the board no longer lists.`}`,
      );
    }
  }

  async function renew() {
    if (
      !confirm(
        "Make a new secret? The old one stops working at once: the script needs the new one.",
      )
    ) {
      return;
    }

    let fresh = "";

    if (
      await request.run(async () => {
        fresh = await renewAdminCollectorSecret(params().id);
      })
    ) {
      showSecret(params().id, fresh);
    }
  }

  async function reread() {
    let count = 0;

    setNotice("");

    if (
      await request.run(async () => {
        count = await rereadAdminCollector(params().id);
      })
    ) {
      setNotice(
        pull()
          ? `Read ${count} ${count === 1 ? "posting" : "postings"} again from the jobs as the board listed them: title, company and location, and workplace and salary where the board states them.`
          : `Read ${count} ${count === 1 ? "posting" : "postings"} again: their title, company and location are the mail's again, and so are workplace and salary where it states them.`,
      );
    }
  }

  async function remove() {
    if (!confirm(`Delete the collector "${saved().label}"? Its postings stay, as added by hand.`)) {
      return;
    }

    setRemoving(true);

    if (await request.run(() => deleteAdminCollector(params().id))) {
      leave();
      navigate(paths.admin.collectors());
    } else {
      setRemoving(false);
    }
  }

  return (
    <form class="admin-page" onSubmit={(event) => void save(event)}>
      <AdminMeta title={`${saved().label} · Collectors · Admin`} />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">
            <a href={paths.admin.collectors()}>~/admin/collectors</a> / {params().id}
          </p>
          <h1 class="admin-head__title">{form.label || params().id}</h1>
          <p class="admin-head__sub">
            {stored().board === null
              ? COLLECTOR_TYPE_LABELS[stored().type].name
              : `${COLLECTOR_TYPE_LABELS[stored().type].name} · ${ATS_PROVIDER_LABELS[stored().board?.provider ?? "greenhouse"]}`}
          </p>
        </div>

        <AdminMenu
          label="Collector actions"
          actions={[
            ...(pull() ? [{ label: "Run now", icon: IconPlayerPlay, run: () => void run() }] : []),
            { label: "Read again", icon: IconRefresh, run: () => void reread() },
            ...(pull()
              ? []
              : [{ label: "New secret", icon: IconRefresh, run: () => void renew() }]),
            { label: "Delete", icon: IconTrash, run: () => void remove(), danger: true },
          ]}
        />
      </header>

      <Show when={request.error() !== "" && !dirty()}>
        <p class="admin-error" role="alert">
          {request.error()}
        </p>
      </Show>
      <Show when={notice()}>
        <p class={styles.hint} role="status">
          {notice()}
        </p>
      </Show>

      <div class="panels">
        <Show
          when={!pull()}
          fallback={
            <AdminFormSection
              title="board"
              description="The job board it reads every few hours, and which of its jobs reach the postings."
              aside={
                <Show when={careersPage()}>
                  {(url) => (
                    <a href={url()} class="text-link" target="_blank" rel="noopener noreferrer">
                      Open the board
                    </a>
                  )}
                </Show>
              }
            >
              <AdminBoardFields
                form={form.board}
                onInput={(field, value) => {
                  setForm((draft) => {
                    draft.board[field] = value;
                  });
                }}
              />
              <p class="field field--wide field__hint">
                A new posting the board no longer lists is dismissed; favourites and postings with
                an application stay.
              </p>
            </AdminFormSection>
          }
        >
          <AdminFormSection
            title="setup"
            description="Where the collector sends, and how it signs in."
          >
            <div class="field field--wide">
              <span class="field__label">address</span>
              <p class={styles.secret}>{endpoint()}</p>
              <span class="field__hint">
                It takes a POST with the secret as <code>Authorization: Bearer …</code>.
              </span>
            </div>
            <div class="field field--wide">
              <span class="field__label">secret</span>
              <Show
                when={secret()}
                fallback={
                  <span class="field__hint">
                    Shown once, when it's made; the admin keeps only its hash. Lost it? Make a new
                    one from the menu.
                  </span>
                }
              >
                {(value) => (
                  <>
                    <p class={styles.secret}>{value()}</p>
                    <span class="field__hint">
                      Copy it now: it won't show again once you leave this page.
                    </span>
                  </>
                )}
              </Show>
            </div>
            <Show when={stored().type === "linkedin-email"}>
              <div class="field field--wide">
                <span class="field__label">in gmail</span>
                <ol class={styles.steps}>
                  <li>
                    Open{" "}
                    <a href="https://script.google.com" class="text-link">
                      script.google.com
                    </a>{" "}
                    signed in to the Gmail account that gets the alerts, and make a new project.
                  </li>
                  <li>Paste tools/linkedin-alerts.gs from the website's repository into it.</li>
                  <li>
                    Under Project Settings → Script Properties, add <code>ADMIN_ENDPOINT</code> with
                    the address above and <code>ADMIN_SECRET</code> with the secret.
                  </li>
                  <li>
                    Run <code>install</code> once and allow access to Gmail. It sends new alert
                    mails every hour and labels the sent ones <code>admin/collected</code>.
                  </li>
                </ol>
              </div>
            </Show>
          </AdminFormSection>
        </Show>

        <AdminFormSection title="collector" description="Its name, and whether it takes postings.">
          <label class="field">
            <span class="field__label">name</span>
            <input
              value={form.label}
              onInput={(event) => {
                const { value } = event.currentTarget;

                setForm((draft) => {
                  draft.label = value;
                });
              }}
              class="input"
              required
            />
          </label>
          <label class="field">
            <span class="field__label">active</span>
            <span>
              <input
                type="checkbox"
                checked={form.active}
                onChange={(event) => {
                  const { checked } = event.currentTarget;

                  setForm((draft) => {
                    draft.active = checked;
                  });
                }}
              />{" "}
              {pull()
                ? "Runs every few hours; a paused one runs only from “Run now”."
                : "Takes postings; a paused one turns them away."}
            </span>
          </label>
          <dl class={["field", "field--wide", styles.facts]}>
            <dt>last run</dt>
            <dd>{stored().lastRunAt === "" ? "never" : formatRelative(stored().lastRunAt)}</dd>
            <dt>found</dt>
            <dd>
              {stored().lastFound} in the last run, {stored().lastAdded} new
            </dd>
            <dt>postings</dt>
            <dd>
              <a href={paths.admin.postings()} class="text-link">
                {stored().postings} in all
              </a>
            </dd>
            <Show when={stored().lastError}>
              {(error) => (
                <>
                  <dt>error</dt>
                  <dd>
                    <span class="admin-status admin-status--warn">{error()}</span>
                  </dd>
                </>
              )}
            </Show>
          </dl>
        </AdminFormSection>
      </div>

      <Show when={dirty()}>
        <AdminSaveBar busy={request.busy()} error={request.error()} onDiscard={reset} />
      </Show>
    </form>
  );
}

export const Route = createFileRoute("/admin/_shell/collectors/$id")({
  loader: () => {
    preloadQuery(adminCollectorsQuery());
  },
  component: CollectorEditor,
});
