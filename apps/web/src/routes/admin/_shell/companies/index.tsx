import { createQuery, preloadQuery } from "../../../../lib/query";
import {
  COMPANY_FIELDS,
  COMPANY_FIELD_LABELS,
  COMPANY_FUNDINGS,
  COMPANY_FUNDING_LABELS,
} from "../../../../data/companies";
import { Show, createMemo, createSignal } from "solid-js";
import {
  YC_FUNDING_OPTION,
  companiesByKey,
  countryName,
  fundingValues,
} from "../../../../lib/company";
import { adminCompaniesQuery, adminPostingsQuery } from "../../../../lib/admin/queries";
import { useAppNavigate, useUrlSearchParams } from "../../../../lib/navigation";
import type { CompanyRecord } from "../../../../data/companies";
import { AdminMeta } from "../../../../components/admin/AdminMeta";
import { AdminTable } from "../../../../components/admin/AdminTable";
import type { AdminTableColumn, AdminTableFilter } from "../../../../components/admin/AdminTable";
import { IconPlus } from "../../../../components/icons";
import type { JobPostingRecord } from "../../../../data/postings";
import { createFileRoute } from "@tanstack/solid-router";
import { companyKey } from "../../../../lib/posting";
import { createAdminCompany } from "../../../../lib/admin/companies";
import { paths } from "../../../../lib/paths";
import styles from "../../../../components/admin/page-postings.module.css";
import { useAdminRequest } from "../../../../lib/admin/request";

/** A company of the list: described in the admin, or only named by postings. */
interface CompanyRow {
  key: string;
  name: string;
  company: CompanyRecord | undefined;
  postings: number;
}

/** The described companies, then the names of postings no company describes yet. */
function companyRows(
  companies: readonly CompanyRecord[],
  postings: readonly JobPostingRecord[],
): CompanyRow[] {
  const byKey = companiesByKey(companies);
  const rows = new Map<string, CompanyRow>(
    companies.map((company) => [
      companyKey(company.name),
      { key: companyKey(company.name), name: company.name, company, postings: 0 },
    ]),
  );

  for (const posting of postings) {
    const key = companyKey(posting.company);

    if (key === "") {
      continue;
    }

    const row = rows.get(key) ?? {
      key,
      name: posting.company.trim(),
      company: byKey.get(key),
      postings: 0,
    };

    row.postings += 1;
    rows.set(key, row);
  }

  return [...rows.values()];
}

const COLUMNS: AdminTableColumn<CompanyRow>[] = [
  {
    id: "company",
    header: "company",
    primary: true,
    cell: (row) => (
      <span class={styles.name}>
        <span class={styles.name__main}>{row.name}</span>
        <span class={styles.name__sub}>
          {row.company === undefined
            ? "not described yet"
            : row.company.field === ""
              ? "–"
              : COMPANY_FIELD_LABELS[row.company.field]}
        </span>
      </span>
    ),
    sort: (row) => row.name.toLowerCase(),
    search: (row) => `${row.name} ${row.company?.note ?? ""}`,
  },
  {
    id: "headquarters",
    header: "headquarters",
    cell: (row) =>
      row.company === undefined || row.company.headquarters === ""
        ? "–"
        : countryName(row.company.headquarters),
    sort: (row) => (row.company === undefined ? "" : countryName(row.company.headquarters)),
  },
  {
    id: "funding",
    header: "funding",
    cell: (row) =>
      row.company === undefined || row.company.funding === ""
        ? "–"
        : COMPANY_FUNDING_LABELS[row.company.funding],
    sort: (row) => row.company?.funding ?? "",
  },
  {
    id: "postings",
    header: "postings",
    cell: (row) => String(row.postings),
    sort: (row) => row.postings,
    firstDirection: "desc",
  },
];

