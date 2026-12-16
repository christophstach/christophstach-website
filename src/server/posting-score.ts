import "server-only";
import type { Ai } from "@cloudflare/workers-types";
import { Clock, Duration, Effect, Schema } from "effect";
import { and, desc, eq, isNotNull, isNull, lt, ne, notInArray, or } from "drizzle-orm";
import { getRequestEvent } from "@solidjs/web";
import { env } from "virtual:solid-env/server";
import { applications, jobPostings } from "../../server/db/schema";
import type { CompanyRecord } from "../data/companies";
import type { CvContent, TimelineEntry } from "../data/cv";
import type { JobPosting } from "../data/postings";
import { SALARY_SYMBOLS, WORKPLACE_LABELS } from "../data/postings";
import { companiesByKey, companyFacts } from "../lib/company";
import { companyKey } from "../lib/posting";
import { fillAdTextsQuietlyEffect } from "./ad-texts";
import { getBindings } from "./bindings";
import { listCompaniesEffect } from "./companies";
import { loadCvContentEffect } from "./cv-content";
import { listCvsEffect } from "./cvs";
import {
  AiScoringError,
  type ConfigError,
  type Database,
  type DatabaseError,
  dbQuery,
  decodeJsonEffect,
  decodeUnknownEffect,
  runServerEffect,
} from "./effect";
import { loadJobSearchEffect } from "./job-search";
import { requirePostingEffect } from "./postings";

// Scores how well each posting fits using Cloudflare Workers AI (env.AI):
// the CV content and the desk's search notes against the ad. Runs inside the
// Cloudflare Workers AI free tier (10,000 Neurons/day, hard-capped on the Free
// plan with no overage charges); the scheduled job picks up remaining postings
// the next day.

/** Default Cloudflare Workers AI model with JSON schema structured output support. */
const DEFAULT_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

/** An ad's text beyond this adds little and increases neuron usage. */
const DESCRIPTION_CHARS = 12_000;

/** One call never runs longer. */
const CALL_TIMEOUT_MS = 45_000;

/** Leave enough time before the deadline to complete one Workers AI call. */
const MIN_CALL_MS = 20_000;

/** What the model answers; lenient on purpose, cleaned up in toScore. */
const answerSchema = Schema.Struct({
  score: Schema.Finite,
  reasons: Schema.Array(Schema.String),
  concerns: Schema.Array(Schema.String),
  cvId: Schema.String,
});

type Answer = Schema.Schema.Type<typeof answerSchema>;

const ANSWER_JSON_SCHEMA = {
  type: "object",
  properties: {
    score: { type: "number" },
    reasons: { type: "array", items: { type: "string" } },
    concerns: { type: "array", items: { type: "string" } },
    cvId: { type: "string" },
  },
  required: ["score", "reasons", "concerns", "cvId"],
  additionalProperties: false,
} as const;

const responseFieldSchema = Schema.Struct({
  response: Schema.Unknown,
});

const openAiChoicesSchema = Schema.Struct({
  choices: Schema.Array(
    Schema.Struct({
      message: Schema.Struct({
        content: Schema.Unknown,
      }),
    }),
  ),
});

interface ScoreRun {
  model: string;
  /** Posting ids scored in this run. */
  scored: string[];
  /** Why the run stopped early, or why it didn't run; empty if it didn't. */
  error: string;
  /** Postings still to score, for the next run. */
  left: number;
}

interface Brief {
  readonly context: string;
  readonly cvIds: ReadonlySet<string>;
  readonly companies: ReadonlyMap<string, CompanyRecord>;
  readonly notesAt: string;
}

function scoreModel(): string {
  return env.JOB_SCORE_MODEL ?? DEFAULT_MODEL;
}

