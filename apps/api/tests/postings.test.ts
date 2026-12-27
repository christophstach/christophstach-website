import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startCompanyEffect } from "../src/companies/companies.ts";
import { DatabaseLive } from "../src/effect/db.ts";
import { asAnyone, asOwner, signIn } from "./fixtures/admin-client.ts";
import { LocalD1, migratedDatabase } from "./fixtures/local-d1.ts";

// Companies, postings and the search notes over the contract and a migrated
// database: what is saved is read again with the next request.

const bindings = vi.hoisted((): { DB?: unknown } => ({}));
vi.mock("../src/bindings.ts", () => ({ getBindings: async () => bindings }));
vi.mock("../src/env.ts", async () => ({ env: (await import("./fixtures/env.ts")).testEnv }));

const COMPANY = {
  name: "Acme GmbH",
  field: "ai",
  headquarters: "DE",
  funding: "vc",
  website: "https://acme.example",
  note: " Nice. ",
};

let sqlite = migratedDatabase();

beforeEach(() => {
  sqlite = migratedDatabase();
  bindings.DB = new LocalD1(sqlite);
  signIn(sqlite);
  sqlite.exec(`
    insert into companies(id,name,key) values ('acme','Acme','acme'), ('other','Other','other');
    insert into job_postings(id,source,external_id,url,company,title) values
      ('web-1','web','1','https://example.com/1','Acme','Engineer'),
      ('web-2','web','2','https://example.com/2','Other','Developer');`);
});

afterEach(() => {
  sqlite.close();
});

async function read(path: string): Promise<unknown> {
  const response = await asOwner("GET", path);

  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control") ?? "").not.toContain("public");

  return response.json();
}

function dump(table: string) {
  return JSON.stringify(sqlite.prepare(`select * from ${table} order by id`).all());
}

function start(name: string) {
  return Effect.runPromise(startCompanyEffect(name).pipe(Effect.provide(DatabaseLive)));
}

describe("companies", () => {
  it("keeps a saved company, trimmed, for the next read", async () => {
    expect((await asOwner("PUT", "/api/admin/companies/acme", COMPANY)).status).toBe(204);
    expect(await read("/api/admin/companies")).toMatchObject([
      { ...COMPANY, id: "acme", note: "Nice." },
      { id: "other", name: "Other" },
    ]);
  });

  it.each([
    [400, "acme", { ...COMPANY, headquarters: "Germany" }, "two-letter country code"],
    [400, "acme", { ...COMPANY, name: "  " }, "needs a name"],
    [400, "Not a slug", COMPANY, "no valid id"],
    [404, "missing", { ...COMPANY, name: "Missing" }, "No company "],
    [409, "acme", { ...COMPANY, name: "Other AG" }, "described already, as "],
  ])("answers %i and writes nothing for %s", async (status, id, body, message) => {
    const before = dump("companies");
    const response = await asOwner("PUT", `/api/admin/companies/${encodeURIComponent(id)}`, body);

    expect(response.status).toBe(status);
    expect(await response.text()).toContain(message);
    expect(dump("companies")).toBe(before);
  });

  it("starts one under a free id, and refuses a name that is there", async () => {
    // The slug is taken, the name isn't.
    sqlite.exec("update companies set name='Renamed', key='renamed' where id='acme'");
    expect(await start("Acme")).toBe("acme-2");
    await expect(start("Acme GmbH")).rejects.toThrow("described already");
  });

  it("deletes one once, and its postings stay", async () => {
    expect((await asOwner("DELETE", "/api/admin/companies/acme")).status).toBe(204);
    expect((await asOwner("DELETE", "/api/admin/companies/acme")).status).toBe(404);
    expect(await read("/api/admin/companies")).toMatchObject([{ id: "other" }]);
    expect(await read("/api/admin/postings")).toHaveLength(2);
  });
});

describe("postings", () => {
  it("changes the status of the ones named, kept for the next read", async () => {
    const change = { ids: ["web-1", "gone"], status: "dismissed" };

    expect((await asOwner("POST", "/api/admin/postings/status", change)).status).toBe(204);
    expect(await read("/api/admin/postings")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "web-1", status: "dismissed" }),
        expect.objectContaining({ id: "web-2", status: "new" }),
      ]),
    );
  });

  it("refuses a status there is none of, without a write", async () => {
    const before = dump("job_postings");
    const change = { ids: ["web-1"], status: "applied" };

    expect((await asOwner("POST", "/api/admin/postings/status", change)).status).toBe(400);
    expect(dump("job_postings")).toBe(before);
  });

  it("deletes one, and the application made from it stays and forgets it", async () => {
    sqlite.exec(
      "insert into applications(id,company,posting_id,status) values ('one','Acme','web-1','applied')",
    );
    expect(await read("/api/admin/postings")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "web-1",
          applicationId: "one",
          applicationStatus: "applied",
        }),
      ]),
    );

    expect((await asOwner("DELETE", "/api/admin/postings/web-1")).status).toBe(204);
    expect((await asOwner("DELETE", "/api/admin/postings/web-1")).status).toBe(404);
    expect(await read("/api/admin/postings")).toMatchObject([{ id: "web-2" }]);
    expect(sqlite.prepare("select id, posting_id from applications").all()).toEqual([
      { id: "one", posting_id: null },
    ]);
  });
});

describe("search notes", () => {
  it("are empty until written, then kept, with the model that reads them", async () => {
    sqlite.exec("delete from job_search");
    const model = "@cf/google/gemma-4-26b-a4b-it";

    expect(await read("/api/admin/job-search")).toEqual({ notes: "", updatedAt: "", model });

    for (const notes of ["Remote.", " Remote, in Berlin. "]) {
      // oxlint-disable-next-line no-await-in-loop -- the second write replaces the first
      expect((await asOwner("PUT", "/api/admin/job-search", { notes })).status).toBe(204);
    }

    const written = await read("/api/admin/job-search");

    expect(written).toMatchObject({ notes: "Remote, in Berlin.", model });
    expect(written).not.toMatchObject({ updatedAt: "" });
    expect((await asOwner("PUT", "/api/admin/job-search", { notes: 5 })).status).toBe(400);
    expect(await read("/api/admin/job-search")).toEqual(written);
  });
});

it.each([
  ["GET", "/api/admin/companies"],
  ["GET", "/api/admin/postings"],
  ["GET", "/api/admin/job-search"],
  ["PUT", "/api/admin/companies/acme", COMPANY],
  ["DELETE", "/api/admin/companies/acme"],
  ["POST", "/api/admin/postings/status", { ids: ["web-1"], status: "dismissed" }],
  ["DELETE", "/api/admin/postings/web-1"],
  ["PUT", "/api/admin/job-search", { notes: "x" }],
])("%s %s is refused without a session and does nothing", async (method, path, body?: unknown) => {
  const before = ["companies", "job_postings", "job_search"].map(dump);
  const response = await asAnyone(method, path, body);

  expect(response.status).toBe(401);
  expect(["companies", "job_postings", "job_search"].map(dump)).toEqual(before);
});
