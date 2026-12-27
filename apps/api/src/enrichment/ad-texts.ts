import { Clock, Duration, Effect, Option, Result } from "effect";
import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { jobPostings } from "../../server/db/schema.ts";
import { ATS_PROVIDERS } from "@christophstach/contracts/data/postings";
import type { AtsProvider } from "@christophstach/contracts/data/postings";
import {
  type JobClaim,
  claimJobsEffect,
  failJobsEffect,
  markDone,
  owned,
  revisionOf,
  waitingJobsEffect,
} from "../background-jobs.ts";
import { BOARD_NAME } from "@christophstach/contracts/lib/ats-board";
import { companiesByKey } from "@christophstach/contracts/lib/company";
import { companyKey, titleKey } from "@christophstach/contracts/lib/posting";
import { readBoardEffect } from "../collectors/index.ts";
import type { FoundPosting } from "../collectors/types.ts";
import { listCompaniesEffect } from "../companies/companies.ts";
import { type Database, dbQuery } from "../effect/db.ts";
import type { ConfigError, DatabaseError } from "../effect/errors.ts";

// The text of ads that came without one. LinkedIn's alert mails carry only a
// job's title, company and place, and the admin never fetches LinkedIn. Many
// companies, startups above all, post the same job on their own board at
// Greenhouse, Lever, Ashby or Personio, which the admin reads anyway: the
// board's name is guessed from the company's name and website, and a job
// with the same title lends its text. A posting is searched for once; a
// found text makes its score stale, so the model reads it.

/** Board names tried per company; each is tried at every provider. */
const MAX_NAMES = 4;

/** At most this many companies per run (2 * 4 names * 4 providers = 32 fetches <= 50 Workers free-tier subrequests). */
const MAX_COMPANIES_PER_RUN = 2;

/** Parallel ATS board probes per company. */
const PROBE_CONCURRENCY = 4;

/** Searches of a posting while its company's boards don't all answer; the last one counts. */
const MAX_ATTEMPTS = 3;

/** A company is only started with this much time left; a board read takes a few seconds. */
const MIN_COMPANY_MS = 5000;

interface AdTextRun {
  /** Postings searched for in this run. */
  checked: number;
  /** Postings whose text was found. */
  filled: string[];
  /** Postings still to search, for the next run. */
  left: number;
}

type Waiting = Pick<
  typeof jobPostings.$inferSelect,
  "id" | "company" | "title" | "location" | "workplace"
>;

/** The first label of a website's host, e.g. "acme" for https://www.acme.io; empty if none. */
function hostName(website: string): string {
  const address = website.trim();

  if (address === "") {
    return "";
  }

  try {
    const { hostname } = new URL(address.includes("://") ? address : `https://${address}`);

    return hostname.replace(/^www\./u, "").split(".")[0] ?? "";
  } catch {
    return "";
  }
}

/**
 * The names a company's board may have: its name run together ("acmelabs"),
 * hyphenated ("acme-labs"), its first word if that is long enough to be its
 * own, and its website's name.
 */
function boardNames(company: string, website: string): string[] {
  const parts = companyKey(company)
    .split(" ")
    .filter((part) => part !== "");
  const first = parts[0] ?? "";
  const names = [
    parts.join(""),
    parts.join("-"),
    ...(parts.length > 1 && first.length >= 4 ? [first] : []),
    hostName(website).toLowerCase(),
  ];

  return [...new Set(names)]
    .filter((name) => name !== "" && BOARD_NAME.test(name))
    .slice(0, MAX_NAMES);
}

/** Whether two titles name the same job: the same words, or one nearly all of the other. */
function sameTitle(a: string, b: string): boolean {
  const one = titleKey(a);
  const other = titleKey(b);

  if (one === "" || other === "") {
    return false;
  }

  if (one === other) {
    return true;
  }

  const [shorter, longer] = one.length < other.length ? [one, other] : [other, one];

  return longer.includes(shorter) && shorter.length / longer.length >= 0.8;
}

/** Whether two places share a word, e.g. "Berlin, Germany" and "Berlin". */
function samePlace(a: string, b: string): boolean {
  const words = new Set(titleKey(a).split(" "));

  return titleKey(b)
    .split(" ")
    .some((word) => word.length > 2 && words.has(word));
}

