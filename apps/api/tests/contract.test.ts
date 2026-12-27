import {
  AdminDocumentSession,
  AdminDocuments,
  AdminReads,
  AdminSession,
  AdminWrites,
  Auth,
  Collectors,
  ConflictError,
  CurrentAdmin,
  ForbiddenError,
  InternalError,
  NotFoundError,
  SchemaFailures,
  UnauthorizedError,
} from "@christophstach/contracts";
import { Effect, Layer, Schema, Stream } from "effect";
import { HttpRouter, HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http";
import { HttpApi, HttpApiBuilder, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SchemaFailuresLive } from "../src/schema-failures.ts";

// The server's side of the contract: stand-in handlers behind the real endpoints
// and middleware, asked over HTTP like the site will ask them.

const owner = { email: "owner@example.com", name: "Owner", avatarUrl: "" };
const write = vi.fn<(notes: string) => void>();

const decodeRefusal = Schema.decodeUnknownSync(
  Schema.TaggedStruct("BadRequestError", { message: Schema.String }),
  { onExcessProperty: "error" },
);

/** Stands for the session lookup: the owner's cookie, another account's, or none. */
const currentAdmin = Effect.gen(function* () {
  const { headers } = yield* HttpServerRequest.HttpServerRequest;

  if (headers["cookie"] === undefined) {
    return yield* new UnauthorizedError({ message: "Sign in to use the admin." });
  }

  if (headers["cookie"] !== "session=owner") {
    return yield* new ForbiddenError({ message: "This account is not allowed." });
  }

  return owner;
});

const Sessions = Layer.mergeAll(
  Layer.succeed(AdminSession, (handler) =>
    Effect.provideServiceEffect(handler, CurrentAdmin, currentAdmin),
  ),
  Layer.succeed(AdminDocumentSession, (handler) =>
    Effect.provideServiceEffect(handler, CurrentAdmin, currentAdmin),
  ),
);

const TestApi = HttpApi.make("api")
  .add(
    HttpApiGroup.make("adminReads").add(
      AdminReads.endpoints.user,
      AdminReads.endpoints.jobSearch,
      AdminReads.endpoints.letterPrint,
    ),
  )
  .add(
    HttpApiGroup.make("adminWrites").add(
      AdminWrites.endpoints.saveJobSearch,
      AdminWrites.endpoints.saveCompany,
      AdminWrites.endpoints.deleteCv,
      AdminWrites.endpoints.deleteProject,
    ),
  )
  .add(HttpApiGroup.make("adminDocuments").add(AdminDocuments.endpoints.cv))
  .add(HttpApiGroup.make("auth").add(Auth.endpoints.googleCallback, Auth.endpoints.signOut))
  .add(Collectors)
  .middleware(SchemaFailures);

const Handlers = Layer.mergeAll(
  HttpApiBuilder.group(TestApi, "adminReads", (handlers) =>
    handlers.handleAll({
      user: () => CurrentAdmin,
      // Breaks its contract where a row was stored by a newer schema, say.
      jobSearch: () =>
        Effect.sync(() =>
          Object.assign({ notes: "private words", updatedAt: "", model: "model" }, badAnswer),
        ),
      letterPrint: ({ params }) =>
        Effect.fail(new NotFoundError({ message: `No cover letter "${params.id}".` })),
    }),
  ),
  HttpApiBuilder.group(TestApi, "adminWrites", (handlers) =>
    handlers.handleAll({
      saveJobSearch: ({ payload }) =>
        Effect.sync(() => {
          write(payload.notes);
        }),
      saveCompany: ({ payload }) =>
        Effect.sync(() => {
          write(payload.name);
        }),
      deleteCv: () => Effect.fail(new ConflictError({ message: "The primary CV stays." })),
      deleteProject: () => Effect.fail(new InternalError({ message: "Could not delete." })),
    }),
  ),
  HttpApiBuilder.group(TestApi, "adminDocuments", (handlers) =>
    handlers.handle("cv", ({ params }) =>
      params.id === "main"
        ? Effect.succeed(
            HttpApiSchema.withHeaders({
              body: Stream.make(new TextEncoder().encode("%PDF-"), new TextEncoder().encode("1.7")),
              headers: {
                "content-type": "application/pdf",
                "content-disposition": 'inline; filename="cv.pdf"',
                "cache-control": "private, no-store",
              },
            }),
          )
        : Effect.fail(new NotFoundError({ message: `No CV "${params.id}".` })),
    ),
  ),
  HttpApiBuilder.group(TestApi, "auth", (handlers) =>
    handlers.handleAll({
      // Like Better Auth: a web Response of its own, with several cookies.
      googleCallback: () =>
        Effect.sync(() => {
          const headers = new Headers({ location: "/admin" });

          headers.append(
            "set-cookie",
            "session=a.b%2Bc%3D; Path=/; HttpOnly; Secure; SameSite=Lax",
          );
          headers.append("set-cookie", "state=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT");

          return HttpServerResponse.fromWeb(new Response(undefined, { status: 302, headers }));
        }),
      signOut: () => Effect.succeed({ success: true }),
    }),
  ),
  HttpApiBuilder.group(TestApi, "collectors", (handlers) =>
    handlers.handleRaw("push", ({ headers }) =>
      headers.authorization === "Bearer secret"
        ? Effect.succeed({ found: 1, added: 1, closed: 0 })
        : Effect.fail(new UnauthorizedError({ message: "Unauthorized." })),
    ),
  ),
);

/** What `jobSearch` answers over its valid fields. */
const badAnswer: Record<string, unknown> = {};

const { handler } = HttpRouter.toWebHandler(
  HttpApiBuilder.layer(TestApi).pipe(
    Layer.provide(Handlers),
    Layer.provide([Sessions, SchemaFailuresLive]),
    Layer.provide(HttpServer.layerServices),
  ),
  { disableLogger: true },
);

const signedIn = { cookie: "session=owner" };

function ask(path: string, init: RequestInit = {}): Promise<Response> {
  return handler(new Request(`https://christophstach.dev${path}`, init));
}

function put(path: string, body: string, headers: Record<string, string> = signedIn) {
  return ask(path, {
    method: "PUT",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
}

beforeEach(() => {
  write.mockClear();
  delete badAnswer["model"];
});

const company = {
  name: " Acme ",
  field: "",
  headquarters: "DE",
  funding: "",
  website: "",
  note: "",
};

describe("a request", () => {
  it("reaches its handler decoded", async () => {
    const response = await put("/api/admin/companies/acme", JSON.stringify(company));

    expect(response.status).toBe(204);
    expect(write).toHaveBeenCalledExactlyOnceWith("Acme");
  });

  it.each([
    ["an invalid field", "/api/admin/companies/acme", { ...company, headquarters: "Germany" }],
    ["a missing field", "/api/admin/companies/acme", { name: "Acme" }],
    ["an empty name", "/api/admin/companies/acme", { ...company, name: "  " }],
    ["an id that can't exist", "/api/admin/companies/Not%20A%20Slug", company],
    ["another type", "/api/admin/job-search", { notes: 1 }],
  ])("with %s is a 400 in the contract's shape, and writes nothing", async (_name, path, body) => {
    const response = await put(path, JSON.stringify(body));

    expect(response.status).toBe(400);
    expect(decodeRefusal(await response.json()).message).not.toBe("");
    expect(write).not.toHaveBeenCalled();
  });

  it("says which rule it broke, in the admin's words", async () => {
    const response = await put(
      "/api/admin/companies/acme",
      JSON.stringify({ ...company, headquarters: "Germany" }),
    );

    expect(await response.text()).toContain("two-letter country code");
  });

  it("whose body is no JSON is a 400 too", async () => {
    const response = await put("/api/admin/job-search", "{");

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ _tag: "BadRequestError" });
  });
});

describe("the session", () => {
  it.each([
    ["nobody", {}, 401, "UnauthorizedError"],
    ["another account", { cookie: "session=other" }, 403, "ForbiddenError"],
    ["a collector's secret", { authorization: "Bearer secret" }, 401, "UnauthorizedError"],
  ])("lets %s in nowhere, before the body is read", async (_name, headers, status, tag) => {
    const response = await put("/api/admin/job-search", "{", headers);

    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ _tag: tag });
    expect(write).not.toHaveBeenCalled();
  });

  it("tells the handler who asks", async () => {
    expect(await (await ask("/api/admin/user", { headers: signedIn })).json()).toEqual(owner);
  });

  it("keeps a private document from everyone else, in plain text", async () => {
    const response = await ask("/api/admin/cv/main");

    expect(response.status).toBe(401);
    expect(response.headers.get("content-type")).toContain("text/plain");
    expect(await response.text()).toBe("Sign in to use the admin.");
  });
});

