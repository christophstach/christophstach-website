import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asAnyone, asOwner, signIn } from "./fixtures/admin-client.ts";
import { LocalD1, migratedDatabase } from "./fixtures/local-d1.ts";

// The CV area over the real contract and a migrated database, whose content is
// the site's own. Only Cloudflare's purge is played.

const bindings = vi.hoisted((): { DB?: unknown } => ({}));
vi.mock("../src/bindings.ts", () => ({ getBindings: async () => bindings }));
vi.mock("../src/env.ts", async () => ({ env: (await import("./fixtures/env.ts")).testEnv }));

const ALL = [
  "/",
  "/api/cv-home",
  "/curriculum",
  "/api/cv-website",
  "/christoph-stach-cv.pdf",
  "/sitemap.xml",
];
const PRIMARY = ["/christoph-stach-cv.pdf", "/sitemap.xml"];
const WEBSITE = ["/", "/curriculum", "/api/cv-website", "/sitemap.xml"];

const ENTRY = {
  section: "experience",
  title: "Engineer",
  organization: "Acme",
  from: "2023-10",
  to: "",
  location: "",
  tech: [],
  bullets: [{ id: "one", text: "Did it." }],
  links: [],
};
const PROJECT = { title: "Tool", description: "", tech: ["Effect"], url: "" };
const CV = {
  label: "New",
  role: "Engineer",
  summary: "",
  experience: [{ id: "mbition", bullets: ["agent-platform"] }],
  education: [],
  projects: ["crowds-ui"],
  skills: ["frontend"],
};

const TEXT: unknown = expect.any(String);
const LIST: unknown = expect.any(Array);

function listWith(...items: unknown[]): unknown {
  return expect.arrayContaining(items);
}

function having(part: Record<string, unknown>): unknown {
  return expect.objectContaining(part);
}

let sqlite = migratedDatabase();
/** The paths Cloudflare was told to forget, purge by purge. */
let purged: string[][] = [];

