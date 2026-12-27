import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asAnyone, asOwner, signIn } from "./fixtures/admin-client.ts";
import { LocalD1, migratedDatabase } from "./fixtures/local-d1.ts";

// Applications, their letters and frozen copies over the contract and a
// migrated database: what is saved is read again with the next request. Only
// Chrome and Cloudflare's purge are played.

interface Mocks {
  bindings: { DB?: unknown };
  /** What Chrome was asked to print. */
  printed: { url: string; cookie: boolean }[];
}

const mocks = vi.hoisted((): Mocks => ({ bindings: {}, printed: [] }));
vi.mock("../src/bindings.ts", () => ({ getBindings: async () => mocks.bindings }));
vi.mock("../src/env.ts", async () => ({ env: (await import("./fixtures/env.ts")).testEnv }));
vi.mock("../src/print/cv-pdf.ts", () => ({
  renderPdfEffect: (request: Request, path: string, withSession: boolean) =>
    Effect.sync(() => {
      mocks.printed.push({
        url: new URL(path, request.url).href,
        cookie: withSession && request.headers.has("cookie"),
      });

      return new TextEncoder().encode("%PDF-1.7");
    }),
}));
vi.mock("../src/print/pdf-pages.ts", () => ({
  points: (mm: number) => mm,
  pageFillsEffect: () => Effect.succeed([{ fill: 0.5 }]),
}));

const ORIGIN = "https://christophstach.dev";
const APPLICATION = {
  company: "Acme GmbH",
  jobTitle: "Engineer",
  jobUrl: "https://acme.example/job",
  jobDescription: "",
  location: "Berlin",
  workplace: "remote",
  salaryMin: 80_000,
  salaryMax: 90_000,
  salaryCurrency: "EUR",
  source: "direct",
  status: "preparing",
  cvId: "frontend",
  appliedOn: "",
  nextStep: "Call back",
  nextStepOn: "2026-12-30",
  contacts: [{ id: "one", name: "Ada", role: "", email: "", phone: "" }],
  events: [{ id: "event-1", date: "2026-12-01", text: "Found" }],
  note: "",
};
const LETTER = {
  label: "Acme",
  note: "",
  applicationId: "acme",
  recipient: "Acme GmbH",
  language: "de",
  letterDate: "2026-12-01",
  subject: "Bewerbung",
  salutation: "",
  body: "First version.",
  closing: "",
};
const TABLES = ["applications", "cover_letters", "job_postings"];

let sqlite = migratedDatabase();

