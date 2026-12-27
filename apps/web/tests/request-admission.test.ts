import { describe, expect, it } from "vitest";
import { admitRequest, requestOperation } from "../src/server/request-admission";

describe("request admission", () => {
  it.each([
    ["GET", "/auth/google", "OAUTH_START"],
    ["HEAD", "/auth/google", "OAUTH_START"],
    ["POST", "/api/auth/sign-in/social", "OAUTH_START"],
    ["GET", "/api/auth/callback/google", "AUTH"],
    ["POST", "/api/auth/sign-out", "AUTH"],
    ["GET", "/api/auth", "AUTH"],
    ["GET", "/api/admin/page-checks", "CRON"],
    ["HEAD", "/api/desk/page-checks", "CRON"],
    ["POST", "/api/collectors/mail", "COLLECTOR"],
    ["POST", "/api/collectors/mail/extra", "BROWSER_WRITE"],
    ["DELETE", "/api/collectors/mail", "BROWSER_WRITE"],
    ["POST", "/api/admin/page-checks", "BROWSER_WRITE"],
    ["POST", "/_server", "BROWSER_WRITE"],
    ["PATCH", "/admin/cvs", "BROWSER_WRITE"],
    ["UNRECOGNIZED", "/auth/google", "BROWSER_WRITE"],
    ["GET", "/api/collectors/mail", undefined],
    ["GET", "/curriculum", undefined],
    ["OPTIONS", "/_server", undefined],
  ] as const)("classifies %s %s", (method, path, operation) => {
    expect(requestOperation(method, path)).toBe(operation);
  });
});

const origin = "https://christophstach.dev";
const headers = {
  authorization: "Bearer private-token",
  cookie: "session=private-cookie",
  "cf-connecting-ip": "203.0.113.1",
  "x-forwarded-for": "forged",
};
const allows = { limit: async () => ({ success: true }) };

describe("Worker rate limits", () => {
  it("uses independent client and operation keys without credentials or forwarded IPs", async () => {
    const keys: string[] = [];
    const limiter = {
      limit: async ({ key }: { key: string }) => {
        keys.push(key);
        return { success: !key.includes("COLLECTOR") };
      },
    };
    const bindings = { LIMIT_COLLECTOR: limiter, LIMIT_OAUTH_START: limiter };
    const push = new Request(`${origin}/api/collectors/mail`, {
      method: "POST",
      headers,
      body: "{}",
    });
    const result = await admitRequest(push, "production", bindings);
    if (!(result instanceof Response)) {
      throw new TypeError("Exhausted quota passed admission.");
    }
    expect(result.status).toBe(429);
    expect(result.headers.get("Retry-After")).toBe("60");
    expect(await result.json()).toEqual({ code: "RATE_LIMITED" });
    expect(push.bodyUsed).toBe(false);

    const signIn = new Request(`${origin}/auth/google`, { headers });
    expect(await admitRequest(signIn, "production", bindings)).toBe(signIn);
    expect(keys).toEqual([
      "production:COLLECTOR:203.0.113.1",
      "production:OAUTH_START:203.0.113.1",
    ]);
  });

  it.each([
    {},
    {
      LIMIT_AUTH: {
        limit: async () => {
          throw new Error(headers.authorization);
        },
      },
    },
    { LIMIT_AUTH: { limit: async () => ({ success: "false" }) } },
  ])("fails closed and returns a safe 503 on missing or broken bindings", async (bindings) => {
    const request = new Request(`${origin}/api/auth/sign-out`, {
      method: "POST",
      headers: { ...headers, origin },
      body: "{}",
    });
    const response = await admitRequest(request, "production", bindings);
    if (!(response instanceof Response)) {
      throw new TypeError("Unavailable limiter passed admission.");
    }
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: "RATE_LIMIT_UNAVAILABLE" });
    expect(request.bodyUsed).toBe(false);
  });
});

