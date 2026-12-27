import { Clock, Effect, Result } from "effect";
import type { CompanyRecord, CompanySource } from "@christophstach/contracts/data/companies";
import type { JobPostingRecord } from "@christophstach/contracts/data/postings";
import { slugify } from "@christophstach/contracts/lib/cover-letter";
import { companyKey } from "@christophstach/contracts/lib/posting";
import {
  type JobClaim,
  claimJobsEffect,
  failJobsEffect,
  failureOf,
  revisionOf,
  waitingJobsEffect,
} from "../background-jobs.ts";
import {
  type FoundFacts,
  createCompaniesBatchEffect,
  listCompaniesEffect,
  storeFactsBatchEffect,
} from "../companies/companies.ts";
import { adFacts } from "./company-facts/ad-text.ts";
import { type WikidataFacts, wikidataFactsEffect } from "./company-facts/wikidata.ts";
import { type YcFacts, loadYcListEffect } from "./company-facts/yc.ts";
import type { Database } from "../effect/db.ts";
import { type ConfigError, type DatabaseError, ExternalFetchError } from "../effect/errors.ts";
import { listPostingsEffect } from "../postings/postings.ts";
import { retryTransientEffect } from "../retry.ts";

// Describes the postings' companies on its own, from free sources: the Y
// Combinator list, Wikidata and the ads' own text. Every company a posting
// names gets a row; a row is checked once, and again after a month. What the
// sources find only fills empty fields, so whatever was typed stays.

/** A company is checked again after this long: batches, owners and websites change. */
const RECHECK_MS = 30 * 24 * 60 * 60 * 1000;

/** At most this many companies a run; the next run takes the rest. */
const MAX_PER_RUN = 40;

/** A failed lookup is only repeated with this much time left. */
const MIN_LOOKUP_MS = 3000;

interface CompanyCheckRun {
  /** Company ids checked in this run. */
  checked: string[];
  /** Due, but out of time or over the limit; the next run takes them. */
  left: number;
  failed: string[];
}

interface CheckOptions {
  /** Starts no further lookup after this time (ms since the epoch). */
  deadline: number;
  /** Only these companies (by companyKey); all due ones if unset. */
  keys?: ReadonlySet<string>;
  /** Checks them even if they were checked lately. */
  force?: boolean;
}

/** Adds a company for every name the postings give that has none yet. */
const addMissingEffect = Effect.fn("companyCheck.addMissing")((
  postings: readonly JobPostingRecord[],
  stored: readonly CompanyRecord[],
): Effect.Effect<boolean, DatabaseError | ConfigError, Database> => {
  const known = new Set(stored.map((company) => companyKey(company.name)));
  const taken = new Set(stored.map((company) => company.id));
  const missing = new Map<string, string>();

  for (const posting of postings) {
    const key = companyKey(posting.company);

    if (key !== "" && !known.has(key) && !missing.has(key)) {
      missing.set(key, posting.company.trim());
    }
  }

  const entries: { id: string; name: string }[] = [];

  for (const name of missing.values()) {
    const slug = slugify(name) || "company";
    let id = slug;

    for (let number = 2; taken.has(id); number += 1) {
      id = `${slug}-${number}`;
    }

    taken.add(id);
    entries.push({ id, name });
  }

  return createCompaniesBatchEffect(
    entries.map(({ id, name }) => ({
      id,
      name,
      field: "",
      headquarters: "",
      funding: "",
      website: "",
      note: "",
    })),
  ).pipe(Effect.as(entries.length > 0));
});

/** Whether a company is due: never checked, checked long ago, or forced. */
function isDue(company: CompanyRecord, options: CheckOptions, now: number): boolean {
  if (options.keys !== undefined && !options.keys.has(companyKey(company.name))) {
    return false;
  }

  return (
    options.force === true ||
    company.checkedAt === "" ||
    now - Date.parse(company.checkedAt) > RECHECK_MS
  );
}

function firstFilled<T extends string>(...candidates: readonly (T | "" | undefined)[]): T | "" {
  for (const candidate of candidates) {
    if (candidate !== undefined && candidate !== "") {
      return candidate;
    }
  }
  return "";
}

/** What a check works on: the company as stored, and the ads it reads. */
function companyRevision(company: CompanyRecord, ads: readonly JobPostingRecord[]): string {
  return revisionOf(
    company.updatedAt,
    company.checkedAt,
    ads.map((posting) => [posting.id, posting.description]),
  );
}

/** What the sources found, over what the company has: typed fields stay. */
function merge(
  company: CompanyRecord,
  yc: YcFacts | undefined,
  wikidata: WikidataFacts | undefined,
  ads: readonly JobPostingRecord[],
): FoundFacts {
  const ad = adFacts(
    ads
      .filter((posting) => posting.description !== "")
      .map((posting) => ({ id: posting.id, text: posting.description })),
  );
  const batch = firstFilled(yc?.batch, ad.batch);
  const sources: CompanySource[] = [];

  if (yc !== undefined) {
    sources.push({ kind: "yc", url: yc.url, text: batch === "" ? "YC" : `YC ${batch}` });
  }

  if (ad.venture) {
    sources.push({ kind: "ad", url: ad.postingId, text: ad.evidence });
  }

  if (wikidata !== undefined) {
    sources.push({ kind: "wikidata", url: wikidata.url, text: "Wikidata" });
  }

  return {
    field: firstFilled(company.field, yc?.field, wikidata?.field),
    headquarters: firstFilled(company.headquarters, yc?.headquarters, wikidata?.headquarters),
    funding: firstFilled(company.funding, yc?.funding, ad.venture ? "vc" : "", wikidata?.funding),
    website: firstFilled(company.website, yc?.website, wikidata?.website),
    batch,
    sources,
  };
}