beforeEach(() => {
  sqlite = migratedDatabase();
  mocks.bindings.DB = new LocalD1(sqlite);
  mocks.printed = [];
  signIn(sqlite);
  vi.stubGlobal("fetch", async () => Response.json({ success: true }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  sqlite.close();
});

async function read(path: string): Promise<unknown> {
  const response = await asOwner("GET", path);

  expect(response.status, path).toBe(200);

  return response.json();
}

async function write(method: string, path: string, body?: unknown) {
  const response = await asOwner(method, path, body);

  expect(response.status, `${method} ${path}: ${await response.clone().text()}`).toBe(204);
}

function dump() {
  return TABLES.map((table) =>
    JSON.stringify(sqlite.prepare(`select * from ${table} order by id`).all()),
  );
}

function sentColumn(): unknown {
  return sqlite.prepare("select sent from applications where id='acme'").get()?.sent;
}

/** An application with its letter, both made through the API. */
async function prepare() {
  await write("PUT", "/api/admin/applications/acme?create=true", APPLICATION);
  await write("PUT", "/api/admin/cover-letters/acme?create=true", LETTER);
}

describe("applications", () => {
  it("keeps a new one and its changes for the next read", async () => {
    await prepare();
    expect(await read("/api/admin/applications")).toMatchObject([
      {
        ...APPLICATION,
        id: "acme",
        letter: { id: "acme", label: "Acme" },
        postingId: "",
        sent: null,
      },
    ]);

    await write("PUT", "/api/admin/applications/acme?create=false", {
      ...APPLICATION,
      company: " Acme SE ",
      cvId: "",
      contacts: [...APPLICATION.contacts, { id: "two", name: " ", role: "", email: "", phone: "" }],
      events: [{ id: "event-2", date: "2026-12-05", text: "Later" }, ...APPLICATION.events],
      // Not the admin's to write.
      id: "other",
      sent: { sentAt: "2026-01-01", cv: null, letters: [] },
    });
    expect(await read("/api/admin/applications")).toMatchObject([
      {
        id: "acme",
        company: "Acme SE",
        cvId: "",
        contacts: APPLICATION.contacts,
        events: [{ id: "event-1" }, { id: "event-2" }],
        sent: null,
      },
    ]);
  });

  it.each([
    [400, "new?create=true", { ...APPLICATION, company: " " }, "company can't be empty"],
    [400, "new?create=true", { ...APPLICATION, salaryMin: 100_000 }, "above its upper one"],
    [400, "new?create=true", { ...APPLICATION, cvId: "missing" }, "No CV "],
    [
      400,
      "new?create=true",
      { ...APPLICATION, events: [...APPLICATION.events, ...APPLICATION.events] },
      "used twice",
    ],
    [400, "No%20slug?create=true", APPLICATION, "no valid id"],
    [404, "new?create=false", APPLICATION, "No application "],
    [409, "acme?create=true", APPLICATION, "exists."],
  ])("answers %i to %s and writes nothing", async (status, path, body, message) => {
    await prepare();
    const before = dump();
    const response = await asOwner("PUT", `/api/admin/applications/${path}`, body);

    expect(response.status).toBe(status);
    expect(JSON.stringify(await response.json())).toContain(message);
    expect(dump()).toEqual(before);
  });

  it("settles the next step: later moves it, done writes it into the history", async () => {
    await prepare();
    const step = "/api/admin/applications/acme/next-step";

    await write("POST", step, { action: "later", today: "2026-12-30" });
    expect(await read("/api/admin/applications")).toMatchObject([{ nextStepOn: "2027-01-02" }]);

    await write("POST", step, { action: "done", today: "2026-12-31" });
    expect(await read("/api/admin/applications")).toMatchObject([
      {
        nextStep: "",
        nextStepOn: "",
        events: [...APPLICATION.events, { id: "event-2", date: "2026-12-31", text: "Call back" }],
      },
    ]);
    expect((await asOwner("POST", step, { action: "never", today: "2026-12-31" })).status).toBe(
      400,
    );
  });

  it("takes its letter along when deleted, and its posting is free again", async () => {
    sqlite.exec(`insert into job_postings(id,source,external_id,url,company,title)
      values ('web-1','web','1','https://example.com/1','Acme','Engineer')`);
    await prepare();
    sqlite.exec("update applications set posting_id='web-1'");

    await write("DELETE", "/api/admin/applications/acme");
    expect(await read("/api/admin/applications")).toEqual([]);
    expect(await read("/api/admin/cover-letters")).toEqual([]);
    expect(await read("/api/admin/postings")).toMatchObject([{ id: "web-1", applicationId: "" }]);
    expect((await asOwner("DELETE", "/api/admin/applications/acme")).status).toBe(404);
  });
});

describe("an application made from a posting", () => {
  const path = "/api/admin/postings/web-1/application";

  beforeEach(() => {
    sqlite.exec(`insert into job_postings
      (id,source,external_id,url,company,title,score,scored_at,score_cv_id)
      values ('web-1','web','1','https://example.com/1','Acme','Engineer',80,1,'frontend')`);
  });

  it("copies the job, picks the CV its score names and links both", async () => {
    const response = await asOwner("POST", path);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: "acme-engineer" });
    expect(await read("/api/admin/applications")).toMatchObject([
      { id: "acme-engineer", company: "Acme", cvId: "frontend", postingId: "web-1" },
    ]);
    expect(await read("/api/admin/postings")).toMatchObject([
      { id: "web-1", applicationId: "acme-engineer", applicationStatus: "preparing" },
    ]);
  });

  it("takes a free id, and no CV when the named one is gone", async () => {
    sqlite.exec(`insert into applications(id,company) values ('acme-engineer','Acme');
      delete from cvs where id='frontend'`);
    expect(await (await asOwner("POST", path)).json()).toEqual({ id: "acme-engineer-2" });
    expect(sqlite.prepare("select cv_id from applications where posting_id='web-1'").get()).toEqual(
      { cv_id: null },
    );
    expect((await asOwner("POST", "/api/admin/postings/gone/application")).status).toBe(404);
  });
});