beforeEach(() => {
  sqlite = migratedDatabase();
  bindings.DB = new LocalD1(sqlite);
  signIn(sqlite);
  purged = [];
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    purged.push(
      [...init.body.matchAll(/https:\/\/christophstach\.dev([^"?]*)\?build=web-build/gu)].map(
        ([, path]) => path ?? "",
      ),
    );
    return Response.json({ success: true });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  sqlite.close();
});

function value(query: string, ...values: string[]): unknown {
  return Object.values(sqlite.prepare(query).get(...values) ?? {})[0];
}

async function read(path: string): Promise<unknown> {
  const response = await asOwner("GET", path);

  expect(response.status).toBe(200);

  return response.json();
}

describe("what anyone may read", () => {
  it("counts and lists the home page's facts, and no more", async () => {
    const home = await asAnyone("GET", "/api/public/home");
    const data = await asAnyone("GET", "/api/cv-home");

    expect(await home.json()).toEqual({
      experience: [
        { organization: "MBition GmbH (Mercedes-Benz)", from: "2026-01" },
        { organization: "MBition GmbH (Mercedes-Benz)", from: "2023-10", to: "2025-12" },
        having({ to: "2023-10" }),
        having({ to: "2014-09" }),
      ],
      degreeCount: 2,
      skillGroups: listWith(having({ label: "frontend" })),
    });
    expect(await data.json()).toEqual({
      experience: LIST,
      skills: listWith(having({ label: "backend_api" })),
    });
  });

  it("has the website CV on the page and the primary one in print", async () => {
    const website = await asAnyone("GET", "/api/public/website-cv");
    const primary = await asAnyone("GET", "/api/public/primary-cv");

    expect(await website.json()).toMatchObject({
      projects: [{ id: "ai-agent-platform" }, { id: "speech-platform" }, { id: "crowds-ui" }],
    });
    expect(await primary.json()).toMatchObject({ projects: [], role: TEXT });
  });

  it("never holds contact data or the admin's own notes", async () => {
    sqlite.exec(`
      update cv_profile set phone='private-phone', email='private-email';
      update cv_entries set name='private-name', note='private-note';
      update projects set name='private-name', note='private-note';
      update cvs set label='private-label', note='private-note';`);

    const answers = await Promise.all(
      ["/api/public/home", "/api/cv-home", "/api/cv-website", "/sitemap.xml"].map(async (path) =>
        (await asAnyone("GET", path)).text(),
      ),
    );
    expect(answers).toHaveLength(4);
    expect(answers.join("\n")).not.toContain("private-");

    // The printed CV has the contact data on it, and still nothing of the admin's.
    const printed = await (await asAnyone("GET", "/api/public/primary-cv")).text();
    expect(printed).toContain("private-phone");
    expect(printed).not.toMatch(/private-(?:name|note|label)/u);
  });

  it("dates the sitemap by the last change, and goes without when the database is gone", async () => {
    sqlite.exec(`update cv_entries set updated_at=${Date.parse("2031-05-06")} where id='slh'`);
    const response = await asAnyone("GET", "/sitemap.xml");

    expect(response.headers.get("content-type")).toContain("application/xml");
    expect(await response.text()).toContain("<lastmod>2031-05-06</lastmod>");

    delete bindings.DB;
    const undated = await asAnyone("GET", "/sitemap.xml");

    expect(undated.status).toBe(200);
    expect(await undated.text()).not.toContain("lastmod");
  });

  it("fails in plain text where it always did", async () => {
    delete bindings.DB;
    const response = await asAnyone("GET", "/api/cv-home");

    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toContain("text/plain");
    expect(await response.text()).toBe("Failed to load CV home entries.");
  });
});

describe("a stored CV that picks content that is gone", () => {
  beforeEach(() => {
    sqlite.exec(`update cvs set projects='["vanished"]'`);
  });

  it.each([
    "/api/cv-website",
    "/api/public/website-cv",
    "/api/public/primary-cv",
    "/api/admin/cvs/general/print",
  ])("is a 400 that names it at %s", async (path) => {
    const response = await asOwner("GET", path);

    expect(response.status).toBe(400);
    expect(await response.text()).toContain("vanished");
  });
});

describe("without a session", () => {
  it.each([
    ["GET", "/api/admin/cvs"],
    ["GET", "/api/admin/content"],
    ["GET", "/api/admin/projects"],
    ["GET", "/api/admin/cvs/general/print"],
    ["GET", "/api/admin/cv/general"],
    ["PUT", "/api/admin/entries/mbition?create=false"],
    ["DELETE", "/api/admin/entries/mbition"],
    ["PUT", "/api/admin/skill-groups"],
    ["PUT", "/api/admin/projects/crowds-ui?create=false"],
    ["DELETE", "/api/admin/projects/crowds-ui"],
    ["PUT", "/api/admin/cvs/frontend?create=false"],
    ["DELETE", "/api/admin/cvs/frontend"],
    ["POST", "/api/admin/cvs/frontend/role"],
    ["POST", "/api/admin/cvs/frontend/page-check"],
  ])("%s %s is a 401 that changes nothing", async (method, path) => {
    const before = value("select total_changes()");
    const response = await asAnyone(method, path, method === "GET" ? undefined : {});

    expect(response.status).toBe(401);
    expect(value("select total_changes()")).toBe(before);
    expect(purged).toEqual([]);
  });
});

describe("a CV entry", () => {
  it("is created with its defaults, read back, and renews every public page", async () => {
    const saved = await asOwner("PUT", "/api/admin/entries/acme?create=true", {
      ...ENTRY,
      title: " Engineer ",
    });

    expect(await saved.json()).toEqual({ ...ENTRY, id: "acme", name: "Acme", note: "" });
    expect(await read("/api/admin/content")).toMatchObject({
      entries: listWith({ ...ENTRY, id: "acme", name: "Acme", note: "" }),
    });
    expect(purged).toEqual([ALL]);
  });

  it.each([
    ["a taken id", "/api/admin/entries/mbition?create=true", ENTRY, 409],
    ["an unknown id", "/api/admin/entries/nowhere?create=false", ENTRY, 404],
    ["an id that is no slug", "/api/admin/entries/Not%20One?create=true", ENTRY, 400],
    [
      "a bullet's id used twice",
      "/api/admin/entries/acme?create=true",
      { ...ENTRY, bullets: [...ENTRY.bullets, ...ENTRY.bullets] },
      400,
    ],
    [
      "an end before its start",
      "/api/admin/entries/acme?create=true",
      { ...ENTRY, to: "2020-01" },
      400,
    ],
  ])("with %s is refused and purges nothing", async (_name, path, body, status) => {
    const before = await read("/api/admin/content");

    expect((await asOwner("PUT", path, body)).status).toBe(status);
    expect(await read("/api/admin/content")).toEqual(before);
    expect(purged).toEqual([]);
  });

  it("leaves every CV with a bullet it loses, and with itself", async () => {
    sqlite.exec(`update cv_entry_picks set bullets='["php-modernization","stakeholders"]'
      where cv_id='website' and entry_id='slh'`);
    await asOwner("PUT", "/api/admin/entries/slh?create=false", {
      ...ENTRY,
      bullets: [{ id: "stakeholders", text: "Kept." }],
    });

    expect(
      sqlite
        .prepare("select cv_id, bullets from cv_entry_picks where entry_id='slh' order by cv_id")
        .all(),
    ).toEqual([
      { cv_id: "ai-platform", bullets: "[]" },
      { cv_id: "frontend", bullets: "[]" },
      { cv_id: "general", bullets: "[]" },
      { cv_id: "website", bullets: '["stakeholders"]' },
    ]);

    expect((await asOwner("DELETE", "/api/admin/entries/slh")).status).toBe(204);
    expect(value("select count(*) from cv_entry_picks where entry_id='slh'")).toBe(0);
    expect((await asAnyone("GET", "/api/public/primary-cv")).status).toBe(200);
    expect((await asOwner("DELETE", "/api/admin/entries/slh")).status).toBe(404);
    expect(purged).toEqual([ALL, ALL]);
  });
});

describe("skill groups", () => {
  it("are replaced as a whole, in order, and leave the CVs that picked them", async () => {
    const groups = [
      { label: "infra_cicd", title: "Infrastructure", items: ["D1"] },
      { label: "frontend", title: "Frontend", name: "Web", note: "n", items: [] },
    ];
    const saved = await asOwner("PUT", "/api/admin/skill-groups", groups);
    const stored = [{ ...groups[0], name: "Infrastructure", note: "" }, groups[1]];

    expect(await saved.json()).toEqual(stored);
    expect(await read("/api/admin/content")).toMatchObject({ skills: stored });
    expect(value("select skills from cvs where id='frontend'")).toBe('["frontend","infra_cicd"]');
    expect(purged).toEqual([ALL]);
  });

  it("with an id used twice are refused", async () => {
    const group = { label: "data", title: "Data", items: [] };

    expect((await asOwner("PUT", "/api/admin/skill-groups", [group, group])).status).toBe(400);
    expect(value("select count(*) from skill_groups")).toBe(6);
  });
});

describe("a project", () => {
  it("renews the public pages once CVs can pick it, not when it is new", async () => {
    const created = await asOwner("PUT", "/api/admin/projects/tool?create=true", PROJECT);

    expect(await created.json()).toEqual({ ...PROJECT, id: "tool", name: "Tool", note: "" });
    expect(purged).toEqual([]);

    await asOwner("PUT", "/api/admin/projects/tool?create=false", { ...PROJECT, name: "Mine" });

    expect(await read("/api/admin/projects")).toContainEqual({
      ...PROJECT,
      id: "tool",
      name: "Mine",
      note: "",
    });
    expect(purged).toHaveLength(1);
    expect((await asOwner("PUT", "/api/admin/projects/tool?create=true", PROJECT)).status).toBe(
      409,
    );
  });

  it("leaves the CVs with its deletion", async () => {
    expect((await asOwner("DELETE", "/api/admin/projects/speech-platform")).status).toBe(204);
    expect(value("select projects from cvs where id='website'")).toBe(
      '["ai-agent-platform","crowds-ui"]',
    );
    expect((await asOwner("DELETE", "/api/admin/projects/speech-platform")).status).toBe(404);
  });
});

describe("a CV", () => {
  it("is created, printed as picked and listed", async () => {
    expect((await asOwner("PUT", "/api/admin/cvs/new?create=true", CV)).status).toBe(204);
    expect(purged).toEqual([]);

    expect(await read("/api/admin/cvs/new/print")).toMatchObject({
      role: "Engineer",
      experience: [{ id: "mbition", bullets: [TEXT] }],
      projects: [{ id: "crowds-ui" }],
      skills: [{ label: "frontend" }],
      layout: { spacing: "normal", textSize: "normal", margin: "normal" },
    });
    expect(await read("/api/admin/cvs")).toMatchObject({
      cvs: listWith(having({ id: "new", ...CV, note: "" })),
      primaryId: "general",
      websiteId: "website",
    });
  });

  it("prints trial steps when given all of them", async () => {
    const trial = { spacing: "compact", textSize: "small", margin: "narrow" };

    expect(
      await read(`/api/admin/cvs/general/print?${new URLSearchParams(trial).toString()}`),
    ).toMatchObject({ layout: trial });
    expect((await asOwner("GET", "/api/admin/cvs/general/print?spacing=compact")).status).toBe(400);
    expect(await read("/api/admin/cvs/general/print")).toMatchObject({
      layout: { spacing: "normal" },
    });
  });

  it.each([
    ["project", { projects: ["nothing"] }],
    ["skill group", { skills: ["nothing"] }],
    ["bullet", { experience: [{ id: "mbition", bullets: ["nothing"] }] }],
  ])("that picks a %s that isn't there is refused", async (_name, wrong) => {
    const before = await read("/api/admin/cvs");
    const response = await asOwner("PUT", "/api/admin/cvs/general?create=false", {
      ...CV,
      ...wrong,
    });

    expect(response.status).toBe(400);
    expect(await response.text()).toContain("nothing");
    expect(await read("/api/admin/cvs")).toEqual(before);
    expect(purged).toEqual([]);
  });

  it("neither takes another's id nor appears by being updated", async () => {
    const before = await read("/api/admin/cvs");

    expect((await asOwner("PUT", "/api/admin/cvs/general?create=true", CV)).status).toBe(409);
    expect((await asOwner("PUT", "/api/admin/cvs/nowhere?create=false", CV)).status).toBe(404);
    expect(await read("/api/admin/cvs")).toEqual(before);
    expect(purged).toEqual([]);
  });

  it("keeps the fields an old tab doesn't send", async () => {
    sqlite.exec(`update cvs set core_technologies='["Effect"]',
      layout='{"spacing":"compact","textSize":"normal","margin":"normal"}' where id='frontend'`);

    await asOwner("PUT", "/api/admin/cvs/frontend?create=false", CV);

    expect(await read("/api/admin/cvs/frontend/print")).toMatchObject({
      coreTechnologies: ["Effect"],
      layout: { spacing: "compact" },
    });
  });
});

describe("a public role", () => {
  it.each([
    ["primary", "primaryId", "websiteId", "website", PRIMARY, "/api/public/primary-cv"],
    ["website", "websiteId", "primaryId", "general", WEBSITE, "/api/public/website-cv"],
  ])(
    "as the %s CV moves to one CV alone and renews its pages",
    async (role, moved, kept, keeper, paths, address) => {
      sqlite.exec("update cvs set role='The new one' where id='frontend'");

      const response = await asOwner("POST", "/api/admin/cvs/frontend/role", { role });

      expect(response.status).toBe(204);
      expect(await read("/api/admin/cvs")).toMatchObject({ [moved]: "frontend", [kept]: keeper });
      expect(await (await asAnyone("GET", address)).json()).toMatchObject({ role: "The new one" });
      expect(purged).toEqual([paths]);

      // Saving the CV that has it renews them too.
      await asOwner("PUT", "/api/admin/cvs/frontend?create=false", CV);
      expect(purged).toEqual([paths, paths]);
    },
  );

  it("stays where it is when the CV doesn't exist", async () => {
    const before = await read("/api/admin/cvs");
    const missing = await asOwner("POST", "/api/admin/cvs/nowhere/role", { role: "primary" });
    const unknown = await asOwner("POST", "/api/admin/cvs/frontend/role", { role: "secret" });

    expect([missing.status, unknown.status]).toEqual([404, 400]);
    expect(await read("/api/admin/cvs")).toEqual(before);
    expect(purged).toEqual([]);
  });

  it("protects its CV from deletion", async () => {
    expect((await asOwner("DELETE", "/api/admin/cvs/general")).status).toBe(409);
    expect((await asOwner("DELETE", "/api/admin/cvs/website")).status).toBe(409);

    expect((await asOwner("DELETE", "/api/admin/cvs/frontend")).status).toBe(204);
    expect((await asOwner("DELETE", "/api/admin/cvs/frontend")).status).toBe(404);
    expect(value("select group_concat(id) from (select id from cvs order by id)")).toBe(
      "ai-platform,general,website",
    );
  });
});
