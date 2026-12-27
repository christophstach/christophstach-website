import { OPERATIONS, UNUSED_AUTH_PATHS } from "@christophstach/contracts";
import { betterAuth } from "better-auth";
import { expect, it } from "vitest";

/** Every path the installed Better Auth answers for a site that signs in with Google. */
function authPaths(): string[] {
  const { api } = betterAuth({
    baseURL: "http://localhost",
    secret: crypto.randomUUID() + crypto.randomUUID(),
    socialProviders: { google: { clientId: "id", clientSecret: "secret" } },
  });

  return Object.values(api).flatMap((endpoint) => {
    const path: unknown = Reflect.get(endpoint, "path");

    return typeof path === "string" ? [path.replace("/callback/:id", "/callback/google")] : [];
  });
}

it("has every path of Better Auth in the contract or on the list of unused ones", () => {
  const declared = OPERATIONS.filter(({ path }) => path.startsWith("/api/auth/")).map(({ path }) =>
    path.slice("/api/auth".length),
  );

  expect(authPaths().toSorted()).toEqual([...declared, ...UNUSED_AUTH_PATHS].toSorted());
});