describe("cover letters", () => {
  it("keeps a saved letter, and prints it with the profile and the CV's role", async () => {
    await prepare();
    await write("PUT", "/api/admin/cover-letters/acme?create=false", {
      ...LETTER,
      body: " Second. ",
    });
    expect(await read("/api/admin/cover-letters")).toMatchObject([
      {
        ...LETTER,
        id: "acme",
        body: "Second.",
        pageFills: [],
        application: { company: "Acme GmbH", jobTitle: "Engineer" },
      },
    ]);
    expect(await read("/api/admin/cover-letters/acme/print")).toMatchObject({
      body: "Second.",
      role: sqlite.prepare("select role from cvs where id='frontend'").get()?.role,
      profile: { name: sqlite.prepare("select name from cv_profile").get()?.name },
    });
  });

  it.each([
    [400, "new?create=true", { ...LETTER, applicationId: "missing" }],
    [400, "new?create=true", { ...LETTER, language: "fr" }],
    [404, "new?create=false", { ...LETTER, applicationId: "free" }],
    [409, "new?create=true", LETTER],
    [409, "acme?create=true", { ...LETTER, applicationId: "free" }],
  ])("answers %i to %s and writes nothing", async (status, path, body) => {
    await prepare();
    sqlite.exec("insert into applications(id,company) values ('free','Free')");
    const before = dump();

    expect((await asOwner("PUT", `/api/admin/cover-letters/${path}`, body)).status).toBe(status);
    expect(dump()).toEqual(before);
  });

  it("stores a page check for this build, until the letter changes", async () => {
    await prepare();
    const check = await asOwner("POST", "/api/admin/cover-letters/acme/page-check");

    expect(await check.json()).toEqual({ pages: [{ fill: 0.5 }] });
    expect(mocks.printed).toEqual([
      { url: `${ORIGIN}/admin/cover-letter-print/acme`, cookie: true },
    ]);
    expect(await read("/api/admin/cover-letters")).toMatchObject([{ pageFills: [0.5] }]);

    sqlite.exec("update cover_letters set page_fills_build='older'");
    expect(await read("/api/admin/cover-letters")).toMatchObject([{ pageFills: [] }]);
  });

  it("leaves its application when deleted", async () => {
    await prepare();
    await write("DELETE", "/api/admin/cover-letters/acme");
    expect(await read("/api/admin/applications")).toMatchObject([{ id: "acme", letter: null }]);
    expect((await asOwner("DELETE", "/api/admin/cover-letters/acme")).status).toBe(404);
  });
});

describe("sent copies", () => {
  const cvPath = "/api/admin/applications/acme/sent-cv/print";
  const letterPath = "/api/admin/applications/acme/sent-letters/acme/print";

  it("stay as they were sent, whatever changes or goes afterwards", async () => {
    await prepare();
    const cvNow = await read("/api/admin/cvs/frontend/print");
    const letterNow = await read("/api/admin/cover-letters/acme/print");

    await write("POST", "/api/admin/applications/acme/sent");
    expect(await read(cvPath)).toEqual(cvNow);
    expect(await read(letterPath)).toEqual(letterNow);
    expect(await read("/api/admin/applications")).toMatchObject([
      {
        status: "applied",
        appliedOn: new Date().toISOString().slice(0, 10),
        sent: { hasCv: true, letters: [{ id: "acme", label: "Acme" }] },
        events: [{ id: "event-1" }, { id: "event-2" }],
      },
    ]);
    const frozen = sentColumn();

    // Everything the copy was made from changes.
    const profile = { name: "Other", role: "Other", location: "", email: "", phone: "", links: [] };
    expect((await asOwner("PUT", "/api/admin/profile", profile)).status).toBe(200);
    sqlite.exec(`update cv_entries set title='Other';
      update projects set title='Other'; update skill_groups set items='["Other"]';
      update cvs set role='Other', summary='Other'`);
    await write("PUT", "/api/admin/cover-letters/acme?create=false", { ...LETTER, body: "Other" });
    expect(await read("/api/admin/cover-letters/acme/print")).not.toEqual(letterNow);
    expect(await read("/api/admin/cvs/frontend/print")).toMatchObject({
      role: "Other",
      profile: { name: "Other" },
      experience: [{ title: "Other" }, { title: "Other" }, { title: "Other" }],
    });

    // The application itself is edited, with a copy of its own in the body.
    await write("PUT", "/api/admin/applications/acme?create=false", {
      ...APPLICATION,
      company: "Other",
      cvId: "general",
      sent: { sentAt: "2020-01-01", cv: null, letters: [] },
    });
    await write("POST", "/api/admin/applications/acme/next-step", {
      action: "done",
      today: "2026-12-31",
    });

    // Then the originals go.
    await write("DELETE", "/api/admin/cover-letters/acme");
    await write("DELETE", "/api/admin/cvs/frontend");
    sqlite.exec("delete from cv_entry_picks; delete from cv_entries; delete from projects");

    expect(sentColumn()).toBe(frozen);
    expect(await read(cvPath)).toEqual(cvNow);
    expect(await read(letterPath)).toEqual(letterNow);
  });

  it("are replaced only by sending again", async () => {
    await prepare();
    await write("POST", "/api/admin/applications/acme/sent");
    await write("PUT", "/api/admin/cover-letters/acme?create=false", { ...LETTER, body: "Second" });
    expect(await read(letterPath)).toMatchObject({ body: "First version." });

    await write("POST", "/api/admin/applications/acme/sent");
    expect(await read(letterPath)).toMatchObject({ body: "Second" });
  });

  it("are missing before anything was sent, and for a letter that wasn't in it", async () => {
    await prepare();
    expect((await asOwner("GET", cvPath)).status).toBe(404);

    await write("POST", "/api/admin/applications/acme/sent");
    expect((await asOwner("GET", letterPath.replace("letters/acme", "letters/other"))).status).toBe(
      404,
    );
  });
});

