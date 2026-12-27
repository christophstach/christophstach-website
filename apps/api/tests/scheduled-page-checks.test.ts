import { describe, expect, it } from "vitest";
import { PAGE_CHECKS_API_PATH } from "@christophstach/contracts/data/endpoints";
import { SITE_URL } from "@christophstach/contracts/lib/site";
import { runScheduledPageChecks } from "../src/schedule/scheduled-page-checks.ts";

describe("runScheduledPageChecks", () => {
  it("dispatches an authenticated request to the page-checks endpoint", async () => {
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

    expect(seenUrl).toBe(`${SITE_URL}${PAGE_CHECKS_API_PATH}`);
    expect(seenAuth).toBe("Bearer test-cron-secret-value");
  });

  it("rejects when CRON_SECRET is missing", async () => {
    await expect(runScheduledPageChecks(() => new Response("ok"), {})).rejects.toThrow(
      /Missing CRON_SECRET/u,
    );
  });

  it("rejects a non-OK response by its status, never its body", async () => {
    await expect(
      runScheduledPageChecks(() => new Response("boom", { status: 500 }), {
        CRON_SECRET: "test-cron-secret-value",
      }),
    ).rejects.toThrow(/^Scheduled page checks failed \(500\)\.$/u);
  });
});
