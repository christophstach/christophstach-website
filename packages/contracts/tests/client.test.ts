import { Effect, Stream } from "effect";
import { describe, expect, it } from "vitest";
import { type ApiClient, makeApiClient, runCall } from "../src/client.ts";

// The client's side of the contract: `respond` stands for the API or whatever
// answers in its place.

const jsonType = { "content-type": "application/json" };

function answering(respond: (request: Request) => Response) {
  const requests: Request[] = [];
  const client = makeApiClient({
    baseUrl: "https://christophstach.dev",
    fetch: async (input, init) => {
      const request = new Request(input, init);

      requests.push(request);

      return respond(request);
    },
  });

  return { client, requests };
}

function json(body: unknown, status = 200) {
  return () => Response.json(body, { status });
}

async function failure(call: Promise<unknown>): Promise<unknown> {
  return call.then(
    () => {
      throw new Error("The call succeeded.");
    },
    (error: unknown) => error,
  );
}

const search = { notes: "Berlin, TypeScript", updatedAt: "", model: "model" };
const readSearch = (client: ApiClient) => runCall(client.adminReads.jobSearch());

describe("a request", () => {
  it("carries its parameters, query and body as the contract says", async () => {
    const { client, requests } = answering(() => new Response(undefined, { status: 204 }));

    await runCall(
      client.adminWrites.saveCompany({
        params: { id: "acme" },
        payload: {
          name: "Acme",
          field: "ai",
          headquarters: "DE",
          funding: "",
          website: "",
          note: "",
        },
      }),
    );
    await runCall(client.adminWrites.deleteEntry({ params: { id: "a/b" } }));

    const [saved, deleted] = requests;

    expect(saved?.method).toBe("PUT");
    expect(saved?.url).toBe("https://christophstach.dev/api/admin/companies/acme");
    expect(await saved?.json()).toMatchObject({ name: "Acme", headquarters: "DE" });
    expect(deleted?.url).toBe("https://christophstach.dev/api/admin/entries/a%2Fb");
  });

  it("isn't sent when it doesn't fit, and says why in the admin's words", async () => {
    const { client, requests } = answering(json({}));
    const error = await failure(
      runCall(
        client.adminWrites.saveCompany({
          params: { id: "acme" },
          payload: {
            name: "Acme",
            field: "",
            headquarters: "Germany",
            funding: "",
            website: "",
            note: "",
          },
        }),
      ),
    );

    expect(error).toMatchObject({ _tag: "BadRequestError", status: 400 });
    expect(String(error)).toContain("two-letter country code");
    expect(requests).toEqual([]);
  });

  it("refuses an id that can't exist for something saved", async () => {
    const { client, requests } = answering(json({}));

    expect(
      await failure(
        runCall(
          client.adminWrites.createCollector({
            params: { id: "Not A Slug" },
            payload: { type: "linkedin-email", label: "Mails" },
          }),
        ),
      ),
    ).toMatchObject({ _tag: "BadRequestError" });
    expect(requests).toEqual([]);
  });
});

describe("an answer", () => {
  it("is decoded", async () => {
    expect(await readSearch(answering(json(search)).client)).toEqual(search);
  });

  it.each([
    ["misses a field", json({ notes: "private words" })],
    ["has a field of another type", json({ ...search, notes: 1 })],
    ["is no JSON", () => new Response("<p>private words</p>", { headers: jsonType })],
    ["is empty", () => new Response("", { headers: jsonType })],
    ["has a status the contract doesn't know", json(search, 418)],
    ["fails in a shape the contract doesn't know", json({ stack: "private words" }, 500)],
    ["fails with another status's error", json({ _tag: "NotFoundError", message: "x" }, 500)],
  ])("that %s is one controlled error, without what it held", async (_name, respond) => {
    const error = await failure(readSearch(answering(respond).client));

    expect(error).toMatchObject({ _tag: "ApiCallError", reason: "invalid-answer" });
    expect(`${String(error)} ${JSON.stringify(error)}`).not.toContain("private words");
  });

  it("that never comes is another", async () => {
    const { client } = answering(() => {
      throw new TypeError("connect ECONNREFUSED 10.0.0.1");
    });
    const error = await failure(readSearch(client));

    expect(error).toMatchObject({ _tag: "ApiCallError", reason: "unreachable" });
    expect(String(error)).not.toContain("10.0.0.1");
  });
});

