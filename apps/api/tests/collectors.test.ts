import { CollectorSecretSchema } from "@christophstach/contracts/schemas/answers";
import { Schema } from "effect";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asAnyone, asOwner, handler, ownerCookie, signIn } from "./fixtures/admin-client.ts";
import { LocalD1, migratedDatabase } from "./fixtures/local-d1.ts";

// Collectors over the contract and a migrated database: their secrets, what
// they are sent, and the admin's writes. Every other site is a stand-in.

const bindings = vi.hoisted((): { DB?: unknown } => ({}));
vi.mock("../src/bindings.ts", () => ({ getBindings: async () => bindings }));
vi.mock("../src/env.ts", async () => ({ env: (await import("./fixtures/env.ts")).testEnv }));

const BOARD = {
  provider: "lever",
  board: "acme",
  company: "Acme",
  titleIncludes: ["engineer"],
  titleExcludes: [],
  locations: [],
};
const MAIL = {
  messages: [
    {
      subject: "Jobs",
      plain:
        "Engineer\nExample GmbH\nBerlin\nView job: https://www.linkedin.com/comm/jobs/view/4000000001/",
      date: "2026-01-02",
    },
  ],
};

let sqlite = migratedDatabase();
/** What Acme's board lists. */
let listed: { id: string; text: string }[] = [];

beforeEach(() => {
  sqlite = migratedDatabase();
  bindings.DB = new LocalD1(sqlite);
  signIn(sqlite);
  sqlite.exec("delete from collectors; delete from job_postings");
  listed = [];
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const { hostname } = new URL(input);

    if (hostname === "yc-oss.github.io") {
      return Response.json([]);
    }

    return hostname === "api.lever.co"
      ? Response.json(
          listed.map(({ id, text }) => ({
            id,
            text,
            hostedUrl: `https://jobs.lever.co/acme/${id}`,
            descriptionPlain: "Ad text",
          })),
        )
      : new Response("", { status: 404 });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  sqlite.close();
});

const decodeSecret = Schema.decodeUnknownSync(CollectorSecretSchema);

async function secretOf(response: Response): Promise<string> {
  return decodeSecret(await response.json()).secret;
}

async function create(id: string, body: unknown): Promise<string> {
  const response = await asOwner("POST", `/api/admin/collectors/${id}`, body);

  expect(response.status).toBe(200);

  return secretOf(response);
}

const createMail = () => create("mail", { type: "linkedin-email", label: "Mail" });
const runBoard = () => asOwner("POST", "/api/admin/collectors/acme/run");
const createBoard = () => create("acme", { type: "ats-board", label: "Acme", board: BOARD });

function push(id: string, secret: string, body: unknown = MAIL) {
  return asAnyone("POST", `/api/collectors/${id}`, body, { authorization: `Bearer ${secret}` });
}