/** The job a board lists under the posting's title, in its place where several match. */
function matchingJob(posting: Waiting, jobs: readonly FoundPosting[]): FoundPosting | undefined {
  const matches = jobs.filter(
    (job) => job.description !== "" && sameTitle(job.title, posting.title),
  );

  return matches.find((job) => samePlace(job.location, posting.location)) ?? matches[0];
}

interface BoardJobs {
  jobs: FoundPosting[];
  /** Whether a board was cut short by the deadline or a passing problem: it may list the job. */
  cut: boolean;
}

/**
 * Every job on the boards the company may have, read with bounded concurrency.
 * A board that doesn't exist or fails adds nothing. None is read twice in a
 * run: the names are guesses, and the reads count against the Worker's subrequests.
 */
const boardJobsEffect = Effect.fn("adTexts.boardJobs")((
  company: string,
  website: string,
  boardDeadline: number,
): Effect.Effect<BoardJobs> => {
  const targets = boardNames(company, website).flatMap((board) =>
    ATS_PROVIDERS.map((provider: AtsProvider) => ({ provider, board })),
  );

  return Effect.forEach(
    targets,
    ({ provider, board }) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const remaining = boardDeadline - now;

        if (remaining <= 0) {
          return { jobs: [], cut: true };
        }

        const timed = yield* readBoardEffect({
          provider,
          board,
          company,
          titleIncludes: [],
          titleExcludes: [],
          locations: [],
        }).pipe(Effect.result, Effect.timeoutOption(Duration.millis(remaining)));

        if (Option.isNone(timed)) {
          return { jobs: [], cut: true };
        }

        const read = timed.value;

        return Result.isSuccess(read)
          ? { jobs: read.success, cut: false }
          : {
              jobs: [],
              cut: read.failure._tag === "ExternalFetchError" && read.failure.transient === true,
            };
      }),
    { concurrency: PROBE_CONCURRENCY },
  ).pipe(
    Effect.map((reads) => ({
      jobs: reads.flatMap((read) => read.jobs),
      cut: reads.some((read) => read.cut),
    })),
  );
});

/** The postings without text whose company's boards weren't searched yet, newest first. */
const waitingPostingsEffect = Effect.fn("adTexts.waitingPostings")((
  ids: string[] | undefined,
): Effect.Effect<Waiting[], DatabaseError | ConfigError, Database> => {
  return dbQuery(
    (db) =>
      db
        .select({
          id: jobPostings.id,
          company: jobPostings.company,
          title: jobPostings.title,
          location: jobPostings.location,
          workplace: jobPostings.workplace,
        })
        .from(jobPostings)
        .where(
          and(
            eq(jobPostings.description, ""),
            isNull(jobPostings.adTextCheckedAt),
            ne(jobPostings.status, "dismissed"),
            ids === undefined
              ? undefined
              : sql`${jobPostings.id} in (select value from json_each(${JSON.stringify(ids)}))`,
          ),
        )
        .orderBy(desc(jobPostings.createdAt), desc(jobPostings.id)),
    "Could not load postings waiting for ad text.",
  );
});

interface Searched {
  claim: JobClaim;
  posting: Waiting;
  job: FoundPosting | undefined;
}

/**
 * Stores found texts (or notes none was found) in a single D1 batch. A posting
 * another run took over, or that got a text meanwhile, stays as it is.
 */
const storeBatchEffect = Effect.fn("adTexts.storeBatch")(function* (
  updates: readonly Searched[],
): Effect.fn.Return<void, DatabaseError | ConfigError, Database> {
  if (updates.length === 0) {
    return;
  }

  const at = yield* Clock.currentTimeMillis;
  const now = new Date(at);

  yield* dbQuery(async (db) => {
    const queries = updates.map(({ claim, posting, job }) =>
      db
        .update(jobPostings)
        .set(
          job === undefined
            ? { adTextCheckedAt: now }
            : {
                adTextCheckedAt: now,
                description: job.description,
                adTextUrl: job.url,
                // The board may say what the mail didn't.
                workplace: posting.workplace === "" ? job.workplace : posting.workplace,
                // Read again with the text.
                score: null,
                scoredAt: null,
                updatedAt: now,
              },
        )
        .where(
          and(
            eq(jobPostings.id, posting.id),
            eq(jobPostings.description, ""),
            owned(claim, claim.entity),
          ),
        ),
    );
    const [first, ...rest] = queries;
    if (first !== undefined) {
      const claims = updates.map(({ claim }) => claim);
      await db.batch([first, ...rest, markDone(db, claims, at)]);
    }
  }, "Could not save job posting ad texts.");
});

