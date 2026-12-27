import { createQuery, preloadQuery } from "../../../../lib/query";
import {
  COMMON_COUNTRIES,
  COMPANY_FIELDS,
  COMPANY_FIELD_LABELS,
  COMPANY_FUNDINGS,
  COMPANY_FUNDING_LABELS,
} from "../../../../data/companies";
import type { Company, CompanyRecord, CompanySource } from "../../../../data/companies";
import { For, Show, createMemo, createSignal, snapshot } from "solid-js";
import { IconRefresh, IconTrash } from "../../../../components/icons";
import { companyFacts, countryName } from "../../../../lib/company";
import {
  deleteAdminCompany,
  recheckAdminCompany,
  saveAdminCompany,
} from "../../../../lib/admin/companies";
import { formatRelative } from "../../../../lib/format";
import { adminCompaniesQuery, adminPostingsQuery } from "../../../../lib/admin/queries";
import { useAppNavigate } from "../../../../lib/navigation";
import { AdminFormSection } from "../../../../components/admin/AdminFormSection";
import { AdminMenu } from "../../../../components/admin/AdminMenu";
import { AdminMeta } from "../../../../components/admin/AdminMeta";
import { AdminSaveBar } from "../../../../components/admin/AdminSaveBar";
import { createFileRoute } from "@tanstack/solid-router";
import { companyKey, formatShortDay } from "../../../../lib/posting";
import { paths } from "../../../../lib/paths";
import styles from "../../../../components/admin/page-postings.module.css";
import { useAdminRequest } from "../../../../lib/admin/request";
import { useDraft } from "../../../../lib/admin/draft";

const EMPTY_FORM: Company = {
  id: "",
  name: "",
  field: "",
  headquarters: "",
  funding: "",
  website: "",
  note: "",
};

/** The form's fields of a stored company. */
function toForm({
  updatedAt: _updatedAt,
  batch: _batch,
  sources: _sources,
  checkedAt: _checkedAt,
  ...company
}: CompanyRecord): Company {
  return company;
}

const SOURCE_NAMES: Record<CompanySource["kind"], string> = {
  yc: "Y Combinator",
  wikidata: "Wikidata",
  ad: "Its ad",
};

/** The countries to pick from: the common ones, and the stored or suggested one if it isn't. */
function countryOptions(current: string): string[] {
  const codes = current === "" || COMMON_COUNTRIES.includes(current) ? [] : [current];

  return [...codes, ...COMMON_COUNTRIES];
}