describe.each([
  ["/api/auth/sign-out", 65536, "LIMIT_AUTH"],
  ["/_server", 2097152, "LIMIT_BROWSER_WRITE"],
  ["/api/collectors/mail", 8388608, "LIMIT_COLLECTOR"],
] as const)("request bytes for %s", (path, limit, binding) => {
  const options = {
    method: "POST",
    headers: { ...headers, origin, "content-type": "application/json" },
  };
  const submit = (request: Request) => admitRequest(request, "production", { [binding]: allows });

  it.each([-1, 0])("replays valid JSON at the inclusive boundary (%i)", async (offset) => {
    const body = '{"messages":[]}'.padEnd(limit + offset);
    const result = await submit(new Request(origin + path, { ...options, body }));
    expect(result).toBeInstanceOf(Request);
    expect(result.headers.get("authorization")).toBe(headers.authorization);
    expect(await result.json()).toEqual({ messages: [] });
  });

  it("rejects declared overflow before reading", async () => {
    const request = new Request(origin + path, {
      ...options,
      headers: { ...options.headers, "content-length": String(limit + 1) },
      body: "{}",
    });
    const result = await submit(request);
    expect(result).toMatchObject({ status: 413 });
    expect(request.bodyUsed).toBe(false);
  });

  it.each([undefined, "2"])(
    "stops a chunked body, declared length %s, before dispatch",
    async (length) => {
      let cancelled = false;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(limit));
          controller.enqueue(new Uint8Array(1));
        },
        cancel() {
          cancelled = true;
        },
      });
      const init = { ...options, body, duplex: "half" };
      const request = new Request(origin + path, init);
      if (length !== undefined) {
        request.headers.set("content-length", length);
      }
      const result = await submit(request);
      expect(result).toMatchObject({ status: 413 });
      expect(await result.json()).toEqual({ code: "BODY_TOO_LARGE" });
      expect(cancelled).toBe(true);
    },
  );
});

describe("origin policy", () => {
  it.each([
    [origin, "production", origin, true],
    [origin, "production", "", false],
    [origin, "production", "null", false],
    [origin, "production", `${origin}.example`, false],
    [origin, "production", `${origin}:8443`, false],
    ["https://untrusted.example", "production", "https://untrusted.example", false],
    [origin, "staging", origin, false],
    ["https://staging.christophstach.dev", "staging", "https://staging.christophstach.dev", true],
    ["http://localhost:3000", "dev", "http://localhost:3000", true],
    ["http://localhost:3000", "dev", "http://localhost:3001", false],
  ] as const)("checks %s (%s) against %s", async (base, stage, source, allowed) => {
    const check = async (path: string) => {
      const request = new Request(base + path, {
        method: "POST",
        headers: source ? { origin: source } : {},
        body: "{}",
      });
      const result = await admitRequest(request, stage, {
        LIMIT_AUTH: allows,
        LIMIT_OAUTH_START: allows,
        LIMIT_BROWSER_WRITE: allows,
      });
      if (allowed) {
        expect(result).toBeInstanceOf(Request);
      } else {
        expect(result).toMatchObject({ status: 403 });
        expect(request.bodyUsed).toBe(false);
      }
    };
    await Promise.all(["/_server", "/api/auth/sign-out", "/api/auth/sign-in/social"].map(check));
  });

  it("passes OAuth state and machine credentials to their handlers without an Origin", async () => {
    const auth = new Request(`${origin}/api/auth/callback/google?state=state&code=code`, {
      headers,
    });
    const cron = new Request(`${origin}/api/desk/page-checks`, { headers });
    const push = new Request(`${origin}/api/collectors/mail`, {
      method: "POST",
      headers,
      body: "{}",
    });
    const bindings = { LIMIT_AUTH: allows, LIMIT_CRON: allows, LIMIT_COLLECTOR: allows };
    expect(await admitRequest(auth, "production", bindings)).toBe(auth);
    expect(await admitRequest(cron, "production", bindings)).toBe(cron);
    const accepted = await admitRequest(push, "production", bindings);
    expect(accepted.headers.get("authorization")).toBe(headers.authorization);
    expect(await accepted.text()).toBe("{}");
  });
});
