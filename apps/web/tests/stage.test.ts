import { describe, expect, it } from "vitest";
import { isProductionRequest } from "../src/lib/stage.ts";

describe("isProductionRequest", () => {
  it("allows indexing only for the canonical production host in production", () => {
    expect(isProductionRequest(new URL("https://christophstach.dev/"), "production")).toBe(true);
    expect(isProductionRequest(new URL("https://christophstach.dev/curriculum"))).toBe(true);
    expect(isProductionRequest(new URL("https://www.christophstach.dev/"), "production")).toBe(
      true,
    );
  });

  it("treats staging, preview, dev, localhost, and workers.dev as non-production", () => {
    expect(isProductionRequest(new URL("https://staging.christophstach.dev/"), "staging")).toBe(
      false,
    );
    expect(isProductionRequest(new URL("https://staging.christophstach.dev/"))).toBe(false);
    expect(
      isProductionRequest(new URL("https://christophstach-website.example.workers.dev/")),
    ).toBe(false);
    expect(isProductionRequest(new URL("http://localhost:3000/"), "dev")).toBe(false);
    expect(isProductionRequest(new URL("https://christophstach.dev/"), "staging")).toBe(false);
    expect(isProductionRequest(new URL("https://christophstach.dev/"), "preview")).toBe(false);
    expect(isProductionRequest(new URL("https://christophstach.dev/"), "dev")).toBe(false);
  });
});