/** Why a run failed, in plain words. */
function failure(error: unknown): string {
  if (!(error instanceof Error)) {
    return "Scoring failed.";
  }

  // oxlint-disable-next-line no-control-regex -- strips ANSI colour codes
  return error.message.replaceAll(/\u001b\[\d+m/gu, "");
}

function extractRawAnswer(raw: unknown): unknown {
  const fromResponse = Schema.decodeUnknownOption(responseFieldSchema)(raw);
  if (fromResponse._tag === "Some") {
    return fromResponse.value.response;
  }

  const fromChoices = Schema.decodeUnknownOption(openAiChoicesSchema)(raw);
  if (fromChoices._tag === "Some") {
    return fromChoices.value.choices[0]?.message.content;
  }

  return raw;
}

/** Decodes Workers AI output (parsed JSON object, JSON string, or choices message). */
function parseWorkersAiAnswerEffect(raw: unknown): Effect.Effect<Answer, AiScoringError> {
  const candidate = extractRawAnswer(raw);
  const decoded =
    typeof candidate === "string"
      ? decodeJsonEffect(answerSchema, candidate.trim())
      : decodeUnknownEffect(answerSchema, candidate);

  return decoded.pipe(
    Effect.mapError(
      (cause) =>
        new AiScoringError({
          message: "Workers AI returned an unexpected score payload.",
          cause,
        }),
    ),
  );
}

function period(entry: TimelineEntry): string {
  return `${entry.from} – ${entry.to ?? "today"}`;
}

function entryText(entry: TimelineEntry): string {
  const lines = [
    `### ${entry.title}, ${entry.organization} (${period(entry)}${entry.location === undefined ? "" : `, ${entry.location}`})`,
    ...(entry.tech === undefined || entry.tech.length === 0
      ? []
      : [`Tech: ${entry.tech.join(", ")}`]),
    ...Object.values(entry.bullets ?? {}).map((bullet) => `- ${bullet}`),
  ];

  return lines.join("\n");
}

/** The CV content as plain text: everything any CV could pick. */
function contentText(content: CvContent): string {
  return [
    `Name: ${content.profile.name}. Role: ${content.profile.role}. Based in ${content.profile.location}.`,
    "## Experience",
    ...content.experience.map(entryText),
    "## Education",
    ...content.education.map(entryText),
    "## Skills",
    ...content.skills.map((group) => `- ${group.title}: ${group.items.join(", ")}`),
    "## Projects",
    ...content.projects.map(
      (project) => `- ${project.title}: ${project.description} (${project.tech.join(", ")})`,
    ),
  ].join("\n");
}

function salaryText(posting: JobPosting): string {
  if (posting.salaryCurrency === "" || (posting.salaryMin === null && posting.salaryMax === null)) {
    return "not stated";
  }

  const symbol = SALARY_SYMBOLS[posting.salaryCurrency];
  const range = [posting.salaryMin, posting.salaryMax]
    .filter((value) => value !== null)
    .map((value) => `${symbol}${value.toLocaleString("en")}`)
    .join(" – ");

  return `${range} a year`;
}

function postingText(posting: JobPosting, company: string): string {
  const description = posting.description.trim();

  return [
    `Title: ${posting.title}`,
    `Company: ${posting.company}${company === "" ? "" : ` (${company})`}`,
    `Location: ${posting.location || "not stated"}`,
    `Workplace: ${posting.workplace === "" ? "not stated" : WORKPLACE_LABELS[posting.workplace]}`,
    `Salary: ${salaryText(posting)}`,
    "",
    description === ""
      ? "The ad's text isn't available: judge by the title, company and location, and keep the score near the middle unless they clearly fit or clearly don't."
      : description.slice(0, DESCRIPTION_CHARS),
  ].join("\n");
}

const INSTRUCTIONS = `You judge how well a job ad fits one person, for their private job search.
You get their CV content (everything they could put on a CV), their own notes on what they look for, the CVs they keep for different kinds of jobs, and the ad.

Score 0–100 how worthwhile it is for them to apply:
- 85–100: a strong match on role, level, stack and their notes; apply first.
- 65–84: a good match with a gap or two.
- 40–64: possible, but a stretch or a poor fit with their notes.
- 0–39: the wrong role, level, place or terms; their notes rule out what the ad states.
Their notes outweigh the CV where they say what they want or don't want.
Judge only what the ad and the CV state. Don't guess facts about the company.

Answer in English as JSON matching the schema:
- score: integer from 0 to 100.
- reasons: up to 3 short lines (at most 12 words each) on why it fits, the strongest first.
- concerns: up to 3 short lines on what speaks against it; empty array if nothing does.
- cvId: the id of the CV that suits this job best, exactly as listed; empty string if none is listed.`;

/** Up to three non-empty lines. */
function cleanLines(items: readonly string[]): string[] {
  return items
    .map((item) => item.trim())
    .filter((item) => item !== "")
    .slice(0, 3);
}

function toScore(answer: Answer, cvIds: ReadonlySet<string>) {
  return {
    score: Math.min(100, Math.max(0, Math.round(answer.score))),
    reasons: cleanLines(answer.reasons),
    concerns: cleanLines(answer.concerns),
    cvId: cvIds.has(answer.cvId) ? answer.cvId : "",
  };
}

/** What every posting is scored against; read once per run. */
function loadBriefEffect(): Effect.Effect<Brief, DatabaseError | ConfigError, Database> {
  return Effect.gen(function* () {
    const [content, { cvs }, search, companies] = yield* Effect.all(
      [loadCvContentEffect(), listCvsEffect(), loadJobSearchEffect(), listCompaniesEffect()],
      { concurrency: "unbounded" },
    );
    const cvList = cvs
      .map(
        (cv) =>
          `- ${cv.id}: ${cv.label}. ${[cv.role, cv.summary, cv.note].filter(Boolean).join(" ")}`,
      )
      .join("\n");

    return {
      context: [
        "# CV content",
        contentText(content),
        "# What they look for (their own notes)",
        search.notes.trim() || "No notes; judge by the CV.",
        "# Their CVs",
        cvList || "None.",
      ].join("\n\n"),
      cvIds: new Set(cvs.map((cv) => cv.id)),
      companies: companiesByKey(companies),
      notesAt: search.updatedAt,
    };
  });
}

function scoreOneEffect(
  brief: Brief,
  posting: JobPosting,
  ai: Ai,
  model: string,
  timeout: number,
): Effect.Effect<void, AiScoringError | DatabaseError | ConfigError, Database> {
  return Effect.gen(function* () {
    const company = brief.companies.get(companyKey(posting.company));
    const raw = yield* Effect.tryPromise({
      try: () =>
        ai.run(model, {
          messages: [
            { role: "system", content: INSTRUCTIONS },
            {
              role: "user",
              content: `${brief.context}\n\n# The job ad\n\n${postingText(posting, company === undefined ? "" : companyFacts(company))}`,
            },
          ],
          response_format: {
            type: "json_schema",
            json_schema: ANSWER_JSON_SCHEMA,
          },
          max_tokens: 512,
        }),
      catch: (cause) =>
        new AiScoringError({
          message: failure(cause),
          cause,
        }),
    }).pipe(
      Effect.timeoutOrElse({
        duration: Duration.millis(timeout),
        orElse: () => Effect.fail(new AiScoringError({ message: "Scoring timed out." })),
      }),
    );
    const output = yield* parseWorkersAiAnswerEffect(raw);
    const score = toScore(output, brief.cvIds);

    yield* dbQuery(
      (db) =>
        db
          .update(jobPostings)
          .set({
            score: score.score,
            scoreReasons: score.reasons,
            scoreConcerns: score.concerns,
            scoreCvId: score.cvId,
            scoreModel: model,
            scoredAt: new Date(),
          })
          .where(eq(jobPostings.id, posting.id)),
      "Could not save posting score.",
    );
  });
}

/**
 * The postings due for a score, newest first: not dismissed, not applied to,
 * and unscored or scored before the search notes last changed. With ids,
 * those, also if scored.
 */
function dueIdsEffect(
  notesAt: string,
  ids: readonly string[] | undefined,
): Effect.Effect<readonly string[], DatabaseError | ConfigError, Database> {
  if (ids !== undefined) {
    return Effect.succeed(ids);
  }

  return dbQuery(async (db) => {
    const applied = db
      .select({ postingId: applications.postingId })
      .from(applications)
      .where(isNotNull(applications.postingId));
    const stale =
      notesAt === ""
        ? isNull(jobPostings.scoredAt)
        : or(isNull(jobPostings.scoredAt), lt(jobPostings.scoredAt, new Date(notesAt)));
    const rows = await db
      .select({ id: jobPostings.id })
      .from(jobPostings)
      .where(and(ne(jobPostings.status, "dismissed"), stale, notInArray(jobPostings.id, applied)))
      // Unscored first, then the stale ones; newest first within each.
      .orderBy(
        desc(isNull(jobPostings.scoredAt)),
        desc(jobPostings.createdAt),
        desc(jobPostings.id),
      );

    return rows.map((row) => row.id);
  }, "Could not load postings due for scoring.");
}

/**
 * Scores postings one at a time until the deadline: the ones due, or the
 * given ones. Stops at the first failure: the next would most likely fail
 * the same way (e.g. daily free-tier neuron quota exhausted).
 */
function scorePostingsEffect({
  deadline,
  ids,
}: {
  deadline: number;
  ids?: string[] | undefined;
}): Effect.Effect<ScoreRun, never, Database> {
  return Effect.gen(function* () {
    const model = scoreModel();
    const run: ScoreRun = { model, scored: [], error: "", left: 0 };

    const execute = Effect.gen(function* () {
      const { AI: ai } = yield* Effect.tryPromise({
        try: getBindings,
        catch: (cause) =>
          new AiScoringError({
            message: "Could not access Cloudflare Workers AI binding.",
            cause,
          }),
      });

      if (ai === undefined) {
        run.error = "Cloudflare Workers AI binding (AI) is not available in this environment.";

        return;
      }

      const brief = yield* loadBriefEffect();
      const due = yield* dueIdsEffect(brief.notesAt, ids);

      run.left = due.length;

      yield* Effect.forEach(
        due,
        (id) =>
          Effect.gen(function* () {
            const now = yield* Clock.currentTimeMillis;
            const remaining = deadline - now;

            if (remaining < MIN_CALL_MS) {
              return;
            }

            const posting = yield* requirePostingEffect(id);

            yield* scoreOneEffect(brief, posting, ai, model, Math.min(CALL_TIMEOUT_MS, remaining));
            run.scored.push(id);
            run.left -= 1;
          }),
        { concurrency: 1, discard: true },
      );
    });

    yield* execute.pipe(
      Effect.catch((error) =>
        Effect.sync(() => {
          run.error = error.message;
        }),
      ),
    );

    return run;
  });
}

/**
 * Scores postings one at a time until the deadline: the ones due, or the
 * given ones. Stops at the first failure: the next would most likely fail
 * the same way (e.g. daily free-tier neuron quota exhausted).
 */
async function scorePostings(options: {
  deadline: number;
  ids?: string[] | undefined;
}): Promise<ScoreRun> {
  return runServerEffect(scorePostingsEffect(options));
}

/** A request with waitUntil can keep its function running after the response. */
interface Lingering {
  waitUntil: (promise: Promise<unknown>) => void;
}

function canLinger(request: Request): request is Request & Lingering {
  return "waitUntil" in request && typeof request.waitUntil === "function";
}

/** Keep each scoring run within the scheduled HTTP timeout. */
const FUNCTION_MS = 55_000;

function textThenScoreEffect(
  ids: string[],
  deadline: number,
): Effect.Effect<void, never, Database> {
  return Effect.gen(function* () {
    // The search leaves the score one call's time.
    yield* fillAdTextsQuietlyEffect({ deadline: deadline - MIN_CALL_MS - 5000, ids });
    // scorePostingsEffect never fails: a failure only ends the run.
    yield* scorePostingsEffect({ deadline, ids });
  });
}

/**
 * Scores postings that just came in, so a new posting needn't wait for the
 * scheduled job: first their ad's text from the company's board where they
 * came without one, then the score. Where the platform lets the function run
 * on after the response (waitUntil), that happens in the background;
 * elsewhere the caller waits. `started` is when the request began: all of it
 * ends inside the function's time. What doesn't fit the time or the day's
 * neurons stays due for the scheduled job.
 */
function scoreSoonEffect(
  ids: string[],
  { started, request }: { started: number; request?: Request | undefined },
): Effect.Effect<void, never, Database> {
  if (ids.length === 0) {
    return Effect.void;
  }

  const deadline = started + FUNCTION_MS;
  const from = request ?? getRequestEvent()?.request;

  if (from !== undefined && canLinger(from)) {
    return Effect.sync(() => {
      from.waitUntil(runServerEffect(textThenScoreEffect(ids, deadline)));
    });
  }

  return textThenScoreEffect(ids, deadline);
}

/**
 * Scores postings that just came in, so a new posting needn't wait for the
 * scheduled job: first their ad's text from the company's board where they
 * came without one, then the score. Where the platform lets the function run
 * on after the response (waitUntil), that happens in the background;
 * elsewhere the caller waits. `started` is when the request began: all of it
 * ends inside the function's time. What doesn't fit the time or the day's
 * neurons stays due for the scheduled job.
 */
async function scoreSoon(
  ids: string[],
  options: { started: number; request?: Request | undefined },
): Promise<void> {
  return runServerEffect(scoreSoonEffect(ids, options));
}

export {
  loadBriefEffect,
  parseWorkersAiAnswerEffect,
  scoreModel,
  scoreOneEffect,
  scorePostings,
  scorePostingsEffect,
  scoreSoon,
  scoreSoonEffect,
};
export type { Brief, ScoreRun };
