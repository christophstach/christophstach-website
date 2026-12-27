import { errorOf } from "@christophstach/contracts/telemetry/fields";
import { explain } from "@christophstach/contracts/telemetry/tracer";
import { Clock, Effect, Result } from "effect";
import { type JobTrouble, reconcileJobsEffect } from "../background-jobs.ts";
import { fillAdTextsEffect } from "../enrichment/ad-texts.ts";
import type { AdTextRun } from "../enrichment/ad-texts.ts";
import { runDueCollectorsEffect } from "../collectors/collector-store.ts";
import type { DueRun } from "../collectors/collector-store.ts";
import { checkCompaniesEffect } from "../enrichment/company-check.ts";
import type { CompanyCheckRun } from "../enrichment/company-check.ts";
import { listCoverLettersEffect } from "../applications/cover-letters.ts";
import { listCvsEffect } from "../cv/cvs.ts";
import { storedPagesEffect } from "../print/cv-pages.ts";
import { letterPagesEffect } from "../applications/letter-pages.ts";
import {
  type AppError,
  type ConfigError,
  type DatabaseError,
  NotFoundError,
  UnauthorizedError,
} from "../effect/errors.ts";
import type { AppServices } from "../effect/services.ts";
import { scorePostingsEffect } from "../enrichment/posting-score.ts";
import type { ScoreRun } from "../enrichment/posting-score.ts";
import { serverSessionCookieEffect } from "../auth/session.ts";
import { timingSafeEqual } from "node:crypto";
import { env } from "../env.ts";

// The scheduled page check: reads the company job boards that are due (see
// collector-store.ts), describes the postings' new companies (see
// company-check.ts), finds the text of ads that came without one (see
// ad-texts.ts), scores the postings due for it (see posting-score.ts),
// then measures every CV and cover letter that
// has no page check on this build (all of them after a deploy, and any written
// straight to the database), without anyone opening the admin. The Cloudflare
// Cron Trigger calls it with CRON_SECRET; it is the one admin endpoint without a session.

/** Starts no further check after this long, so a run ends inside the job deadline. */
const BUDGET_MS = 40_000;

/** The Cloudflare Cron Trigger sends `Authorization: Bearer <CRON_SECRET>`. Unset, the endpoint doesn't exist. */
function requireCronEffect(
  request: Request,
): Effect.Effect<void, NotFoundError | UnauthorizedError> {
  return Effect.gen(function* () {
    const secret = env.CRON_SECRET;

    if (secret === undefined) {
      return yield* new NotFoundError({ message: "Not found." });
    }

    const encoder = new TextEncoder();
    const given = encoder.encode(request.headers.get("authorization") ?? "");
    const expected = encoder.encode(`Bearer ${secret}`);

    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      return yield* new UnauthorizedError({ message: "Unauthorized." });
    }

    return undefined;
  });
}

interface PageCheckRun {
  /** The job boards read in this run; see collector-store.ts. */
  collectors: DueRun;
  /** The companies described from free sources in this run; see company-check.ts. */
  companies: CompanyCheckRun;
  /** Ad texts found on company boards in this run; see ad-texts.ts. */
  texts: AdTextRun;
  /** The postings scored in this run; see posting-score.ts. */
  scores: ScoreRun;
  /** e.g. "cv/frontend", "letter/acme-frontend". */
  checked: string[];
  /** Another run has them, or just had. */
  skipped: string[];
  failed: { name: string; error: string }[];
  /** Out of time; the next run takes them. */
  left: string[];
  /** Background work that currently fails or needs someone to look, counted; no names. */
  trouble: JobTrouble[];
}

type Stage = "session" | "lists" | "boards" | "companies" | "texts" | "scores" | "trouble";

/** Says in the log which stage ended a run: its answer has our words for it, but nobody reads that. */
function inStage<A, E, R>(stage: Stage, work: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> {
  return Effect.tapCause(work, (cause) =>
    Effect.logError("Scheduled stage failed.", { stage, ...explain(errorOf(cause)) }),
  );
}

interface Job {
  name: string;
  run: () => Effect.Effect<unknown, AppError, AppServices>;
}

const runPageCheckJobEffect = Effect.fn("schedule.runPageCheckJob")(function* (
  request: Request,
): Effect.fn.Return<
  PageCheckRun,
  NotFoundError | UnauthorizedError | DatabaseError | ConfigError,
  AppServices
> {
  yield* requireCronEffect(request);

  const started = yield* Clock.currentTimeMillis;
  // Chrome prints admin pages, which need a session; the server seals one for
  // the admin's own account, and only Chrome gets it.
  const cookie = yield* inStage(
    "session",
    serverSessionCookieEffect(request, {
      githubId: env.ADMIN_GITHUB_USER_ID,
      login: "page-check",
      avatarUrl: "",
    }),
  );
  const chrome = new Request(request.url, { headers: { cookie } });
  const [{ cvs, primaryId }, letters] = yield* inStage(
    "lists",
    Effect.all([listCvsEffect(), listCoverLettersEffect()], { concurrency: "unbounded" }),
  );
  const jobs: Job[] = [
    ...cvs
      .filter((cv) => cv.pageFills.length === 0)
      .map((cv) => ({
        name: `cv/${cv.id}`,
        run: () => storedPagesEffect(chrome, cv, primaryId, { readAt: started }),
      })),
    ...letters
      .filter((letter) => letter.pageFills.length === 0)
      .map((letter) => ({
        name: `letter/${letter.id}`,
        run: () => letterPagesEffect(chrome, letter.id, { readAt: started }),
      })),
  ];
  // Job boards first, then the companies of what they found: both quick, and
  // the pages get what time is left.
  const boards = yield* inStage("boards", runDueCollectorsEffect({ deadline: started + 10_000 }));
  const companies = yield* inStage(
    "companies",
    checkCompaniesEffect({ deadline: started + 22_000 }),
  );
  // The text of ads that came without one, so the scores read it.
  const texts = yield* inStage("texts", fillAdTextsEffect({ deadline: started + 28_000 }));
  // Then scores for what came in, while no page waits for Chrome: a call
  // takes 10–20 s, and the function ends after 60 s.
  const scores = yield* inStage(
    "scores",
    scorePostingsEffect({ deadline: started + (jobs.length === 0 ? 55_000 : 30_000) }),
  );
  const result: PageCheckRun = {
    collectors: boards,
    companies,
    texts,
    scores,
    checked: [],
    skipped: [],
    failed: [],
    left: [],
    trouble: [],
  };

  // One at a time on purpose: each check renders a PDF with Chrome.
  yield* Effect.forEach(
    jobs,
    (job) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;

        if (now - started > BUDGET_MS) {
          result.left.push(job.name);

          return;
        }

        const outcome = yield* Effect.result(job.run());

        if (Result.isSuccess(outcome)) {
          (outcome.success === undefined ? result.skipped : result.checked).push(job.name);
        } else {
          yield* Effect.logWarning("Page check failed.", explain(outcome.failure));
          result.failed.push({
            name: job.name,
            error: outcome.failure.message,
          });
        }
      }),
    { concurrency: 1, discard: true },
  );

  // Last, so it counts this run too.
  result.trouble = yield* inStage("trouble", reconcileJobsEffect());

  return result;
});

export { requireCronEffect, runPageCheckJobEffect };
export type { PageCheckRun };
