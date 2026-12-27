import { makeSignature } from "better-auth/crypto";
import { Effect, Layer } from "effect";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeApi } from "../src/api.ts";
import { readSessionEffect } from "../src/auth/session.ts";
import { Deployment } from "../src/deployment.ts";
import { DatabaseLive } from "../src/effect/db.ts";
import { testEnv } from "./fixtures/env.ts";
import { playGoogle } from "./fixtures/google.ts";
import { LocalD1, migratedDatabase } from "./fixtures/local-d1.ts";

// The API as the site will call it, over the real contract, Better Auth and a
// migrated database. Only Google and Cloudflare's API are played.

const bindings = vi.hoisted((): { DB?: unknown } => {
  // Better Auth checks no origin when it finds itself in a test.
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("TEST", "");
  return {};
});
vi.mock("../src/bindings.ts", () => ({ getBindings: async () => bindings }));
vi.mock("../src/env.ts", async () => ({ env: (await import("./fixtures/env.ts")).testEnv }));

const OWNER = testEnv.ADMIN_GOOGLE_EMAIL;
const ORIGIN = "https://christophstach.dev";
const COOKIE = "__Secure-better-auth.session_token";
const PROFILE = { name: "New name", role: "", location: "", email: "", phone: "", links: [] };

let sqlite = migratedDatabase();

function apiOf(dev: boolean) {
  return makeApi(
    Layer.mergeAll(DatabaseLive, Layer.succeed(Deployment, { dev, webBuild: "web-build" })),
  ).handler;
}

const deployed = apiOf(false);
const local = apiOf(true);

function ask(path: string, init: RequestInit = {}) {
  return deployed(new Request(`${ORIGIN}${path}`, init));
}