/**
 * Describes the due companies from the free sources, until the deadline.
 * Adds the companies postings name first. Never fails for a source that
 * fails: it reports it, and the next run tries again.
 */
const checkCompaniesEffect = Effect.fn("companyCheck.checkCompanies")(function* (
  options: CheckOptions,
): Effect.fn.Return<CompanyCheckRun, DatabaseError | ConfigError, Database> {
  const run: CompanyCheckRun = { checked: [], left: 0, failed: [] };
  const readAt = yield* Clock.currentTimeMillis;
  const [postings, initialStored] = yield* Effect.all(
    [listPostingsEffect(), listCompaniesEffect()],
    { concurrency: "unbounded" },
  );
  const addedMissing = yield* addMissingEffect(postings, initialStored);
  const stored = addedMissing ? yield* listCompaniesEffect() : initialStored;

  const now = yield* Clock.currentTimeMillis;
  const due = stored
    .filter((company) => isDue(company, options, now))
    // Never checked first, then the longest ago.
    .toSorted((one, other) => one.checkedAt.localeCompare(other.checkedAt));
  const postingsByKey = Map.groupBy(postings, (posting) => companyKey(posting.company));
  const isWaiting = options.force === true ? () => false : yield* waitingJobsEffect("company");
  const candidates = due
    .map((company) => ({
      company,
      entity: company.id,
      revision: companyRevision(company, postingsByKey.get(companyKey(company.name)) ?? []),
    }))
    .filter(({ entity, revision }) => !isWaiting(entity, revision))
    .slice(0, now < options.deadline ? MAX_PER_RUN : 0);

  run.left = due.length - candidates.length;

  const claims = new Map(
    (yield* claimJobsEffect(
      "company",
      candidates.map(({ entity, revision }) => ({ entity, revision })),
      { readAt, deliberate: options.force },
    )).map((claim) => [claim.entity, claim]),
  );
  // The others another run took a moment ago.
  const batch = candidates.flatMap(({ company }) => (claims.has(company.id) ? [company] : []));

  if (batch.length === 0) {
    return run;
  }

  const ycResult = yield* Effect.result(
    retryTransientEffect(loadYcListEffect(), {
      deadline: options.deadline,
      minMs: MIN_LOOKUP_MS,
      timedOut: () => new ExternalFetchError({ message: "The YC list timed out." }),
    }),
  );

  if (Result.isFailure(ycResult)) {
    run.failed.push(`yc: ${ycResult.failure.message}`);
    run.left += batch.length;
    yield* failJobsEffect([...claims.values()], failureOf(ycResult.failure, false, now));

    return run;
  }

  const yc = ycResult.success;

  // Wikidata only for the companies YC doesn't know: it rarely knows startups.
  const outsideYc = batch
    .map((company) => ({ key: companyKey(company.name), name: company.name }))
    .filter(({ key }) => !yc.has(key));
  const wikidataResult = yield* Effect.result(wikidataFactsEffect(outsideYc, options.deadline));
  let wikidata: ReadonlyMap<string, WikidataFacts | undefined> = new Map();

  if (Result.isSuccess(wikidataResult)) {
    wikidata = wikidataResult.success;
  } else {
    run.failed.push(`wikidata: ${wikidataResult.failure.message}`);
  }

  const updates: { claim: JobClaim; company: CompanyRecord; facts: FoundFacts }[] = [];
  const unsearched: JobClaim[] = [];

  for (const company of batch) {
    const claim = claims.get(company.id);

    if (claim === undefined) {
      continue;
    }

    const key = companyKey(company.name);
    const ycFacts = yc.get(key);

    // Not in YC and not searched on Wikidata (out of time, or it failed): next run.
    if (ycFacts === undefined && !wikidata.has(key)) {
      run.left += 1;
      unsearched.push(claim);
      continue;
    }

    updates.push({
      claim,
      company,
      facts: merge(company, ycFacts, wikidata.get(key), postingsByKey.get(key) ?? []),
    });
  }

  yield* storeFactsBatchEffect(updates);
  run.checked.push(...updates.map(({ company }) => company.id));
  yield* failJobsEffect(
    unsearched,
    Result.isFailure(wikidataResult)
      ? failureOf(wikidataResult.failure, false, yield* Clock.currentTimeMillis)
      : { code: "deferred" },
  );

  return run;
});

/**
 * Checks companies without failing what called it: a collector run, a saved
 * posting. A company that couldn't be checked stays due; the scheduled job
 * tries again and reports what failed.
 */
const checkCompaniesQuietlyEffect = Effect.fn("companyCheck.checkCompaniesQuietly")((
  options: CheckOptions,
): Effect.Effect<void, never, Database> => {
  return Effect.ignore(checkCompaniesEffect(options));
});

export { checkCompaniesEffect, checkCompaniesQuietlyEffect };
export type { CheckOptions, CompanyCheckRun };
