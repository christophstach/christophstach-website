import { stored } from "../stored/applications.ts";
import { Clock, Effect } from "effect";
import { and, asc, eq, ne } from "drizzle-orm";
import { companies } from "../../server/db/schema.ts";
import { COMPANY_FIELDS, COMPANY_FUNDINGS } from "@christophstach/contracts/data/companies";
import type {
  Company,
  CompanyRecord,
  CompanySource,
} from "@christophstach/contracts/data/companies";
import { slugify } from "@christophstach/contracts/lib/cover-letter";
import { companyKey } from "@christophstach/contracts/lib/posting";
import { type JobClaim, markDone, owned } from "../background-jobs.ts";
import type { DatabaseClient } from "../db.ts";
import { type Database, dbQuery, isUniqueViolation } from "../effect/db.ts";
import {
  type ConfigError,
  ConflictError,
  type DatabaseError,
  NotFoundError,
} from "../effect/errors.ts";

// The companies postings come from, each described once. A posting finds its
// company by name (companyKey), so the key is unique.

type CompanyRow = typeof companies.$inferSelect;

type CreateCompanyOutcome =
  | { readonly _tag: "created" }
  | { readonly _tag: "duplicateName"; readonly twinId: string }
  | { readonly _tag: "duplicateId" };

type SaveCompanyOutcome =
  | { readonly _tag: "saved" }
  | { readonly _tag: "duplicateName"; readonly twinId: string }
  | { readonly _tag: "notFound" };

function toCompany(row: CompanyRow): CompanyRecord {
  return {
    id: row.id,
    name: row.name,
    field: COMPANY_FIELDS.find((field) => field === row.field) ?? "",
    headquarters: row.headquarters,
    funding: COMPANY_FUNDINGS.find((funding) => funding === row.funding) ?? "",
    website: row.website,
    note: row.note,
    batch: row.batch,
    sources: row.sources,
    checkedAt: row.checkedAt?.toISOString() ?? "",
    updatedAt: row.updatedAt.toISOString(),
  };
}

function notFound(id: string): NotFoundError {
  return new NotFoundError({ message: `No company "${id}".` });
}

/** The id of the company with this matching key; undefined if none, or only `except` has it. */
async function findCompanyWithKey(
  tx: DatabaseClient,
  key: string,
  except = "",
): Promise<string | undefined> {
  const [row] = await tx
    .select({ id: companies.id })
    .from(companies)
    .where(and(eq(companies.key, key), ne(companies.id, except)));

  return row?.id;
}

function columns(company: Company) {
  return { ...company, key: companyKey(company.name), updatedAt: new Date() };
}

/** All companies, by name. */
const listCompaniesEffect = Effect.fn("companies.listCompanies")(function* (): Effect.fn.Return<
  CompanyRecord[],
  DatabaseError | ConfigError,
  Database
> {
  const rows = yield* dbQuery(
    (db) => db.select().from(companies).orderBy(asc(companies.name)),
    "Could not list companies.",
  ).pipe(stored.companies);

  return rows.map(toCompany);
});

const findCompanyEffect = Effect.fn("companies.findCompany")(function* (
  id: string,
): Effect.fn.Return<CompanyRecord | undefined, DatabaseError | ConfigError, Database> {
  const [row] = yield* dbQuery(
    (db) => db.select().from(companies).where(eq(companies.id, id)),
    "Could not load company.",
  ).pipe(stored.companies);

  return row === undefined ? undefined : toCompany(row);
});

const requireCompanyEffect = Effect.fn("companies.requireCompany")(function* (
  id: string,
): Effect.fn.Return<CompanyRecord, NotFoundError | DatabaseError | ConfigError, Database> {
  const company = yield* findCompanyEffect(id);

  if (company === undefined) {
    return yield* notFound(id);
  }

  return company;
});

function conflictOnDuplicateKey(
  companyName: string,
): (error: DatabaseError) => Effect.Effect<never, ConflictError | DatabaseError> {
  return (error) =>
    isUniqueViolation(error)
      ? new ConflictError({
          message: `"${companyName}" is described already.`,
          cause: error,
        })
      : error;
}

/** Stores a new company; 409 if the id is taken or another one has the same name. */
const createCompanyEffect = Effect.fn("companies.createCompany")(function* (
  company: Company,
): Effect.fn.Return<void, ConflictError | DatabaseError | ConfigError, Database> {
  const outcome = yield* dbQuery<CreateCompanyOutcome>(async (tx) => {
    const twin = await findCompanyWithKey(tx, companyKey(company.name));

    if (twin !== undefined) {
      return { _tag: "duplicateName", twinId: twin };
    }

    const written = await tx
      .insert(companies)
      .values(columns(company))
      .onConflictDoNothing({ target: companies.id })
      .returning({ id: companies.id });

    if (written.length === 0) {
      return { _tag: "duplicateId" };
    }

    return { _tag: "created" };
  }, "Could not create company.").pipe(
    Effect.catchTag("DatabaseError", conflictOnDuplicateKey(company.name)),
  );

  if (outcome._tag === "duplicateName") {
    return yield* new ConflictError({
      message: `"${company.name}" is described already, as "${outcome.twinId}".`,
    });
  }

  if (outcome._tag === "duplicateId") {
    return yield* new ConflictError({ message: `Company "${company.id}" exists.` });
  }

  return undefined;
});

