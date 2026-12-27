import { createHash } from "node:crypto";
import { PageCheckRunSchema } from "@christophstach/contracts/schemas/answers";
import { Schema } from "effect";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/worker.ts";
import { asOwner, ownerCookie, signIn } from "./fixtures/admin-client.ts";
import { LocalD1, migratedDatabase } from "./fixtures/local-d1.ts";

// From a job alert's mail to a stored score, and the scheduled job, through the
// Worker itself. The model, Chrome and every other site are stand-ins; nothing
// here can reach a real one.

interface Mocks {
  bindings: { DB?: unknown; AI?: unknown };
  settings: { CRON_SECRET?: string };
  /** The pages Chrome printed, each with the cookie it had. */
  printed: { path: string; cookie: string | null }[];
}

const mocks = vi.hoisted((): Mocks => ({ bindings: {}, settings: {}, printed: [] }));
vi.mock("../src/bindings.ts", () => ({ getBindings: async () => mocks.bindings }));
vi.mock("../src/env.ts", async () => ({
  env: Object.assign(mocks.settings, (await import("./fixtures/env.ts")).testEnv),
}));
vi.mock("../src/print/cv-pdf.ts", async () => {
  const { Effect } = await import("effect");
  return {
    renderPdfEffect: (request: Request, path: string) =>
      Effect.sync(() => {
        mocks.printed.push({ path, cookie: request.headers.get("cookie") });
        return new Uint8Array();
      }),
    revalidatePathsEffect: () => Effect.void,
  };
});
vi.mock("../src/print/pdf-pages.ts", async () => {
  const { Effect } = await import("effect");
  return { points: () => 0, pageFillsEffect: () => Effect.succeed([{ fill: 0.5 }]) };
});

const ORIGIN = "https://christophstach.dev";
const SECRET = "push-secret-of-the-test";
const CRON = "cron-secret-of-the-test";
const CHECKS = "/api/admin/page-checks";
const POSTING = "linkedin-4000000001";
const MAIL = {
  messages: [
    {
      plain:
        "Engineer\nExample GmbH\nBerlin\nView job: https://www.linkedin.com/comm/jobs/view/4000000001/",
      date: "2026-01-02",
    },
  ],
};
const ANSWER = {
  response: { reasons: ["Knows Solid"], concerns: ["Far away"], score: 81.6, cvId: "none-such" },
};

let sqlite = migratedDatabase();
/** What the Worker does after its answers. */
let after: Promise<unknown>[] = [];
const run = vi.fn<(model: string, request: unknown) => Promise<unknown>>();
const context = {
  waitUntil: (work: Promise<unknown>) => {
    after.push(work);
  },
};

beforeEach(() => {
  sqlite = migratedDatabase();
  after = [];
  mocks.printed = [];
  mocks.settings.CRON_SECRET = CRON;
  run.mockReset().mockResolvedValue(ANSWER);
  mocks.bindings = { DB: new LocalD1(sqlite), AI: { run } };
  signIn(sqlite);
  sqlite.exec("delete from collectors; delete from job_postings; delete from job_search");
  sqlite
    .prepare(
      "insert into collectors(id,type,label,secret_hash) values ('mail','linkedin-email','Mail',?)",
    )
    .run(createHash("sha256").update(SECRET).digest("hex"));
  sqlite.exec("insert into job_search(id,notes) values (1,'Only with a sea view.')");
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const { href, hostname } = new URL(input);

    if (hostname === "yc-oss.github.io") {
      return Response.json([{ name: "Example", batch: "Winter 2025", status: "Active" }]);
    }

    return href === "https://api.lever.co/v0/postings/example?mode=json"
      ? Response.json([
          {
            id: "a",
            text: "Engineer",
            hostedUrl: "https://jobs.lever.co/example/a",
            categories: { location: "Berlin" },
            descriptionPlain: "We build lighthouses.",
          },
        ])
      : new Response("", { status: 404 });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  sqlite.close();
});