function CompanyEditor() {
  const params = Route.useParams();
  const navigate = useAppNavigate();
  const companies = createQuery(adminCompaniesQuery);
  const postings = createQuery(adminPostingsQuery);
  const [removing, setRemoving] = createSignal(false);
  // While deleting, the refetched list no longer has it: keep the last one.
  const stored = createMemo((previous?: CompanyRecord) => {
    const company = companies().find((candidate) => candidate.id === params().id);

    if (company !== undefined) {
      return company;
    }

    if (removing() && previous !== undefined) {
      return previous;
    }

    throw Object.assign(new Error(`No company "${params().id}".`), { status: 404 });
  });
  const { form, setForm, saved, dirty, reset, leave } = useDraft(
    () => toForm(stored()),
    EMPTY_FORM,
  );
  const request = useAdminRequest();
  const own = createMemo(() => {
    const key = companyKey(stored().name);

    return postings().filter((posting) => companyKey(posting.company) === key);
  });

  function set<Key extends keyof Omit<Company, "id">>(key: Key, value: Company[Key]) {
    setForm((draft) => {
      draft[key] = value;
    });
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();

    const { id: _id, ...company } = snapshot(form);

    await request.run(() =>
      saveAdminCompany(params().id, {
        ...company,
        name: company.name.trim(),
        website: company.website.trim(),
        note: company.note.trim(),
      }),
    );
  }

  async function recheck() {
    await request.run(() => recheckAdminCompany(params().id));
  }

  async function remove() {
    if (
      !confirm(
        `Delete "${saved().name}"? Its postings stay. While they name it, the next check describes it anew from the sources.`,
      )
    ) {
      return;
    }

    setRemoving(true);

    if (await request.run(() => deleteAdminCompany(params().id))) {
      leave();
      navigate(paths.admin.companies());
    } else {
      setRemoving(false);
    }
  }

  return (
    <form class="admin-page" onSubmit={(event) => void save(event)}>
      <AdminMeta title={`${saved().name} · Companies · Admin`} />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">
            <a href={paths.admin.companies()}>~/admin/companies</a> / {params().id}
          </p>
          <h1 class="admin-head__title">{form.name || params().id}</h1>
          <p class="admin-head__sub">{companyFacts(saved()) || "Not described yet."}</p>
        </div>

        <AdminMenu
          label="Company actions"
          actions={[
            { label: "Check again", icon: IconRefresh, run: () => void recheck() },
            { label: "Delete", icon: IconTrash, run: () => void remove(), danger: true },
          ]}
        />
      </header>

      <Show when={request.error() !== "" && !dirty()}>
        <p class="admin-error" role="alert">
          {request.error()}
        </p>
      </Show>

      <div class="panels">
        <AdminFormSection
          title="found"
          description="What the free sources say: the Y Combinator list, Wikidata and its ads. It fills only empty fields, so what you type stays."
        >
          <dl class={["field", "field--wide", styles.facts]}>
            <dt>checked</dt>
            <dd>
              {request.busy()
                ? "checking…"
                : stored().checkedAt === ""
                  ? "not yet: the next run checks it"
                  : formatRelative(stored().checkedAt)}
            </dd>
            <dt>yc batch</dt>
            <dd>{stored().batch || "–"}</dd>
            <dt>sources</dt>
            <dd>
              <Show when={stored().sources.length > 0} fallback="nothing found">
                <ul class={styles.sources}>
                  <For each={stored().sources}>
                    {(source) => (
                      <li>
                        <Show
                          when={source.kind === "ad"}
                          fallback={
                            <a href={source.url} class="text-link" target="_blank" rel="noreferrer">
                              {SOURCE_NAMES[source.kind]}
                            </a>
                          }
                        >
                          <a href={paths.admin.postings(source.url)} class="text-link">
                            {SOURCE_NAMES[source.kind]}
                          </a>
                          : “{source.text}”
                        </Show>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
            </dd>
          </dl>
        </AdminFormSection>

        <AdminFormSection
          title="company"
          description="Postings match it by name, without a legal form like GmbH or Inc."
        >
          <label class="field">
            <span class="field__label">name</span>
            <input
              value={form.name}
              onInput={(event) => {
                set("name", event.currentTarget.value);
              }}
              class="input"
              required
            />
          </label>
          <label class="field">
            <span class="field__label">website</span>
            <input
              value={form.website}
              onInput={(event) => {
                set("website", event.currentTarget.value);
              }}
              class="input"
              type="url"
              placeholder="https://…"
            />
          </label>
          <label class="field">
            <span class="field__label">field</span>
            <select
              class="input"
              onChange={(event) => {
                const field = COMPANY_FIELDS.find((option) => option === event.currentTarget.value);

                set("field", field ?? "");
              }}
            >
              <option value="" selected={form.field === ""}>
                Unknown
              </option>
              <For each={COMPANY_FIELDS}>
                {(field) => (
                  <option value={field} selected={field === form.field}>
                    {COMPANY_FIELD_LABELS[field]}
                  </option>
                )}
              </For>
            </select>
          </label>
          <label class="field">
            <span class="field__label">headquarters</span>
            <select
              class="input"
              onChange={(event) => {
                set("headquarters", event.currentTarget.value);
              }}
            >
              <option value="" selected={form.headquarters === ""}>
                Unknown
              </option>
              <For each={countryOptions(form.headquarters)}>
                {(code) => (
                  <option value={code} selected={code === form.headquarters}>
                    {countryName(code)}
                  </option>
                )}
              </For>
            </select>
          </label>
          <label class="field">
            <span class="field__label">funding</span>
            <select
              class="input"
              onChange={(event) => {
                const funding = COMPANY_FUNDINGS.find(
                  (option) => option === event.currentTarget.value,
                );

                set("funding", funding ?? "");
              }}
            >
              <option value="" selected={form.funding === ""}>
                Unknown
              </option>
              <For each={COMPANY_FUNDINGS}>
                {(funding) => (
                  <option value={funding} selected={funding === form.funding}>
                    {COMPANY_FUNDING_LABELS[funding]}
                  </option>
                )}
              </For>
            </select>
          </label>
          <label class="field field--wide">
            <span class="field__label">note</span>
            <textarea
              value={form.note}
              onInput={(event) => {
                set("note", event.currentTarget.value);
              }}
              class="input"
              rows={4}
              placeholder="What it builds, its investors and last round, what you heard."
            />
          </label>
        </AdminFormSection>

        <AdminFormSection title="postings" description="The postings that name this company.">
          <Show
            when={own().length > 0}
            fallback={<p class={["field--wide", styles.hint]}>No postings name it.</p>}
          >
            <ul class={["field--wide", styles.sources]}>
              <For each={own()}>
                {(posting) => (
                  <li>
                    <a href={paths.admin.postings(posting.id)} class="text-link">
                      {posting.title || posting.externalId}
                    </a>
                    <span class={styles.hint}>
                      {" "}
                      {[
                        posting.location,
                        posting.postedOn === "" ? "" : formatShortDay(posting.postedOn),
                      ]
                        .filter((part) => part !== "")
                        .join(" · ")}
                    </span>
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

export const Route = createFileRoute("/admin/_shell/companies/$id")({
  loader: () => {
    preloadQuery(adminCompaniesQuery());
    preloadQuery(adminPostingsQuery());
  },
  component: CompanyEditor,
});
