import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runScheduledPageChecks } from "../server/plugins/page-checks.ts";
import { PAGE_CHECKS_API_PATH } from "../src/data/endpoints.ts";
import { SITE_URL } from "../src/lib/site.ts";

await describe("runScheduledPageChecks", async () => {
  await it("dispatches an authenticated request to the page-checks endpoint", async () => {
    let seenUrl = "";
    let seenAuth = "";

    await runScheduledPageChecks(
      (request) => {
        seenUrl = request.url;
        seenAuth = request.headers.get("authorization") ?? "";
        return Response.json({ checked: [] });
      },
      { CRON_SECRET: "test-cron-secret-value" },
    );

    assert.equal(seenUrl, `${SITE_URL}${PAGE_CHECKS_API_PATH}`);
    assert.equal(seenAuth, "Bearer test-cron-secret-value");
  });

  await it("rejects when CRON_SECRET is missing", async () => {
    await assert.rejects(
      runScheduledPageChecks(() => new Response("ok"), {}),
      /Missing CRON_SECRET/u,
    );
  });

  await it("rejects when the page-checks endpoint returns a non-OK response", async () => {
    await assert.rejects(
      runScheduledPageChecks(() => new Response("boom", { status: 500 }), {
        CRON_SECRET: "test-cron-secret-value",
      }),
      /Scheduled page checks failed \(500\): boom/u,
    );
  });
});
