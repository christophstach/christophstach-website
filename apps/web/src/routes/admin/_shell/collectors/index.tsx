import { createQuery, preloadQuery } from "../../../../lib/query";
import {
  ATS_PROVIDER_LABELS,
  COLLECTOR_TYPES,
  COLLECTOR_TYPE_LABELS,
  isPullCollector,
} from "../../../../data/postings";
import type { Collector, CollectorType } from "../../../../data/postings";
import { NEW_BOARD_FORM, toBoard } from "../../../../lib/admin/board-form";
import type { BoardForm } from "../../../../lib/admin/board-form";
import { AdminBoardFields } from "../../../../components/admin/AdminBoardFields";
import { For, Show, createStore } from "solid-js";
import { useAppNavigate, useUrlSearchParams } from "../../../../lib/navigation";
import { AdminMeta } from "../../../../components/admin/AdminMeta";
import { AdminTable } from "../../../../components/admin/AdminTable";
import type { AdminTableColumn } from "../../../../components/admin/AdminTable";
import { IconPlus } from "../../../../components/icons";
import { createFileRoute } from "@tanstack/solid-router";
import { createAdminCollector, runAdminCollector } from "../../../../lib/admin/postings";
import { formatRelative } from "../../../../lib/format";
import { adminCollectorsQuery } from "../../../../lib/admin/queries";
import { paths } from "../../../../lib/paths";
import { showSecret } from "../../../../lib/admin/collector-secret";
import styles from "../../../../components/admin/page-postings.module.css";
import { useAdminRequest } from "../../../../lib/admin/request";

/** Paused, failing, waiting for its first run, or fine. */
function collectorStatus(collector: Collector) {
  if (!collector.active) {
    return { tone: "none" as const, text: "paused" };
  }

  if (collector.lastError !== "") {
    return { tone: "warn" as const, text: collector.lastError };
  }

  if (collector.lastRunAt === "") {
    return { tone: "none" as const, text: "never ran" };
  }

  return { tone: "ok" as const, text: `found ${collector.lastFound}, ${collector.lastAdded} new` };
}

const COLUMNS: AdminTableColumn<Collector>[] = [
  {
    id: "collector",
    header: "collector",
    primary: true,
    cell: (collector) => (
      <span class={styles.name}>
        <span class={styles.name__main}>{collector.label}</span>
        <span class={styles.name__sub}>
          {collector.board === null
            ? COLLECTOR_TYPE_LABELS[collector.type].name
            : `${ATS_PROVIDER_LABELS[collector.board.provider]} board · ${collector.board.board}`}
        </span>
      </span>
    ),
    sort: (collector) => collector.label,
    search: (collector) => `${collector.label} ${collector.id}`,
  },
  {
    id: "status",
    header: "last run",
    cell: (collector) => (
      <span class={`admin-status admin-status--${collectorStatus(collector).tone}`}>
        {collectorStatus(collector).text}
      </span>
    ),
  },
  {
    id: "ran",
    header: "ran",
    cell: (collector) => (collector.lastRunAt === "" ? "–" : formatRelative(collector.lastRunAt)),
    sort: (collector) => collector.lastRunAt,
    firstDirection: "desc",
  },
  {
    id: "postings",
    header: "postings",
    cell: (collector) => String(collector.postings),
    sort: (collector) => collector.postings,
    firstDirection: "desc",
  },
];