function push() {
  return worker.fetch(
    new Request(`${ORIGIN}/api/collectors/mail`, {
      method: "POST",
      headers: { authorization: `Bearer ${SECRET}` },
      body: JSON.stringify(MAIL),
    }),
    {},
    context,
  );
}

function checks(headers: HeadersInit, path = CHECKS) {
  return worker.fetch(new Request(`${ORIGIN}${path}`, { headers }), {}, context);
}

async function postings(): Promise<unknown> {
  return (await asOwner("GET", "/api/admin/postings")).json();
}

function ledger() {
  return sqlite
    .prepare("select kind, entity, status, error from background_jobs order by kind, entity")
    .all();
}

describe("a job alert", () => {
  it("is answered first, then its company, text and score are found, once", async () => {
    const pending = Promise.withResolvers();
    run.mockReturnValue(pending.promise);
    const response = await push();

    // The model hasn't answered: the sender doesn't wait for it.
    expect(await response.json()).toEqual({ found: 1, added: 1, closed: 0 });
    expect(await postings()).toMatchObject([{ id: POSTING, score: null }]);
    expect(after).toHaveLength(1);
    await vi.waitFor(() => {
      expect(run).toHaveBeenCalledOnce();
    });
    pending.resolve(ANSWER);
    await Promise.all(after);

    // It read the notes, the ad's text from the company's board and what the company is.
    const [model, request] = run.mock.calls[0] ?? [];
    expect(model).toBe("@cf/google/gemma-4-26b-a4b-it");
    expect(JSON.stringify(request)).toContain("Only with a sea view.");
    expect(JSON.stringify(request)).toContain("We build lighthouses.");
    expect(JSON.stringify(request)).toContain("YC W25");
    expect(await postings()).toMatchObject([
      {
        id: POSTING,
        adTextUrl: "https://jobs.lever.co/example/a",
        score: { score: 82, reasons: ["Knows Solid"], concerns: ["Far away"], cvId: "", model },
      },
    ]);
    expect(ledger()).toEqual([
      { kind: "ad-text", entity: POSTING, status: "done", error: "" },
      { kind: "company", entity: "example-gmbh", status: "done", error: "" },
      { kind: "score", entity: POSTING, status: "done", error: "" },
    ]);

    // The same mail again, and "Score what is due": nothing is due, nothing is paid for.
    await push();
    await Promise.all(after);
    expect(await (await asOwner("POST", "/api/admin/postings/score")).json()).toMatchObject({
      scored: [],
      left: 0,
      error: "",
    });
    expect(run).toHaveBeenCalledOnce();
  });

  it("whose call broke off is scored again only because the admin asks", async () => {
    run.mockRejectedValue(new Error("Network connection lost."));
    await push();
    await Promise.all(after);
    expect(ledger()).toContainEqual({
      kind: "score",
      entity: POSTING,
      status: "uncertain",
      error: "upstream",
    });

    run.mockResolvedValue(ANSWER);
    expect((await checks({ authorization: `Bearer ${CRON}` })).status).toBe(200);
    expect(run).toHaveBeenCalledOnce();

    const scored = await asOwner("POST", `/api/admin/postings/${POSTING}/score`);
    expect(await scored.json()).toMatchObject({ scored: [POSTING], error: "" });
    expect(run).toHaveBeenCalledTimes(2);
  });
});

