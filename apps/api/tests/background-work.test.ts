import { Effect, Fiber, Layer, Logger } from "effect";
import { TestClock } from "effect/testing";
import { setImmediate } from "node:timers/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fillAdTextsEffect } from "../src/enrichment/ad-texts.ts";
import { runCollectorEffect, runDueCollectorsEffect } from "../src/collectors/collector-store.ts";
import { checkCompaniesEffect } from "../src/enrichment/company-check.ts";
import { AfterResponse, Deployment } from "../src/deployment.ts";
import { DatabaseLive } from "../src/effect/db.ts";
import type { AppServices } from "../src/effect/services.ts";
import { runPageCheckJobEffect } from "../src/schedule/page-check-job.ts";
import { scorePostingsEffect, scoreSoonEffect } from "../src/enrichment/posting-score.ts";
import { LocalD1, migratedDatabase } from "./fixtures/local-d1.ts";

interface Mocks {
  bindings: { DB?: unknown; AI?: unknown };
  render: (path: string) => Promise<void>;
  rendered: string[];
}

const mocks = vi.hoisted((): Mocks => ({
  bindings: {},
  render: async () => {},
  rendered: [],
}));
vi.mock("../src/bindings.ts", () => ({ getBindings: async () => mocks.bindings }));
vi.mock("../src/env.ts", () => ({
  env: { CRON_SECRET: "cron-secret-of-the-test", ADMIN_GITHUB_USER_ID: 1 },
}));
vi.mock("../src/auth/session.ts", async () => {
  const { Effect: E } = await import("effect");
  return { serverSessionCookieEffect: () => E.succeed("session=test") };
});
vi.mock("../src/print/cv-pdf.ts", async () => {
  const { Effect: E } = await import("effect");
  return {
    renderPdfEffect: (_request: Request, path: string) =>
      E.promise(async () => {
        mocks.rendered.push(path);
        await mocks.render(path);
        return new Uint8Array();
      }),
  };
});
vi.mock("../src/print/pdf-pages.ts", async () => {
  const { Effect: E } = await import("effect");
  return { points: () => 0, pageFillsEffect: () => E.succeed([{ fill: 0.5 }]) };
});

const START = Date.parse("2026-03-01T12:00:00Z");
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ANSWER = { response: { reasons: ["Fits"], concerns: [], score: 80, cvId: "" } };

const Services = Layer.merge(
  DatabaseLive,
  Layer.succeed(Deployment, { dev: false, webBuild: "web-build" }),
);

let sqlite = migratedDatabase();
let calls = 0;

