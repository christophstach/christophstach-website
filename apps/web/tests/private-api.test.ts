import { createHash } from "node:crypto";
import apiWorker from "@christophstach/api/worker";
import { isResponseEnvelope } from "@solidjs/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ownerCookie, signIn } from "../../api/tests/fixtures/admin-client.ts";
import { LocalD1, migratedDatabase } from "../../api/tests/fixtures/local-d1.ts";
import { callApi } from "../src/server/private-api.ts";
import { signOut } from "../src/server/sign-out.ts";
import { type Render, visit } from "./fixtures/visit.ts";

// The site in front of the API: its whole middleware, and the API Worker as the
// service binding reaches it. Only GitHub is played.

const OWNER_ID = 42;
const PUSH_SECRET = "local-push-secret";
const CRON_SECRET = "local-cron-test-secret";
const origin = "https://christophstach.dev";

const state = vi.hoisted(() => {
  // Better Auth checks no origin when it finds itself in a test.
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("TEST", "");
  const api: { DB?: unknown } = {};
  const allow = { limit: async () => ({ success: true }) };
  const site: Record<string, unknown> = {
    APP_STAGE: "production",
    WEB_BUILD_ID: "web-build",
    LIMIT_AUTH: allow,
    LIMIT_OAUTH_START: allow,
    LIMIT_CRON: allow,
    LIMIT_COLLECTOR: allow,
    LIMIT_BROWSER_WRITE: allow,
    API: { fetch: async (request: Request) => apiFetch(request) },
  };
  return { api, site };
});

vi.mock("/@id/cloudflare:workers", () => ({ env: state.site }));
vi.mock("@christophstach/api/bindings", () => ({ getBindings: async () => state.api }));
vi.mock("@christophstach/api/env", async () => ({
  env: {
    ...(await import("../../api/tests/fixtures/env.ts")).testEnv,
    CRON_SECRET: "local-cron-test-secret",
  },
}));

const apiFetch = vi.fn<(request: Request) => Promise<Response>>();
let sqlite = migratedDatabase();

beforeEach(() => {
  sqlite = migratedDatabase();
  state.api.DB = new LocalD1(sqlite);
  apiFetch.mockReset();
  apiFetch.mockImplementation((request) => apiWorker.fetch(request, {}, { waitUntil: () => {} }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  sqlite.close();
});

const page: Render = () => new Response("page", { status: 404 });
const unreachable: Render = () => {
  throw new Error("The request reached the page render.");
};

function ask(path: string, init: RequestInit = {}, render: Render = page): Promise<Response> {
  return visit(new Request(`${origin}${path}`, { redirect: "manual", ...init }), render);
}

/** What the API is asked for next, instead of being asked. */
function playApi(answer: () => Response | Promise<Response>): Request[] {
  const asked: Request[] = [];
  apiFetch.mockImplementation(async (request) => {
    asked.push(request);
    return answer();
  });
  return asked;
}

function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((entry) => entry.split(";")[0])
    .join("; ");
}

function count(table: "user" | "session" | "job_postings"): unknown {
  return sqlite.prepare(`select count(*) as n from ${table}`).get()?.n;
}

/** Follows the sign-in link and comes back as GitHub's cross-site navigation does. */
async function signInAs(id: number, changeState = (value: string) => value): Promise<Response> {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : input);
    switch (url.pathname) {
      case "/login/oauth/access_token":
        return Response.json({ access_token: "mock-token", token_type: "bearer" });
      case "/user":
        return Response.json({ id, login: "someone", name: "Someone", email: "one@example.com" });
      case "/user/emails":
        return Response.json([{ email: "one@example.com", primary: true, verified: true }]);
      default:
        throw new Error("Unexpected provider endpoint.");
    }
  });

  const login = await ask("/auth/github", {}, unreachable);
  expect(login.status).toBe(302);
  const github = new URL(login.headers.get("location") ?? "");
  expect(github.origin).toBe("https://github.com");
  expect(github.searchParams.get("redirect_uri")).toBe(`${origin}/api/auth/callback/github`);
  const query = new URLSearchParams({
    state: changeState(github.searchParams.get("state") ?? ""),
    code: "mock-code",
  });
  return ask(`/api/auth/callback/github?${query}`, {
    headers: {
      cookie: cookiesOf(login),
      referer: "https://github.com/",
      "sec-fetch-site": "cross-site",
      "sec-fetch-mode": "navigate",
      "sec-fetch-dest": "document",
    },
  });
}