const save = (client: ApiClient) =>
  runCall(client.adminWrites.saveJobSearch({ payload: { notes: "x" } }));

describe("a failure", () => {
  it.each([
    [400, "BadRequestError"],
    [401, "UnauthorizedError"],
    [403, "ForbiddenError"],
    [404, "NotFoundError"],
    [409, "ConflictError"],
    [500, "InternalError"],
  ])("with status %i is its own error, with its message and status", async (status, tag) => {
    const { client } = answering(json({ _tag: tag, message: "Said for the admin." }, status));

    expect(await failure(save(client))).toMatchObject({
      _tag: tag,
      status,
      message: "Said for the admin.",
    });
  });

  it.each([
    [400, "BAD_BODY"],
    [403, "ORIGIN_DENIED"],
    [413, "BODY_TOO_LARGE"],
    [429, "RATE_LIMITED"],
    [503, "RATE_LIMIT_UNAVAILABLE"],
  ])("of the site's own admission (%i %s) is told apart", async (status, code) => {
    const error = await failure(save(answering(json({ code }, status)).client));

    expect(error).toMatchObject({ _tag: "AdmissionError", code, httpStatus: status });
    // A refused origin isn't an ended session.
    expect(error).not.toHaveProperty("status");
  });

  it("of a public endpoint is read from plain text", async () => {
    const { client } = answering(() => new Response("No website CV.", { status: 404 }));

    expect(await failure(runCall(client.publicData.cvWebsite()))).toMatchObject({
      _tag: "NotFoundError",
      message: "No website CV.",
    });
  });
});

const read = (client: ApiClient) => runCall(client.adminDocuments.cv({ params: { id: "main" } }));

describe("a document", () => {
  const pdf = {
    "content-type": "application/pdf",
    "content-disposition": 'inline; filename="cv.pdf"',
    "cache-control": "private, no-store",
  };

  it("is a stream of bytes with its headers", async () => {
    const { client } = answering(() => new Response("%PDF-1.7", { headers: pdf }));
    const { body, headers } = await read(client);
    const text = await Effect.runPromise(Stream.mkString(Stream.decodeText(body)));

    expect(text).toBe("%PDF-1.7");
    expect(headers["content-disposition"]).toContain("cv.pdf");
  });

  it.each([
    ["is a login page instead", { ...pdf, "content-type": "text/html" }],
    ["may be cached", { ...pdf, "cache-control": "public, max-age=60" }],
  ])("that %s is no answer", async (_name, headers) => {
    const { client } = answering(() => new Response("%PDF-1.7", { headers }));

    expect(await failure(read(client))).toMatchObject({ reason: "invalid-answer" });
  });

  it("fails in plain text", async () => {
    const { client } = answering(() => new Response("Sign in to use the admin.", { status: 401 }));

    expect(await failure(read(client))).toMatchObject({ _tag: "UnauthorizedError", status: 401 });
  });
});

describe("a redirect", () => {
  it("answers where to", async () => {
    const { client } = answering(
      () => new Response(undefined, { status: 302, headers: { location: "/admin" } }),
    );
    const { headers } = await runCall(client.auth.googleCallback({ query: { code: "c" } }));

    expect(headers.location).toBe("/admin");
  });

  it("without a target is no answer", async () => {
    const { client } = answering(() => new Response(undefined, { status: 302 }));

    expect(await failure(runCall(client.auth.googleSignIn()))).toMatchObject({
      reason: "invalid-answer",
    });
  });
});
