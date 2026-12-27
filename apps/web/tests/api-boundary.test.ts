import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";

// The API runs in its own Worker. The site reaches it over the service binding, so
// none of its code belongs in the site: tests are the only ones that may import it.

const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((file) =>
  /\.tsx?$/u.test(file),
);

it.each([
  ["the API's modules", /@christophstach\/api|apps\/api/u],
  ["what the API alone uses", /from "(?:drizzle-orm|better-auth|@cloudflare\/puppeteer|unpdf)/u],
])("never imports %s", (_name, forbidden) => {
  const importing = files.filter((file) => forbidden.test(readFileSync(`src/${file}`, "utf8")));

  expect(files.length).toBeGreaterThan(100);
  expect(importing).toEqual([]);
});

it("loads the typed client on the server only", () => {
  const importing = files.filter((file) =>
    readFileSync(`src/${file}`, "utf8").includes("@christophstach/contracts/client"),
  );

  expect(importing).toEqual(["server/private-api.ts"]);
  expect(readFileSync("src/server/private-api.ts", "utf8")).toMatch(/^import "server-only";/u);
});