beforeEach(() => {
  sqlite = migratedDatabase();
  bindings.DB = new LocalD1(sqlite);
  vi.stubGlobal("fetch", async () => {
    throw new Error("Unexpected fetch.");
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  sqlite.close();
});

function count(table: "user" | "session"): unknown {
  return sqlite.prepare(`select count(*) as n from "${table}"`).get()?.n;
}

function profileName(): unknown {
  return sqlite.prepare("select name from cv_profile").get()?.name;
}

/** A session as it was stored and signed before the move: rows, and a cookie over the token. */
async function storedSession({ email = OWNER, secret = testEnv.SESSION_SECRET } = {}) {
  const token = "a".repeat(64);
  const expires = Date.now() + 86_400_000;

  sqlite.prepare("insert into user(id,name,email,email_verified) values ('u','Me',?,1)").run(email);
  sqlite
    .prepare("insert into session(id,expires_at,token,user_id) values ('s',?,?,'u')")
    .run(expires, token);

  return `${COOKIE}=${encodeURIComponent(`${token}.${await makeSignature(token, secret)}`)}`;
}

function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((entry) => entry.split(";")[0])
    .join("; ");
}

/** Follows the sign-in link to Google and comes back as this account. */
async function signInAs(
  email: string,
  verified = true,
): Promise<{ start: Response; back: Response }> {
  vi.stubGlobal("fetch", playGoogle(email, verified));

  const start = await ask("/auth/google");
  const google = new URL(start.headers.get("location") ?? "");
  const state = encodeURIComponent(google.searchParams.get("state") ?? "");
  const back = await ask(`/api/auth/callback/google?code=mock-code&state=${state}`, {
    headers: { cookie: cookiesOf(start), "sec-fetch-site": "cross-site" },
  });

  return { start, back };
}

describe("signing in", () => {
  it("sends the browser to Google with this site's callback and the state cookie", async () => {
    const { start } = await signInAs(OWNER);
    const google = new URL(start.headers.get("location") ?? "");

    expect(start.status).toBe(302);
    expect(google.origin).toBe("https://accounts.google.com");
    expect(google.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/api/auth/callback/google`);
    expect(cookiesOf(start)).toContain("__Secure-better-auth.");
  });

  it("brings the owner back with every cookie apart, and they open the admin", async () => {
    const { back } = await signInAs(OWNER);
    const cookies = back.headers.getSetCookie();

    expect(back.status).toBe(302);
    expect(back.headers.get("location")).toMatch(/\/admin$/u);
    // The session, its cached copy, and the state that is used up.
    expect(cookies.length).toBeGreaterThan(2);
    expect(new Set(cookies.map((cookie) => cookie.split("=")[0])).size).toBe(cookies.length);
    expect(cookies.find((cookie) => cookie.startsWith(`${COOKIE}=`))).toMatch(
      /; HttpOnly; .*Secure|; Secure; .*HttpOnly/u,
    );

    const user = await ask("/api/admin/user", { headers: { cookie: cookiesOf(back) } });

    expect(user.status).toBe(200);
    expect(await user.json()).toMatchObject({
      email: OWNER,
      name: "Someone",
      avatarUrl: "https://lh3.googleusercontent.com/a/picture",
    });
  });

  it("takes the address in any case, and stays one user next to the server's own", async () => {
    await local(new Request("http://localhost:3000/auth/dev"));
    const { back } = await signInAs("Owner@Example.com");
    const user = await ask("/api/admin/user", { headers: { cookie: cookiesOf(back) } });

    expect(await user.json()).toMatchObject({ email: OWNER, name: "Someone" });
    expect(count("user")).toBe(1);
  });

  it.each([
    ["any other account", "other@example.com", true],
    ["the owner's address when Google hasn't verified it", OWNER, false],
  ])("refuses %s, leaving no user, session or cookie", async (_name, email, verified) => {
    const { back } = await signInAs(email, verified);
    const location = new URL(back.headers.get("location") ?? "", ORIGIN);

    expect(`${location.pathname}${location.search}`).toMatch(/^\/login\?.*error=forbidden/u);
    expect(cookiesOf(back)).not.toContain("session_token=");
    expect(count("user")).toBe(0);
    expect(count("session")).toBe(0);
  });

  it("starts for a script too, with the body as Better Auth reads it", async () => {
    const response = await ask("/api/auth/sign-in/social", {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ provider: "google", callbackURL: "/admin" }),
    });

    expect(await response.text()).toContain("https://accounts.google.com/o/oauth2/v2/auth");
    expect(response.headers.getSetCookie()).not.toHaveLength(0);
  });

  it("without Google works on the local dev server alone", async () => {
    const refused = await Promise.all([
      ask("/auth/dev"),
      deployed(new Request("http://localhost:3000/auth/dev")),
      local(new Request(`${ORIGIN}/auth/dev`)),
    ]);

    for (const response of refused) {
      expect(response.status).toBe(404);
      expect(response.headers.getSetCookie()).toEqual([]);
    }

    expect(count("session")).toBe(0);

    const response = await local(new Request("http://localhost:3000/auth/dev"));

    expect(response.headers.get("location")).toBe("http://localhost:3000/admin");
    const cookie = cookiesOf(response);
    expect(cookie).toMatch(/^better-auth\.session_token=/u);
    const user = await local(
      new Request("http://localhost:3000/api/admin/user", { headers: { cookie } }),
    );
    expect(user.status).toBe(200);
  });

  it("leaves Better Auth's other addresses to it", async () => {
    const cookie = await storedSession();
    const session = await ask("/api/auth/get-session", { headers: { cookie } });

    expect(await session.json()).toMatchObject({ user: { email: OWNER } });
    expect((await ask("/api/auth/ok")).status).toBe(200);
    expect((await ask("/api/auth/no-such-thing")).status).toBe(404);
    expect((await ask("/api/auth/sign-out")).status).toBe(404);
  });
});

describe("a session from before the move", () => {
  it("still opens the admin", async () => {
    const headers = { cookie: `color-mode=dark; ${await storedSession()}` };
    const owner = { email: OWNER, name: "Me", avatarUrl: "" };

    expect(await (await ask("/api/admin/user", { headers })).json()).toEqual(owner);
    expect(await (await ask("/api/admin/session", { headers })).json()).toEqual(owner);
  });

  it.each([
    ["signed with another secret", { secret: "x".repeat(48) }],
    ["of another account", { email: "other@example.com" }],
  ])("%s is nobody's", async (_name, session) => {
    const headers = { cookie: await storedSession(session) };

    expect((await ask("/api/admin/user", { headers })).status).toBe(401);
    expect(await (await ask("/api/admin/session", { headers })).json()).toBeNull();
  });

  it("that ran out is nobody's", async () => {
    const headers = { cookie: await storedSession() };
    sqlite.exec("update session set expires_at=1000");

    expect((await ask("/api/admin/user", { headers })).status).toBe(401);
  });
});

it.each([
  [
    "the binding is gone",
    () => {
      delete bindings.DB;
    },
  ],
  [
    "a query fails",
    () => {
      sqlite.exec("drop table session");
    },
  ],
])("a session isn't ended by the database: %s", async (_name, fail) => {
  const headers = { cookie: await storedSession() };
  fail();

  // A 401 would sign the owner out of the admin, and stop a page check.
  for (const [method, path] of [
    ["GET", "/api/admin/session"],
    ["GET", "/api/admin/user"],
    ["GET", "/api/admin/cv/general"],
    ["POST", "/api/admin/cvs/general/page-check"],
  ] as const) {
    // oxlint-disable-next-line no-await-in-loop -- one shared connection, and a failure names its path
    const response = await ask(path, { method, headers });

    expect(response.status, path).toBe(503);
    // oxlint-disable-next-line no-await-in-loop -- as above
    expect(await response.text(), path).not.toMatch(/session_token|select|no such table/iu);
  }
});

function signOut(cookie: string, origin = ORIGIN) {
  return ask("/api/auth/sign-out", { method: "POST", headers: { cookie, origin } });
}

describe("signing out", () => {
  it("ends the session and clears each cookie", async () => {
    const cookie = await storedSession();
    const response = await signOut(cookie);

    expect(await response.json()).toEqual({ success: true });
    expect(count("session")).toBe(0);

    const cleared = response.headers.getSetCookie();
    expect(cleared.length).toBeGreaterThan(1);
    for (const entry of cleared) {
      expect(entry).toMatch(/^[^=]+=;.*Max-Age=0/u);
    }

    expect((await ask("/api/admin/user", { headers: { cookie } })).status).toBe(401);
  });

  it("clears the cookie even without the database", async () => {
    const cookie = await storedSession();
    delete bindings.DB;
    const response = await signOut(cookie);

    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toContainEqual(
      expect.stringMatching(new RegExp(`^${COOKIE}=;.*Max-Age=0`, "u")),
    );
  });

  it("is refused to another site", async () => {
    const cookie = await storedSession();
    const response = await signOut(cookie, "https://example.com");

    expect(response.status).toBe(403);
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(count("session")).toBe(1);
  });
});

function save(headers: Record<string, string>, body: unknown = PROFILE) {
  return ask("/api/admin/profile", {
    method: "PUT",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("the profile", () => {
  it.each([
    ["nobody", {}],
    ["a machine", { authorization: "Bearer local-purge-token" }],
    ["a made-up cookie", { cookie: `${COOKIE}=token.signature` }],
  ])("is neither read nor written by %s", async (_name, headers) => {
    const before = profileName();
    const read = await ask("/api/admin/profile", { headers });

    expect(read.status).toBe(401);
    expect(await read.json()).toEqual({
      _tag: "UnauthorizedError",
      message: "Sign in to use the admin.",
    });
    expect((await save(headers)).status).toBe(401);
    // Refused before the body is looked at.
    expect((await save(headers, 1)).status).toBe(401);
    expect(profileName()).toBe(before);
  });

  it("is saved by the owner, trimmed, and the public pages are purged for the site's build", async () => {
    const cookie = await storedSession();
    const purged: unknown[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      purged.push(init.body);
      return Response.json({ success: true });
    });
    sqlite.exec("update cvs set page_fills_build='web-build'");

    const response = await save({ cookie }, { ...PROFILE, name: " New name " });

    expect(await response.json()).toEqual(PROFILE);
    expect(await (await ask("/api/admin/profile", { headers: { cookie } })).json()).toEqual(
      PROFILE,
    );
    expect(purged).toEqual([
      JSON.stringify({
        files: [
          `${ORIGIN}/christoph-stach-cv.pdf?build=web-build`,
          `${ORIGIN}/sitemap.xml?build=web-build`,
        ],
      }),
    ]);
    expect(sqlite.prepare("select distinct page_fills_build as b from cvs").all()).toEqual([
      { b: "" },
    ]);
  });

  it("stays as it was when what is sent is wrong", async () => {
    const cookie = await storedSession();
    const before = profileName();
    const response = await save({ cookie }, { ...PROFILE, name: " " });

    expect(response.status).toBe(400);
    expect(await response.text()).toContain("The profile needs a name.");
    expect(profileName()).toBe(before);
  });

  it("answers a failed purge as the other service's fault, after the save", async () => {
    const cookie = await storedSession();
    const response = await save({ cookie });

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      _tag: "UpstreamError",
      message: "Could not purge public cache.",
    });
    expect(profileName()).toBe("New name");
  });
});

it("reads no session without its cookie, and asks no database for it", async () => {
  delete bindings.DB;
  const request = new Request(`${ORIGIN}/admin`, { headers: { cookie: "color-mode=dark" } });

  await expect(Effect.runPromise(readSessionEffect(request))).resolves.toBeUndefined();
});