describe("the admin's writes that ask others", () => {
  it("add a posting by its address, describe its company and score it", async () => {
    const url = "https://www.linkedin.com/jobs/view/4000000002/?tracking=1";
    const added = await asOwner("POST", "/api/admin/postings", { url });

    expect(await added.json()).toEqual({ id: "linkedin-4000000002" });
    // Nothing takes work after this answer, so it waited for the score.
    expect(await postings()).toMatchObject([
      { id: "linkedin-4000000002", source: "linkedin", score: { score: 82 } },
    ]);
  });

  it.each(["http://127.0.0.1/", "http://metadata.internal/", "ftp://example.com/"])(
    "never fetch %s",
    async (url) => {
      const fetch = vi.fn<typeof globalThis.fetch>();
      vi.stubGlobal("fetch", fetch);
      expect((await asOwner("POST", "/api/admin/postings", { url })).status).toBe(400);
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("save a posting and check the company it names", async () => {
    await push();
    await Promise.all(after);
    const edit = {
      company: "Other",
      title: "Engineer",
      location: "",
      description: "Backed by Sequoia Capital.",
      postedOn: "",
      workplace: "",
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: "",
      status: "favourite",
    };

    expect((await asOwner("PUT", `/api/admin/postings/${POSTING}`, edit)).status).toBe(204);
    expect(await postings()).toMatchObject([{ company: "Other", status: "favourite" }]);
    expect(sqlite.prepare("select id from companies where id='other'").all()).toHaveLength(1);
    expect((await asOwner("PUT", "/api/admin/postings/missing", edit)).status).toBe(404);
  });

  it("start and check a company", async () => {
    const created = await asOwner("POST", "/api/admin/companies", { name: "Example GmbH" });

    expect(await created.json()).toEqual({ id: "example-gmbh" });
    expect(await (await asOwner("GET", "/api/admin/companies")).json()).toMatchObject([
      { id: "example-gmbh", batch: "W25", funding: "vc" },
    ]);
    expect((await asOwner("POST", "/api/admin/companies/example-gmbh/check")).status).toBe(204);
    expect((await asOwner("POST", "/api/admin/companies/missing/check")).status).toBe(404);
  });
});

describe("the schedule", () => {
  it.each([CHECKS, "/api/desk/page-checks"])("opens %s to its secret alone", async (path) => {
    const cookie = await ownerCookie();
    const refused = await Promise.all([
      checks({}, path),
      checks({ cookie }, path),
      checks({ authorization: "Bearer wrong" }, path),
      checks({ authorization: CRON }, path),
      checks({ authorization: `Bearer ${SECRET}` }, path),
    ]);

    expect(refused.map((response) => response.status)).toEqual([401, 401, 401, 401, 401]);
    expect(await refused[0]?.text()).toBe("Unauthorized.");
    expect(ledger()).toEqual([]);
    expect(mocks.printed).toEqual([]);

    delete mocks.settings.CRON_SECRET;
    expect((await checks({ authorization: "Bearer " }, path)).status).toBe(404);
  });

  it("scores and prints what is due, with a session of its own that nobody gets", async () => {
    sqlite.exec(`insert into job_postings(id,source,external_id,url,company,title,description)
      values ('web-1','web','1','https://example.com','Example','Engineer','Text')`);
    const response = await checks({ authorization: `Bearer ${CRON}` });
    const text = await response.text();
    const report = Schema.decodeSync(Schema.fromJsonString(PageCheckRunSchema))(text);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(report).toMatchObject({ scores: { scored: ["web-1"] }, failed: [], trouble: [] });
    expect(report.checked).toHaveLength(mocks.printed.length);
    expect(mocks.printed.length).toBeGreaterThan(1);

    for (const { cookie } of mocks.printed) {
      const value = /^__Secure-better-auth\.session_token=(.+)$/u.exec(cookie ?? "")?.[1] ?? "";

      expect(value).not.toBe("");
      expect(text).not.toContain(value);
    }
  });

  it("runs once when both Workers' crons fire together", async () => {
    sqlite.exec(`insert into job_postings(id,source,external_id,url,company,title,description)
      values ('web-1','web','1','https://example.com','Example','Engineer','Text')`);
    worker.scheduled({}, { CRON_SECRET: CRON }, context);
    worker.scheduled({}, { CRON_SECRET: CRON }, context);
    expect(after).toHaveLength(2);
    await Promise.all(after);

    const paths = mocks.printed.map(({ path }) => path);

    expect(run).toHaveBeenCalledOnce();
    expect(paths.length).toBeGreaterThan(1);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("reports a cron without its secret instead of doing nothing", async () => {
    worker.scheduled({}, {}, context);
    await expect(Promise.all(after)).rejects.toThrow(
      "schedule.trigger failed: ScheduleError missing-secret.",
    );
  });
});