describe("the PDFs", () => {
  it.each([
    [
      "/api/admin/cover-letters/acme/pdf",
      "/admin/cover-letter-print/acme",
      "christoph-stach-cover-letter-acme-gmbh.pdf",
    ],
    [
      "/api/admin/applications/acme/sent-cv",
      "/admin/sent-print/acme",
      "christoph-stach-cv-acme.pdf",
    ],
    [
      "/api/admin/applications/acme/sent-letters/acme",
      "/admin/sent-print/acme/acme",
      "christoph-stach-cover-letter-acme.pdf",
    ],
  ])("%s prints %s of the site, for its owner alone", async (path, page, filename) => {
    await prepare();
    await write("POST", "/api/admin/applications/acme/sent");

    const refused = await asAnyone("GET", path);
    expect(refused.status).toBe(401);
    expect(await refused.text()).not.toContain("%PDF");
    expect(mocks.printed).toEqual([]);

    const response = await asOwner("GET", path);
    expect(response.status).toBe(200);
    expect(Object.fromEntries(response.headers)).toMatchObject({
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${filename}"`,
      "cache-control": "private, no-store",
    });
    expect(await response.text()).toBe("%PDF-1.7");
    expect(mocks.printed).toEqual([{ url: `${ORIGIN}${page}`, cookie: true }]);
  });

  it("answer 404 in plain text, without Chrome, when there is nothing to print", async () => {
    const response = await asOwner("GET", "/api/admin/applications/acme/sent-cv");

    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toMatch(/^text\/plain/u);
    expect(await response.text()).toBe('Application "acme" has no sent copy the admin can show.');
    expect(mocks.printed).toEqual([]);
  });
});

it.each([
  ["GET", "/api/admin/applications"],
  ["GET", "/api/admin/cover-letters"],
  ["GET", "/api/admin/cover-letters/acme/print"],
  ["GET", "/api/admin/applications/acme/sent-cv/print"],
  ["GET", "/api/admin/applications/acme/sent-letters/acme/print"],
  ["PUT", "/api/admin/applications/acme?create=false", APPLICATION],
  ["DELETE", "/api/admin/applications/acme"],
  ["POST", "/api/admin/applications/acme/next-step", { action: "done", today: "2026-12-31" }],
  ["POST", "/api/admin/applications/acme/sent"],
  ["PUT", "/api/admin/cover-letters/acme?create=false", LETTER],
  ["DELETE", "/api/admin/cover-letters/acme"],
  ["POST", "/api/admin/cover-letters/acme/page-check"],
  ["POST", "/api/admin/postings/web-1/application"],
])("%s %s is refused without a session and does nothing", async (method, path, body?: unknown) => {
  await prepare();
  const before = dump();

  expect((await asAnyone(method, path, body)).status).toBe(401);
  expect(dump()).toEqual(before);
  expect(mocks.printed).toEqual([]);
});