/**
 * Searches the company boards for the text of postings that have none, one
 * company at a time until the deadline: the ones waiting, or the given ones.
 */
const fillAdTextsEffect = Effect.fn("adTexts.fillAdTexts")(function* ({
  deadline,
  ids,
}: {
  deadline: number;
  ids?: string[];
}): Effect.fn.Return<AdTextRun, DatabaseError | ConfigError, Database> {
  const run: AdTextRun = { checked: 0, filled: [], left: 0 };

  if (ids?.length === 0) {
    return run;
  }

  const readAt = yield* Clock.currentTimeMillis;
  const waiting = yield* waitingPostingsEffect(ids);

  run.left = waiting.length;

  if (waiting.length === 0) {
    return run;
  }

  const known = companiesByKey(yield* listCompaniesEffect());
  const isWaiting = yield* waitingJobsEffect("ad-text");
  const work = waiting
    .map((posting) => {
      const key = companyKey(posting.company);
      const website = known.get(key)?.website ?? "";

      return {
        posting,
        key,
        website,
        entity: posting.id,
        revision: revisionOf(posting.company, posting.title, posting.location, website),
      };
    })
    .filter(({ entity, revision }) => !isWaiting(entity, revision));
  const byCompany = Map.groupBy(work, ({ key }) => key);

  // One company at a time (capped for free-tier subrequests): the deadline is checked before each.
  yield* Effect.forEach(
    [...byCompany].slice(0, MAX_COMPANIES_PER_RUN),
    ([key, items]) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const remaining = deadline - now;

        if (remaining < MIN_COMPANY_MS) {
          return;
        }

        const claims = new Map(
          (yield* claimJobsEffect(
            "ad-text",
            items.map(({ entity, revision }) => ({ entity, revision })),
            { readAt },
          )).map((claim) => [claim.entity, claim]),
        );
        const claimed = items.flatMap(({ posting, website }) => {
          const claim = claims.get(posting.id);

          return claim === undefined ? [] : [{ claim, posting, website }];
        });
        const [first] = claimed;

        if (first === undefined) {
          return;
        }

        const { jobs, cut } =
          key === ""
            ? { jobs: [], cut: false }
            : yield* boardJobsEffect(first.posting.company, first.website, deadline - 1000);
        const searched = claimed.map(({ claim, posting }) => ({
          claim,
          posting,
          job: matchingJob(posting, jobs),
        }));
        // Not found, but not every board answered: a later run looks again, a few times.
        const again = searched.filter(
          ({ claim, job }) => cut && job === undefined && claim.attempts < MAX_ATTEMPTS,
        );
        const updates = searched.filter((item) => !again.includes(item));

        yield* storeBatchEffect(updates);
        yield* failJobsEffect(
          again.map(({ claim }) => claim),
          { code: "upstream" },
        );

        for (const { posting, job } of updates) {
          run.checked += 1;
          run.left -= 1;

          if (job !== undefined) {
            run.filled.push(posting.id);
          }
        }
      }),
    { concurrency: 1, discard: true },
  );

  return run;
});

/** Searches without failing what called it; what wasn't searched stays waiting. */
const fillAdTextsQuietlyEffect = Effect.fn("adTexts.fillAdTextsQuietly")((options: {
  deadline: number;
  ids?: string[];
}): Effect.Effect<void, never, Database> => {
  return Effect.ignore(fillAdTextsEffect(options));
});

export { fillAdTextsEffect, fillAdTextsQuietlyEffect };
export type { AdTextRun };