describe("signing in", () => {
  it("brings the owner through GitHub's cross-site callback, first and later times", async () => {
    const first = await signInAs(OWNER_ID);
    expect(first.status).toBe(302);
    expect(first.headers.get("location")).toMatch(/\/admin$/u);
    expect(first.headers.getSetCookie().length).toBeGreaterThan(1);
    const headers = { cookie: cookiesOf(first) };
    expect(await (await ask("/admin", { headers })).text()).toBe("page");
    expect((await ask("/login", { headers })).headers.get("location")).toBe(`${origin}/admin`);

    const second = await signInAs(OWNER_ID);
    expect(second.headers.get("location")).toMatch(/\/admin$/u);
    expect(count("user")).toBe(1);
    expect(count("session")).toBe(2);
  });

  it("sends any other GitHub account back to the login page without a user or session", async () => {
    const result = await signInAs(7);
    expect(result.status).toBe(302);
    const location = new URL(result.headers.get("location") ?? "", origin);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.getAll("error")).toEqual(["forbidden"]);
    expect(cookiesOf(result)).not.toContain("session_token=");
    expect(count("user")).toBe(0);
    expect(count("session")).toBe(0);
  });

  it("refuses a callback whose state was changed", async () => {
    const result = await signInAs(OWNER_ID, (value) => `${value}x`);
    expect(result.headers.get("location")).not.toMatch(/\/admin$/u);
    expect(cookiesOf(result)).not.toContain("session_token=");
    expect(count("session")).toBe(0);
  });
});

describe("a machine's request", () => {
  it.each(["/api/admin/page-checks", "/api/desk/page-checks"])(
    "to %s needs the bearer secret even with the owner's cookie",
    async (path) => {
      signIn(sqlite);
      const cookie = await ownerCookie();
      const statusOf = async (authorization: string) =>
        (await ask(path, { headers: { authorization, origin, cookie } }, unreachable)).status;

      expect(await statusOf("")).toBe(401);
      expect(await statusOf("Bearer invalid")).toBe(401);
      // Past the secret: without a browser there is nothing to check pages with.
      expect(await statusOf(`Bearer ${CRON_SECRET}`)).not.toBe(401);
    },
  );

  it.each([
    ["an active collector's secret", "mail", PUSH_SECRET, 200, 1],
    ["a wrong secret", "mail", "wrong", 401, 0],
    ["no secret", "mail", "", 401, 0],
    ["an unknown collector", "missing", PUSH_SECRET, 401, 0],
    ["a paused collector", "paused", PUSH_SECRET, 409, 0],
  ])(
    "without an Origin is answered by its credential: %s",
    async (_, id, secret, status, stored) => {
      const hash = createHash("sha256").update(PUSH_SECRET).digest("hex");
      sqlite
        .prepare(
          `insert into collectors (id, type, label, active, secret_hash)
         values ('mail', 'linkedin-email', 'Mail', 1, ?), ('paused', 'linkedin-email', 'Paused', 0, ?)`,
        )
        .run(hash, hash);
      vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
      const plain =
        "Engineer\nExample GmbH\nBerlin\nView job: https://www.linkedin.com/comm/jobs/view/4000000001/";
      const response = await ask(
        `/api/collectors/${id}`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            // A browser session never stands in for the collector's own secret.
            cookie: "better-auth.session_token=browser",
            ...(secret === "" ? {} : { authorization: `Bearer ${secret}` }),
          },
          body: JSON.stringify({ messages: [{ subject: "Jobs", plain, date: "2026-01-02" }] }),
        },
        unreachable,
      );
      expect(response.status).toBe(status);
      expect(await response.text()).not.toContain(PUSH_SECRET);
      expect(count("job_postings")).toBe(stored);
    },
  );
});

