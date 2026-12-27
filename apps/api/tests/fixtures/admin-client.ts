import type { DatabaseSync } from "node:sqlite";
import { makeSignature } from "better-auth/crypto";
import { Layer } from "effect";
import { makeApi } from "../../src/api.ts";
import { Deployment } from "../../src/deployment.ts";
import { DatabaseLive } from "../../src/effect/db.ts";
import { testEnv } from "./env.ts";

const ORIGIN = "https://christophstach.dev";
const TOKEN = "a".repeat(64);

/** The whole API; the test mocks the bindings and the settings. */
export const { handler } = makeApi(
  Layer.mergeAll(
    DatabaseLive,
    Layer.succeed(Deployment, { dev: false, webBuild: testEnv.WEB_BUILD_ID }),
  ),
);

/** Stores a session of the owner; `asOwner` sends its cookie. */
export function signIn(sqlite: DatabaseSync): void {
  sqlite.exec(
    "insert into user(id,name,email,github_id,github_login) values ('u','N','e@x.y',42,'me')",
  );
  sqlite
    .prepare("insert into session(id,expires_at,token,user_id) values ('s',?,?,'u')")
    .run(Date.now() + 86_400_000, TOKEN);
}

/** Asks the whole API without a session. */
export function asAnyone(method: string, path: string, body?: unknown, headers?: HeadersInit) {
  const all = new Headers(headers);

  if (body !== undefined) {
    all.set("content-type", "application/json");
  }

  return handler(
    new Request(`${ORIGIN}${path}`, {
      method,
      headers: all,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );
}

/** The cookie of the session `signIn` stored. */
export async function ownerCookie(): Promise<string> {
  const signature = await makeSignature(TOKEN, testEnv.SESSION_SECRET);

  return `__Secure-better-auth.session_token=${encodeURIComponent(`${TOKEN}.${signature}`)}`;
}

/** Asks the whole API as its owner. */
export async function asOwner(method: string, path: string, body?: unknown) {
  return asAnyone(method, path, body, { cookie: await ownerCookie() });
}