describe("an answer", () => {
  it("outside its contract is a 500 that keeps the data to itself", async () => {
    badAnswer["model"] = 1;

    const response = await ask("/api/admin/job-search", { headers: signedIn });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      _tag: "InternalError",
      message: "The server made an invalid answer.",
    });
  });

  it.each([
    ["GET", "/api/admin/cover-letters/x/print", 404, "NotFoundError"],
    ["DELETE", "/api/admin/cvs/main", 409, "ConflictError"],
    ["DELETE", "/api/admin/projects/x", 500, "InternalError"],
  ])("to a failed %s %s has the failure's status", async (method, path, status, tag) => {
    const response = await ask(path, { method, headers: signedIn });

    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ _tag: tag });
  });

  it("streams a document with its headers", async () => {
    const response = await ask("/api/admin/cv/main", { headers: signedIn });

    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.text()).toBe("%PDF-1.7");
  });

  it("to HEAD has the headers alone", async () => {
    const response = await ask("/api/admin/cv/main", { method: "HEAD", headers: signedIn });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(await response.text()).toBe("");
  });

  it("keeps a redirect and each of its cookies as they were made", async () => {
    const response = await ask("/api/auth/callback/google?code=c&state=s");

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/admin");
    expect(response.headers.getSetCookie()).toEqual([
      "session=a.b%2Bc%3D; Path=/; HttpOnly; Secure; SameSite=Lax",
      "state=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT",
    ]);
  });
});

const push = (body: string, headers: Record<string, string>) =>
  ask("/api/collectors/mail", { method: "POST", headers, body });

describe("a collector's sender", () => {
  it.each([{}, { authorization: "Bearer wrong" }, signedIn])(
    "learns nothing without the secret, also with a broken body (%o)",
    async (headers) => {
      const response = await push("{", headers);

      expect(response.status).toBe(401);
      expect(await response.text()).toBe("Unauthorized.");
    },
  );

  it("gets the run's numbers with it", async () => {
    const response = await push("{}", { authorization: "Bearer secret" });

    expect(await response.json()).toEqual({ found: 1, added: 1, closed: 0 });
  });
});