describe("the API's public addresses", () => {
  it.each([
    ["GET", "/api/cv-home"],
    ["GET", "/api/cv-website"],
    ["GET", "/sitemap.xml"],
    ["GET", "/christoph-stach-cv.pdf"],
    ["GET", "/auth/github"],
    ["GET", "/auth/dev"],
    ["GET", "/api/admin/cv/general"],
    ["GET", "/api/admin/cover-letters/one/pdf"],
    ["GET", "/api/admin/applications/one/sent-cv"],
    ["GET", "/api/admin/applications/one/sent-letters/two"],
    ["GET", "/api/admin/page-checks"],
    ["GET", "/api/desk/page-checks"],
    ["POST", "/api/collectors/mail"],
    ["GET", "/api/auth"],
    ["GET", "/api/auth/get-session"],
    ["POST", "/api/auth/sign-out"],
    ["POST", "/api/auth/unused/path"],
  ])("hand on %s %s with its query", async (method, path) => {
    const asked = playApi(() => new Response("answer"));
    const response = await ask(`${path}?a=1`, { method, headers: { origin } }, unreachable);

    expect(await response.text()).toBe("answer");
    expect(asked.map(({ url }) => url)).toEqual([`${origin}${path}?a=1`]);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it.each([
    ["GET", "/api/admin/session"],
    ["GET", "/api/admin/user"],
    ["GET", "/api/admin/cvs"],
    ["PUT", "/api/admin/profile"],
    ["POST", "/api/admin/postings"],
    ["GET", "/api/public/primary-cv"],
    ["GET", "/api/public/home"],
    ["GET", "/api/collectors/mail"],
    ["POST", "/api/cv-home"],
    ["GET", "/api/admin/cv/general/more"],
    ["GET", "/api/unknown"],
  ])("aren't %s %s, not even for the owner", async (method, path) => {
    const asked = playApi(() => Response.json("private"));
    signIn(sqlite);
    const headers = { origin, cookie: await ownerCookie() };
    const response = await ask(path, { method, headers });

    expect(response.status).toBe(404);
    expect(await response.text()).toBe("page");
    expect(asked).toEqual([]);
  });
});

describe("a request handed on", () => {
  it("is the one admission let through, without what a client says for our own parts", async () => {
    const asked = playApi(() => Response.json({}));
    await ask("/api/collectors/mail", {
      method: "POST",
      headers: {
        authorization: "Bearer secret",
        cookie: "color-mode=dark",
        "cf-connecting-ip": "203.0.113.1",
        "content-type": "application/json",
        forwarded: "host=evil.example",
        "x-forwarded-host": "evil.example",
        "x-forwarded-proto": "http",
        "x-original-url": "/api/admin/session",
        "x-http-method-override": "DELETE",
        "x-internal-user": "42",
      },
      body: '{"messages":[]}',
    });
    const [request] = asked;

    expect(await request?.text()).toBe('{"messages":[]}');
    expect([...(request?.headers.keys() ?? [])].toSorted()).toEqual([
      "authorization",
      "cf-connecting-ip",
      "content-type",
      "cookie",
    ]);
  });

  it.each([
    ["another site's write", "/api/auth/sign-out", { origin: "https://evil.example" }, 403],
    ["a body over the limit", "/api/collectors/mail", { "content-length": "99999999" }, 413],
  ])("never is %s", async (_name, path, headers, status) => {
    const asked = playApi(() => new Response("answer"));
    const response = await ask(path, { method: "POST", headers, body: "{}" }, unreachable);

    expect(response.status).toBe(status);
    expect(asked).toEqual([]);
  });

  it("comes back with its redirect unfollowed and each cookie apart", async () => {
    const asked = playApi(() => {
      const headers = new Headers({ location: "https://github.com/login" });
      headers.append("set-cookie", "a=1; Expires=Sat, 26 Dec 2026 10:00:00 GMT");
      headers.append("set-cookie", "b=2; HttpOnly");
      return new Response(null, { status: 302, headers });
    });
    const response = await ask("/auth/github", {}, unreachable);

    expect(asked[0]?.redirect).toBe("manual");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://github.com/login");
    expect(response.headers.getSetCookie()).toEqual([
      "a=1; Expires=Sat, 26 Dec 2026 10:00:00 GMT",
      "b=2; HttpOnly",
    ]);
  });
});

describe("the admin's pages", () => {
  it("send nobody to the login page without asking the API", async () => {
    const response = await ask("/admin/cvs", {}, unreachable);

    expect(response.headers.get("location")).toBe(`${origin}/login`);
    expect(apiFetch).not.toHaveBeenCalled();
    expect(await (await ask("/login")).text()).toBe("page");
  });

  it("send a session that ran out to the login page", async () => {
    signIn(sqlite);
    sqlite.exec("update session set expires_at=1000");
    const response = await ask("/admin", { headers: { cookie: await ownerCookie() } }, unreachable);

    expect(response.headers.get("location")).toBe(`${origin}/login`);
  });

  it.each([
    ["is down", () => void apiFetch.mockRejectedValue(new Error("private-value"))],
    ["can't read its database", () => delete state.api.DB],
  ])("say so when the API %s, and don't call the owner a stranger", async (_name, fail) => {
    signIn(sqlite);
    const headers = { cookie: await ownerCookie() };
    fail();
    const admin = await ask("/admin", { headers }, unreachable);

    expect(admin.status).toBe(503);
    expect(admin.headers.get("location")).toBeNull();
    expect(admin.headers.get("cache-control")).toBe("private, no-store");
    expect(await admin.text()).not.toContain("private-value");
    expect(await (await ask("/login", { headers })).text()).toBe("page");
  });
});

/** Runs `call` where a server function would, for this cookie. */
async function within<A>(cookie: string, call: () => Promise<A>): Promise<A> {
  const answers: A[] = [];
  await ask("/some-page", { headers: { cookie } }, async () => {
    answers.push(await call());
    return new Response();
  });
  const [answer] = answers;
  if (answer === undefined) {
    throw new Error("No answer.");
  }
  return answer;
}

const user = () => callApi((api) => api.adminReads.user());
const deleteMissing = () =>
  callApi((api) => api.adminWrites.deleteCv({ params: { id: "nothing" } }));

describe("a server function's call", () => {
  it("carries the visitor's session, each visitor's own", async () => {
    signIn(sqlite);
    await expect(within(await ownerCookie(), user)).resolves.toMatchObject({ githubId: OWNER_ID });
    await expect(within("color-mode=dark", user)).rejects.toMatchObject({ status: 401 });
  });

  it("that signs out ends the session and takes each cookie along", async () => {
    signIn(sqlite);
    const envelopes: unknown[] = [];
    const headers = { origin, cookie: await ownerCookie() };
    await ask("/some-page", { method: "POST", headers }, async () => {
      envelopes.push(await signOut());
      return new Response();
    });
    const [answer] = envelopes;

    expect(count("session")).toBe(0);
    // Solid answers with the headers of the envelope a server function returns.
    expect(isResponseEnvelope(answer) && answer.headers.getSetCookie()).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/session_token=;.*Max-Age=0/u),
        expect.stringMatching(/session_data=;.*Max-Age=0/u),
      ]),
    );
  });

  it("keeps the API's status and words", async () => {
    signIn(sqlite);
    const cookie = await ownerCookie();
    await expect(within(cookie, deleteMissing)).rejects.toMatchObject({
      name: "HttpError",
      status: 404,
      message: 'No CV "nothing".',
    });
  });

  it("fails without private details when the API can't be reached", async () => {
    apiFetch.mockRejectedValue(new Error("private-value"));
    const error = await within("", () => callApi((api) => api.publicData.home())).catch(
      (failure: unknown) => failure,
    );

    expect(error).toMatchObject({ name: "HttpError", status: 503 });
    expect(String(error)).not.toContain("private-value");
  });
});