/** The form for a new collector, opened by "?new". */
function CreateCollector() {
  const navigate = useAppNavigate();
  const request = useAdminRequest();
  const [form, setForm] = createStore<{
    id: string;
    label: string;
    type: CollectorType;
    board: BoardForm;
  }>({
    id: "",
    label: "",
    type: "linkedin-email",
    board: { ...NEW_BOARD_FORM },
  });
  const pull = () => isPullCollector(form.type);

  const bind = (key: "id" | "label") => ({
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

    const id = form.id.trim();
    const label = form.label.trim();
    let secret = "";

    if (
      await request.run(async () => {
        if (!pull()) {
          secret = await createAdminCollector(id, { type: form.type, label });

          return;
        }

        const board = toBoard(form.board);

        if (board === undefined) {
          throw new Error("The address names no Greenhouse, Lever, Ashby or Personio board.");
        }

        await createAdminCollector(id, { type: form.type, label, board });

        // Its first run, so the page opens with what the board lists. A
        // failed run is noted on the collector, which exists either way.
        try {
          await runAdminCollector(id);
        } catch {
          // The collector's page shows why.
        }
      })
    ) {
      // A job board collector has no secret; one sent to shows its secret once.
      if (secret !== "") {
        showSecret(id, secret);
      }

      navigate(paths.admin.collectors(id));
    }
  }

  return (
    <form class={styles.create} onSubmit={(event) => void create(event)}>
      <h2 class={styles.create__title}>New collector</h2>

      <div class={styles.create__fields}>
        <label class="field">
          <span class="field__label">type</span>
          <select
            class="input"
            onChange={(event) => {
              const type = COLLECTOR_TYPES.find((option) => option === event.currentTarget.value);

              if (type !== undefined) {
                setForm((draft) => {
                  draft.type = type;
                });
              }
            }}
          >
            <For each={COLLECTOR_TYPES}>
              {(type) => (
                <option value={type} selected={type === form.type}>
                  {COLLECTOR_TYPE_LABELS[type].name}
                </option>
              )}
            </For>
          </select>
          <span class="field__hint">{COLLECTOR_TYPE_LABELS[form.type].hint}</span>
        </label>

        <label class="field">
          <span class="field__label">name</span>
          <input
            {...bind("label")}
            class="input"
            required
            placeholder={pull() ? "Acme jobs" : "LinkedIn alerts"}
          />
        </label>

        <label class="field">
          <span class="field__label">id</span>
          <input
            {...bind("id")}
            class="input"
            required
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            placeholder={pull() ? "acme-jobs" : "linkedin-alerts"}
          />
          <span class="field__hint">
            {pull()
              ? "The URL slug of its page: lowercase letters, digits and hyphens."
              : "The URL slug, part of the address the collector sends to: lowercase letters, digits and hyphens."}
          </span>
        </label>

        <Show when={pull()}>
          <AdminBoardFields
            form={form.board}
            onInput={(field, value) => {
              setForm((draft) => {
                draft.board[field] = value;
              });
            }}
          />
        </Show>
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
          {request.busy() ? "Creating…" : "Create collector"}
        </button>
        <a href={paths.admin.collectors()} class="button button--outline">
          Cancel
        </a>
      </div>
    </form>
  );
}

function Collectors() {
  const [search] = useUrlSearchParams();
  const collectors = createQuery(adminCollectorsQuery);
  const adding = () => search().new !== undefined;

  return (
    <div class="admin-page">
      <AdminMeta title="Collectors · Admin" />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">~/admin/collectors</p>
          <h1 class="admin-head__title">Collectors</h1>
          <p class="admin-head__sub">
            What brings job ads into the postings: mails sent here with a secret, and company job
            boards the admin reads every few hours.
          </p>
        </div>

        <Show when={!adding()}>
          <a href={paths.admin.collectors({ new: "1" })} class="button button--primary">
            <IconPlus size={16} />
            New collector
          </a>
        </Show>
      </header>

      <Show when={adding()}>
        <CreateCollector />
      </Show>

      <Show
        when={collectors().length > 0}
        fallback={
          <Show when={!adding()}>
            <p class="panel panel__empty">
              No collectors yet. Make one for LinkedIn's job alert mails, or for a company's job
              board.
            </p>
          </Show>
        }
      >
        <AdminTable
          title="collectors"
          noun={["collector", "collectors"]}
          rows={collectors()}
          rowKey={(collector) => collector.id}
          rowHref={(collector) => paths.admin.collectors(collector.id)}
          initialSort={{ column: "collector", direction: "asc" }}
          columns={COLUMNS}
        />
      </Show>
    </div>
  );
}

export const Route = createFileRoute("/admin/_shell/collectors/")({
  loader: () => {
    preloadQuery(adminCollectorsQuery());
  },
  component: Collectors,
});