/** A company id that is free: the slug, or the slug with a number. */
const freeCompanyIdEffect = Effect.fn("companies.freeCompanyId")(function* (slug: string) {
  const described = yield* listCompaniesEffect();
  const taken = new Set(described.map((company) => company.id));

  for (let number = 1; ; number += 1) {
    const id = number === 1 ? slug : `${slug}-${number}`;

    if (!taken.has(id)) {
      return id;
    }
  }
});

/** Starts describing a company, by the name its postings give; answers its id. */
const startCompanyEffect = Effect.fn("companies.startCompany")(function* (
  name: string,
): Effect.fn.Return<string, ConflictError | DatabaseError | ConfigError, Database> {
  const id = yield* freeCompanyIdEffect(slugify(name) || "company");

  yield* createCompanyEffect({
    id,
    name,
    field: "",
    headquarters: "",
    funding: "",
    website: "",
    note: "",
  });

  return id;
});

/** Changes a company (404 if missing); 409 if its new name is another company's. */
const saveCompanyEffect = Effect.fn("companies.saveCompany")(function* (
  company: Company,
): Effect.fn.Return<void, NotFoundError | ConflictError | DatabaseError | ConfigError, Database> {
  const outcome = yield* dbQuery<SaveCompanyOutcome>(async (tx) => {
    const twin = await findCompanyWithKey(tx, companyKey(company.name), company.id);

    if (twin !== undefined) {
      return { _tag: "duplicateName", twinId: twin };
    }

    const written = await tx
      .update(companies)
      .set(columns(company))
      .where(eq(companies.id, company.id))
      .returning({ id: companies.id });

    if (written.length === 0) {
      return { _tag: "notFound" };
    }

    return { _tag: "saved" };
  }, "Could not save company.").pipe(
    Effect.catchTag("DatabaseError", conflictOnDuplicateKey(company.name)),
  );

  if (outcome._tag === "duplicateName") {
    return yield* new ConflictError({
      message: `"${company.name}" is described already, as "${outcome.twinId}".`,
    });
  }

  if (outcome._tag === "notFound") {
    return yield* notFound(company.id);
  }

  return undefined;
});

/** What the free sources found for a company; see company-facts.ts. */
interface FoundFacts {
  field: Company["field"];
  headquarters: string;
  funding: Company["funding"];
  website: string;
  batch: string;
  sources: CompanySource[];
}

/** Inserts missing companies in a single D1 batch, ignoring concurrent duplicates. */
const createCompaniesBatchEffect = Effect.fn("companies.createCompaniesBatch")((
  entries: ReadonlyArray<Company>,
): Effect.Effect<void, DatabaseError | ConfigError, Database> => {
  if (entries.length === 0) {
    return Effect.void;
  }

  return dbQuery(async (db) => {
    const queries = entries.map((company) =>
      db.insert(companies).values(columns(company)).onConflictDoNothing(),
    );
    const [first, ...rest] = queries;
    if (first !== undefined) {
      await db.batch([first, ...rest]);
    }
  }, "Could not add missing companies.");
});

/**
 * Stores found facts for claimed companies in a single D1 batch. One another
 * run took over, or that was edited since it was read, keeps what it has.
 */
const storeFactsBatchEffect = Effect.fn("companies.storeFactsBatch")(function* (
  items: ReadonlyArray<{ claim: JobClaim; company: CompanyRecord; facts: FoundFacts }>,
): Effect.fn.Return<void, DatabaseError | ConfigError, Database> {
  if (items.length === 0) {
    return;
  }

  const now = yield* Clock.currentTimeMillis;

  yield* dbQuery(async (db) => {
    const [first, ...rest] = items.map(({ claim, company, facts }) =>
      db
        .update(companies)
        .set({ ...facts, checkedAt: new Date(now) })
        .where(
          and(
            eq(companies.id, company.id),
            eq(companies.updatedAt, new Date(company.updatedAt)),
            owned(claim, claim.entity),
          ),
        ),
    );
    if (first !== undefined) {
      const claims = items.map(({ claim }) => claim);
      await db.batch([first, ...rest, markDone(db, claims, now)]);
    }
  }, "Could not save company facts.");
});

const deleteCompanyEffect = Effect.fn("companies.deleteCompany")(function* (
  id: string,
): Effect.fn.Return<void, NotFoundError | DatabaseError | ConfigError, Database> {
  const deleted = yield* dbQuery(
    (db) => db.delete(companies).where(eq(companies.id, id)).returning({ id: companies.id }),
    "Could not delete company.",
  );

  if (deleted.length === 0) {
    return yield* notFound(id);
  }

  return undefined;
});

export {
  createCompaniesBatchEffect,
  createCompanyEffect,
  deleteCompanyEffect,
  findCompanyEffect,
  listCompaniesEffect,
  requireCompanyEffect,
  saveCompanyEffect,
  startCompanyEffect,
  storeFactsBatchEffect,
};
export type { FoundFacts };