/** Field, headquarters and funding; a company not described counts as unknown in each. */
function filters(rows: readonly CompanyRow[]): AdminTableFilter<CompanyRow>[] {
  const countries = [
    ...new Set(
      rows.flatMap((row) =>
        row.company?.headquarters !== undefined && row.company.headquarters !== ""
          ? [row.company.headquarters]
          : [],
      ),
    ),
  ].toSorted((one, other) => countryName(one).localeCompare(countryName(other)));

  return [
    {
      id: "described",
      label: "described",
      options: [
        { value: "yes", label: "Described" },
        { value: "no", label: "Not yet" },
      ],
      value: (row) => (row.company === undefined ? "no" : "yes"),
      more: true,
    },
    {
      id: "field",
      label: "field",
      options: [
        ...COMPANY_FIELDS.map((field) => ({ value: field, label: COMPANY_FIELD_LABELS[field] })),
        { value: "", label: "Unknown" },
      ],
      value: (row) => row.company?.field ?? "",
    },
    {
      id: "headquarters",
      label: "headquarters",
      options: [
        ...countries.map((code) => ({ value: code, label: countryName(code) })),
        { value: "", label: "Unknown" },
      ],
      value: (row) => row.company?.headquarters ?? "",
    },
    {
      id: "funding",
      label: "funding",
      options: [
        YC_FUNDING_OPTION,
        ...COMPANY_FUNDINGS.map((funding) => ({
          value: funding,
          label: COMPANY_FUNDING_LABELS[funding],
        })),
        { value: "", label: "Unknown" },
      ],
      value: (row) => fundingValues(row.company),
    },
  ];
}

/** The form that starts describing a company, opened by "?new", its name from "?name". */
function CreateCompany(props: { name: string }) {
  const navigate = useAppNavigate();
  const request = useAdminRequest();
  // The name from the row clicked, until typed over.
  const [typed, setTyped] = createSignal<string>();
  const name = () => typed() ?? props.name;

  async function create(event: SubmitEvent) {
    event.preventDefault();

    let id = "";

    if (
      await request.run(async () => {
        id = await createAdminCompany(name().trim());
      })
    ) {
      navigate(paths.admin.companies(id));
    }
  }

  return (
    <form class={styles.create} onSubmit={(event) => void create(event)}>
      <h2 class={styles.create__title}>Describe a company</h2>

      <label class="field">
        <span class="field__label">name</span>
        <input
          value={name()}
          onInput={(event) => {
            setTyped(event.currentTarget.value);
          }}
          class="input"
          required
          placeholder="Example Labs"
        />
        <span class="field__hint">
          As the postings name it: a legal form like "GmbH" or "Inc." doesn't matter, the rest does.
        </span>
      </label>

      <Show when={request.error()}>
        {(error) => (
          <p class={styles.create__error} role="alert">
            {error()}
          </p>
        )}
      </Show>

      <div class={styles.create__actions}>
        <button type="submit" class="button button--primary" disabled={request.busy()}>
          {request.busy() ? "Creating…" : "Describe company"}
        </button>
        <a href={paths.admin.companies()} class="button button--outline">
          Cancel
        </a>
      </div>
    </form>
  );
}

function Companies() {
  const [search] = useUrlSearchParams();
  const companies = createQuery(adminCompaniesQuery);
  const postings = createQuery(adminPostingsQuery);
  const rows = createMemo(() => companyRows(companies(), postings()));
  const adding = () => search().new !== undefined;
  const name = () => {
    const raw = search().name;
    return typeof raw === "string" ? raw : "";
  };

  return (
    <div class="admin-page">
      <AdminMeta title="Companies · Admin" />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">~/admin/companies</p>
          <h1 class="admin-head__title">Companies</h1>
          <p class="admin-head__sub">
            Who the postings come from: what they do, where they sit and how they're funded,
            described once for all their postings.
          </p>
        </div>

        <Show when={!adding()}>
          <a href={paths.admin.companies({ new: "1" })} class="button button--primary">
            <IconPlus size={16} />
            Describe a company
          </a>
        </Show>
      </header>

      <Show when={adding()}>
        <CreateCompany name={name()} />
      </Show>

      <Show
        when={rows().length > 0}
        fallback={
          <Show when={!adding()}>
            <p class="panel panel__empty">
              No companies yet: they show here once postings name them.
            </p>
          </Show>
        }
      >
        <AdminTable
          title="companies"
          noun={["company", "companies"]}
          rows={rows()}
          rowKey={(row) => row.key}
          rowHref={(row) =>
            row.company === undefined
              ? paths.admin.companies({ new: "1", name: row.name })
              : paths.admin.companies(row.company.id)
          }
          initialSort={{ column: "postings", direction: "desc" }}
          columns={COLUMNS}
          filters={filters(rows())}
        />
      </Show>
    </div>
  );
}

export const Route = createFileRoute("/admin/_shell/companies/")({
  loader: () => {
    preloadQuery(adminCompaniesQuery());
    preloadQuery(adminPostingsQuery());
  },
  component: Companies,
});