beforeEach(() => {
  sqlite = migratedDatabase();
  mocks.bindings.DB = new LocalD1(sqlite);
  mocks.rendered = [];
  mocks.render = async () => {};
  calls = 0;
  vi.stubGlobal("fetch", async () => {
    throw new Error("Unexpected fetch.");
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** What the model does, call by call; the last one repeats. */
function model(...answers: (() => Promise<unknown>)[]) {
  mocks.bindings.AI = {
    run: async () => {
      const answer = answers[Math.min(calls, answers.length - 1)];
      calls += 1;
      return answer?.();
    },
  };
}

/** Runs from a time on, moving the clock on a second whenever nothing else is left to do. */
function run<A, E>(effect: Effect.Effect<A, E, AppServices>, at = START): Promise<A> {
  return Effect.runPromise(
    Effect.gen(function* () {
      yield* TestClock.setTime(at);
      const fiber = yield* Effect.forkChild(effect);
      while (fiber.pollUnsafe() === undefined) {
        for (let turn = 0; turn < 10; turn += 1) {
          yield* Effect.promise(() => setImmediate());
        }
        if (fiber.pollUnsafe() === undefined) {
          yield* TestClock.adjust(1000);
        }
      }

      return yield* Fiber.join(fiber);
    }).pipe(Effect.provide([TestClock.layer(), Services, Logger.layer([])])),
  );
}

function score(
  at: number,
  options: { ids?: string[]; deliberate?: boolean; budget?: number } = {},
) {
  const { budget = 55_000, ...rest } = options;

  return run(scorePostingsEffect({ deadline: at + budget, ...rest }), at);
}

function addPosting(id: string, description = "Text") {
  sqlite
    .prepare(
      `insert into job_postings(id,source,external_id,url,company,title,description,created_at)
       values (?,'web',?,'https://example.com','Acme','Engineer',?,?)`,
    )
    .run(id, id, description, START - MINUTE);
}

function posting(id = "one") {
  return sqlite.prepare("select * from job_postings where id=?").get(id);
}

function jobs(kind: string) {
  return sqlite
    .prepare(
      "select entity, status, error, attempts from background_jobs where kind=? order by entity",
    )
    .all(kind);
}

const request = new Request("https://example.com/api/admin/page-checks", {
  headers: { authorization: "Bearer cron-secret-of-the-test" },
});

function due(at = START) {
  return runDueCollectorsEffect({ deadline: at + 10_000 });
}

function fill(at: number) {
  return run(fillAdTextsEffect({ deadline: at + 28_000 }), at);
}

function checkAt(at: number) {
  return run(checkCompaniesEffect({ deadline: at + 20_000 }), at);
}

function check(at = START) {
  return run(runPageCheckJobEffect(request), at);
}

describe("scoring", () => {
  beforeEach(() => {
    addPosting("one");
  });

  it("scores a posting two triggers pick once, and skips it afterwards", async () => {
    model(async () => ANSWER);
    const options = { deadline: START + 55_000 };
    const runs = await run(
      Effect.all(
        [scorePostingsEffect(options), scorePostingsEffect({ ...options, ids: ["one"] })],
        {
          concurrency: "unbounded",
        },
      ),
    );

    expect(calls).toBe(1);
    expect(runs.flatMap((result) => result.scored)).toEqual(["one"]);
    expect(posting()?.score).toBe(80);
    await score(START + MINUTE);
    await score(START + MINUTE, { ids: ["one"] });
    expect(calls).toBe(1);
    // The admin's "Score again" is a new intent.
    expect((await score(START + MINUTE, { ids: ["one"], deliberate: true })).scored).toEqual([
      "one",
    ]);
    expect(calls).toBe(2);
  });

  it.each([
    ["notes", `insert into job_search(id,notes,updated_at) values (1,'New',${START + 500})`],
    ["ad", "update job_postings set description='New'"],
  ])("drops a score of old %s and scores the new", async (_name, change) => {
    model(
      async () => {
        sqlite.exec(change);
        return ANSWER;
      },
      async () => ({ response: { ...ANSWER.response, score: 40 } }),
    );

    expect((await score(START)).scored).toEqual([]);
    expect(posting()?.score).toBeNull();
    expect((await score(START + MINUTE)).scored).toEqual(["one"]);
    expect(posting()?.score).toBe(40);
  });

  it("stores the score and the outcome together, or holds the posting for the admin", async () => {
    model(async () => ANSWER);
    // The batch breaks after the score was written: its answer is lost, the call was made.
    sqlite.exec(`create trigger lose_done before update on background_jobs when new.status = 'done'
      begin select raise(abort, 'lost'); end`);
    expect((await score(START)).error).toBe("Could not save posting score.");
    expect(posting()?.score).toBeNull();
    expect(jobs("score")).toMatchObject([{ status: "uncertain", error: "internal" }]);

    sqlite.exec("drop trigger lose_done");
    await score(START + DAY);
    expect(calls).toBe(1);
    expect((await score(START + DAY, { deliberate: true })).scored).toEqual(["one"]);
    expect(jobs("score")).toMatchObject([{ status: "done", error: "" }]);
  });

  it("holds a posting whose call never answered, and goes on with the next run's others", async () => {
    model(
      () => new Promise(() => {}),
      async () => ANSWER,
    );
    const run1 = await score(START);
    expect(run1.error).toBe("Scoring timed out.");
    expect(jobs("score")).toMatchObject([{ status: "uncertain", error: "timeout" }]);

    addPosting("two");
    expect((await score(START + 15 * MINUTE)).scored).toEqual(["two"]);
    expect(calls).toBe(2);
    expect(posting("one")?.score).toBeNull();
  });

  it("records a call after the answer before the platform would cut it off", async () => {
    model(() => new Promise(() => {}));
    const after: Promise<unknown>[] = [];
    await run(
      scoreSoonEffect(["one"], { started: START }).pipe(
        Effect.provideService(AfterResponse, (work) => {
          after.push(work);
        }),
        Effect.andThen(Effect.promise(() => Promise.all(after))),
      ),
    );

    expect(after).toHaveLength(1);
    expect(jobs("score")).toMatchObject([{ status: "uncertain", error: "timeout" }]);
    // Cloudflare ends it after 30 s.
    expect(
      sqlite.prepare("select max(finished_at) as at from background_jobs").get()?.at,
    ).toBeLessThan(START + 30_000);
  });

  it("repeats a call the provider was too busy for, and records one result", async () => {
    model(
      async () => {
        throw new Error("3040: Capacity temporarily exceeded, please try again.");
      },
      async () => ANSWER,
    );

    expect((await score(START)).scored).toEqual(["one"]);
    expect(calls).toBe(2);
    expect(jobs("score")).toMatchObject([{ status: "done", attempts: 1 }]);
  });

  it("stops at an exhausted quota until the next day", async () => {
    addPosting("two");
    model(
      async () => {
        throw new Error("4006: you have used up your daily free allocation of 10,000 neurons");
      },
      async () => ANSWER,
    );

    expect(await score(START)).toMatchObject({ scored: [], left: 2 });
    expect(calls).toBe(1);
    expect(jobs("score")).toMatchObject([{ status: "failed", error: "quota" }]);
    await score(START + 15 * MINUTE);
    await score(START + 11 * 60 * MINUTE);
    expect(calls).toBe(1);
    expect((await score(START + 12 * 60 * MINUTE)).scored.toSorted()).toEqual(["one", "two"]);
  });

  it("skips a posting that fails and scores the rest", async () => {
    addPosting("two");
    model(
      async () => ({ response: "no score" }),
      async () => ANSWER,
    );

    expect(await score(START)).toMatchObject({ scored: ["one"], left: 1 });
    expect(jobs("score")).toMatchObject([
      { entity: "one", status: "done" },
      { entity: "two", status: "failed", error: "unexpected-answer" },
    ]);
  });

  it("starts no call it has no time for", async () => {
    model(async () => ANSWER);
    expect(await score(START, { budget: 19_000 })).toMatchObject({ scored: [], left: 1 });
    expect(jobs("score")).toEqual([]);
    expect((await score(START + MINUTE)).scored).toEqual(["one"]);
  });
});

const BOARD = `{"provider":"lever","board":"acme","company":"Acme","titleIncludes":[],"titleExcludes":[],"locations":[]}`;

function job(id: string) {
  return {
    id,
    text: "Engineer",
    hostedUrl: `https://jobs.lever.co/acme/${id}`,
    categories: { location: "Berlin" },
    descriptionPlain: "Ad text",
  };
}

describe("job boards", () => {
  beforeEach(() => {
    sqlite
      .prepare("insert into collectors(id,type,label,board) values ('acme','ats-board','Acme',?)")
      .run(BOARD);
    sqlite.exec(`insert into job_postings(id,collector_id,source,external_id,url,title)
      values ('gone','acme','lever','acme:gone','https://example.com','Closed')`);
    model(async () => ANSWER);
  });

  it("reads a board two triggers pick once", async () => {
    let reads = 0;
    vi.stubGlobal("fetch", async (url: string | URL) => {
      reads += String(url).includes("lever") ? 1 : 0;
      return Response.json([job("a"), job("b")]);
    });
    const [first, second] = await run(Effect.all([due(), due()], { concurrency: "unbounded" }));

    expect(reads).toBe(1);
    expect([...first.ran, ...second.ran]).toEqual(["acme: 2 found, 2 new, 1 closed"]);
    expect(posting("gone")?.status).toBe("dismissed");
    expect(
      sqlite.prepare("select last_found, last_added, last_error from collectors").get(),
    ).toEqual({ last_found: 2, last_added: 2, last_error: "" });
  });

  it("refuses 'Run now' while the board is being read", async () => {
    vi.stubGlobal("fetch", async () => Response.json([]));
    await expect(
      run(Effect.all([due(), runCollectorEffect("acme")], { concurrency: "unbounded" })),
    ).rejects.toThrow("running already");
  });

  it("stores nothing for an owner that lost the board while reading", async () => {
    vi.stubGlobal("fetch", async () => {
      sqlite.exec("update background_jobs set owner='another'");
      return Response.json([job("a")]);
    });
    const result = await run(due());

    expect(result.failed).toEqual([{ name: "acme", error: "Another run took this board over." }]);
    expect(sqlite.prepare("select id, status from job_postings").all()).toEqual([
      { id: "gone", status: "new" },
    ]);
    expect(sqlite.prepare("select last_run_at from collectors").get()?.last_run_at).toBeNull();
    expect(jobs("board")).toMatchObject([{ status: "running" }]);
  });

  it("stores all of a run or nothing, and reads the board again after", async () => {
    vi.stubGlobal("fetch", async () => Response.json([job("a")]));
    sqlite.exec(`create trigger lose_posting before insert on job_postings
      begin select raise(abort, 'lost'); end`);
    expect((await run(due())).failed).toEqual([{ name: "acme", error: "The run failed." }]);
    expect(posting("gone")?.status).toBe("new");

    sqlite.exec("drop trigger lose_posting");
    const later = START + 7 * 60 * MINUTE;
    expect((await run(due(later), later)).ran).toEqual(["acme: 1 found, 1 new, 1 closed"]);
  });

  it("reads again after a passing failure, and heeds Retry-After within its time", async () => {
    const answers = [
      () => new Response("", { status: 429, headers: { "retry-after": "3" } }),
      () => Response.json([job("a")]),
    ];
    let reads = 0;
    vi.stubGlobal("fetch", async () => answers[reads++]?.());
    expect((await run(due())).ran).toHaveLength(1);
    expect(reads).toBe(2);

    sqlite.exec("update collectors set last_run_at=null");
    reads = 0;
    answers[0] = () => new Response("", { status: 429, headers: { "retry-after": "60" } });
    expect((await run(due(START + MINUTE), START + MINUTE)).failed).toHaveLength(1);
    expect(reads).toBe(1);
    expect(jobs("board")).toMatchObject([{ status: "failed", error: "rate-limited" }]);
  });
});

describe("companies and ad texts", () => {
  it("keeps what was typed while a company was checked", async () => {
    addPosting("one");
    vi.stubGlobal("fetch", async (url: string | URL) => {
      if (String(url).includes("yc-oss")) {
        return Response.json([]);
      }
      sqlite.exec(`update companies set website='https://typed.example', updated_at=${START + 1}`);
      return Response.json({ results: { bindings: [] } });
    });
    await checkAt(START);
    expect(sqlite.prepare("select website, checked_at from companies").get()).toEqual({
      website: "https://typed.example",
      checked_at: null,
    });

    await checkAt(START + MINUTE);
    expect(sqlite.prepare("select website from companies").get()?.website).toBe(
      "https://typed.example",
    );
  });

  it("defers companies there was no time for", async () => {
    addPosting("one");
    const result = await run(checkCompaniesEffect({ deadline: START }));
    expect(result).toEqual({ checked: [], left: 1, failed: [] });
    expect(jobs("company")).toEqual([]);
  });

  it("searches again where a board didn't answer, but not forever", async () => {
    addPosting("one", "");
    let up = false;
    vi.stubGlobal("fetch", async (url: string | URL) => {
      if (!String(url).includes("lever")) {
        return new Response("", { status: 404 });
      }
      return up ? Response.json([job("a")]) : new Response("", { status: 503 });
    });

    expect((await fill(START)).filled).toEqual([]);
    expect(posting()?.ad_text_checked_at).toBeNull();
    expect(jobs("ad-text")).toMatchObject([{ status: "failed", error: "upstream" }]);
    up = true;
    expect((await fill(START + 15 * MINUTE)).filled).toEqual(["one"]);
    expect(posting()?.description).toBe("Ad text");

    up = false;
    addPosting("two", "");
    for (const minutes of [0, 15, 45]) {
      // oxlint-disable-next-line no-await-in-loop -- one run after the other
      await fill(START + DAY + minutes * MINUTE);
    }
    expect(posting("two")?.ad_text_checked_at).not.toBeNull();
  });
});

describe("page checks", () => {
  beforeEach(() => {
    model(async () => ANSWER);
  });

  it("prints one page at a time, each once however often it is triggered", async () => {
    let open = 0;
    let most = 0;
    mocks.render = async () => {
      open += 1;
      most = Math.max(most, open);
      await setImmediate();
      open -= 1;
    };
    const first = await check();
    const printed = mocks.rendered.length;

    expect(first).toMatchObject({ failed: [], left: [], trouble: [] });
    expect(first.checked).toHaveLength(printed);
    expect(printed).toBeGreaterThan(1);
    expect(most).toBe(1);

    expect((await check(START + 15 * MINUTE)).checked).toEqual([]);
    expect(mocks.rendered).toHaveLength(printed);
  });

  it("prints nothing twice when two runs overlap", async () => {
    const [first, second] = await run(
      Effect.all([runPageCheckJobEffect(request), runPageCheckJobEffect(request)], {
        concurrency: "unbounded",
      }),
    );

    expect(new Set(mocks.rendered).size).toBe(mocks.rendered.length);
    expect([...first.checked, ...second.checked]).toHaveLength(mocks.rendered.length);
  });

  it("doesn't store the pages of content that changed while they printed", async () => {
    mocks.render = async () => {
      sqlite.exec(`update cv_profile set updated_at = updated_at + 1;
        update cvs set page_fills_build=''`);
    };
    await check();
    expect(sqlite.prepare("select count(*) as n from cvs where page_fills <> '[]'").get()?.n).toBe(
      0,
    );

    mocks.render = async () => {};
    expect((await check(START + 15 * MINUTE)).checked.length).toBeGreaterThan(1);
  });

  it("reports what fails as kinds and codes, and tries it again later", async () => {
    mocks.render = async () => {
      throw new Error("Chrome broke.");
    };
    // A defect, not a typed failure: the run ends, the ledger still knows.
    await expect(check()).rejects.toThrow("Chrome broke.");
    expect(jobs("page-check")).toMatchObject([{ status: "failed", error: "internal" }]);

    mocks.render = async () => {};
    expect((await check(START + 15 * MINUTE)).trouble).toEqual([]);
  });
});