function pushRaw(id: string, headers: Record<string, string>, body: string) {
  return handler(
    new Request(`https://christophstach.dev/api/collectors/${id}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body,
    }),
  );
}

async function collectors(): Promise<unknown> {
  return (await asOwner("GET", "/api/admin/collectors")).json();
}

function dump() {
  return JSON.stringify(
    ["collectors", "job_postings", "companies"].map((table) =>
      sqlite.prepare(`select * from ${table} order by id`).all(),
    ),
  );
}

describe("a sender", () => {
  it("without the secret can't tell a collector from none, whatever it sends", async () => {
    await createMail();
    await createBoard();
    const before = dump();
    const cookie = await ownerCookie();
    const senders = [
      {},
      { authorization: "Bearer wrong" },
      { authorization: "Bearer " },
      { authorization: "Basic wrong" },
      // The owner's session is no secret either.
      { cookie },
    ];
    const answers = await Promise.all(
      ["mail", "acme", "missing"].flatMap((id) =>
        senders.flatMap((headers) =>
          ["{", "[]", JSON.stringify(MAIL)].map(async (body) => {
            const response = await pushRaw(id, headers, body);

            return `${response.status} ${await response.text()} ${[...response.headers].join()}`;
          }),
        ),
      ),
    );

    expect(answers).toHaveLength(45);
    expect(new Set(answers).size).toBe(1);
    expect(answers[0]).toMatch(/^401 Unauthorized\. /u);
    expect(dump()).toBe(before);
  });

  it("with the secret has its jobs stored once, and gets the run's numbers", async () => {
    const secret = await createMail();
    const first = await push("mail", secret);

    expect(first.status).toBe(200);
    expect(first.headers.get("cache-control")).toBe("private, no-store");
    expect(await first.json()).toEqual({ found: 1, added: 1, closed: 0 });
    expect(await (await push("mail", secret)).json()).toEqual({ found: 1, added: 0, closed: 0 });
    expect(await collectors()).toMatchObject([
      { id: "mail", lastFound: 1, lastAdded: 0, lastError: "", postings: 1 },
    ]);
  });

  it.each([
    ["{", "The body is no JSON."],
    ['{"messages":1}', "Send { messages:"],
  ])("with the secret learns what is wrong with %s, in plain text", async (body, message) => {
    const secret = await createMail();
    const response = await pushRaw("mail", { authorization: `Bearer ${secret}` }, body);

    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toContain("text/plain");
    expect(await response.text()).toContain(message);
    expect(sqlite.prepare("select last_error from collectors").get()?.last_error).toContain(
      message,
    );
    expect(await collectors()).toMatchObject([{ postings: 0 }]);
  });

  it("is refused while the collector is paused", async () => {
    const secret = await createMail();
    const change = { label: "Mail", active: false };

    expect((await asOwner("PATCH", "/api/admin/collectors/mail", change)).status).toBe(204);

    const response = await push("mail", secret);

    expect(response.status).toBe(409);
    expect(await response.text()).toBe('Collector "mail" is paused.');
  });

  it("opens no admin operation with it", async () => {
    const authorization = `Bearer ${await createMail()}`;
    const answers = await Promise.all([
      asAnyone("GET", "/api/admin/collectors", undefined, { authorization }),
      asAnyone("POST", "/api/admin/postings/score", undefined, { authorization }),
      asAnyone("GET", "/api/admin/page-checks", undefined, { authorization }),
    ]);

    // No schedule is set up here, so that one doesn't exist.
    expect(answers.map((response) => response.status)).toEqual([401, 401, 404]);
  });
});

describe("the admin", () => {
  it("sees a secret once; a new one ends the old", async () => {
    const old = await createMail();

    expect(old).not.toBe("");
    expect(JSON.stringify(await collectors())).not.toMatch(/secret/iu);
    expect(dump()).not.toContain(old);

    const secret = await secretOf(await asOwner("POST", "/api/admin/collectors/mail/secret"));

    expect((await push("mail", old)).status).toBe(401);
    expect((await push("mail", secret)).status).toBe(200);
  });

  it("runs a board: keeps what passes the filter, closes what it no longer lists", async () => {
    expect(await createBoard()).toBe("");
    listed = [
      { id: "a", text: "Engineer" },
      { id: "b", text: "Recruiter" },
    ];

    expect(await (await runBoard()).json()).toEqual({ found: 1, added: 1, closed: 0 });
    // An empty board most likely moved: that closes nothing.
    listed = [];
    expect(await (await runBoard()).json()).toEqual({ found: 0, added: 0, closed: 0 });
    listed = [{ id: "b", text: "Recruiter" }];
    expect(await (await runBoard()).json()).toEqual({ found: 0, added: 0, closed: 1 });
    expect(await (await asOwner("GET", "/api/admin/postings")).json()).toMatchObject([
      { title: "Engineer", status: "dismissed", description: "Ad text" },
    ]);
  });

  it("reads a collector's postings again from what it was sent", async () => {
    await push("mail", await createMail());
    sqlite.exec("update job_postings set location=''");
    expect(await (await asOwner("POST", "/api/admin/collectors/mail/reread")).json()).toEqual({
      read: 1,
    });
    expect(sqlite.prepare("select location from job_postings").get()?.location).toBe("Berlin");
  });

  it("deletes one, and its postings stay", async () => {
    await push("mail", await createMail());
    expect((await asOwner("DELETE", "/api/admin/collectors/mail")).status).toBe(204);
    expect((await asOwner("DELETE", "/api/admin/collectors/mail")).status).toBe(404);
    expect(await (await asOwner("GET", "/api/admin/postings")).json()).toMatchObject([
      { collectorId: "", title: "Engineer" },
    ]);
  });

  it.each([
    [400, "POST", "Not a slug", { type: "linkedin-email", label: "Mail" }, "no valid id"],
    [400, "POST", "new", { type: "linkedin-email", label: " " }, "needs a name"],
    [400, "POST", "new", { type: "ats-board", label: "Board" }, "needs its board"],
    [400, "POST", "new", { type: "ats-board", label: "B", board: { ...BOARD, board: "../x" } }, ""],
    [409, "POST", "mail", { type: "linkedin-email", label: "Mail" }, "exists"],
    [400, "PATCH", "mail", { label: "Mail", active: true, board: BOARD }, "has a board"],
    [404, "PATCH", "missing", { label: "Mail", active: true }, "No collector"],
    [400, "POST", "mail/run", undefined, "is sent to"],
    [404, "POST", "missing/run", undefined, "No collector"],
    [400, "POST", "acme/secret", undefined, "has no secret"],
  ])("gets %i for %s %s and nothing is written", async (status, method, path, body, message) => {
    await createMail();
    await createBoard();
    const before = dump();
    const [id = "", ...rest] = path.split("/");
    const address = ["/api/admin/collectors", encodeURIComponent(id), ...rest].join("/");
    const response = await asOwner(method, address, body);

    expect(response.status).toBe(status);
    expect(await response.text()).toContain(message);
    expect(dump()).toBe(before);
  });

  it.each([
    ["GET", ""],
    ["POST", "/mail"],
    ["PATCH", "/mail"],
    ["DELETE", "/mail"],
    ["POST", "/mail/run"],
    ["POST", "/mail/secret"],
    ["POST", "/mail/reread"],
  ])("is the only one who may %s collectors%s", async (method, path) => {
    await createMail();
    const before = dump();

    const body = method === "GET" ? undefined : {};

    expect((await asAnyone(method, `/api/admin/collectors${path}`, body)).status).toBe(401);
    expect(dump()).toBe(before);
  });
});
