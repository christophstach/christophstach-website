import { describe, expect, it } from "vitest";
import { SITE_OWNER, SITE_URL, normalizePathname, resolveOwnerEmail } from "../src/lib/site.ts";

describe("site constants", () => {
  it("defines a canonical HTTPS SITE_URL without a trailing slash", () => {
    const parsed = new URL(SITE_URL);

    expect(parsed.protocol).toBe("https:");
    expect(SITE_URL.endsWith("/")).toBe(false);
  });

  it("defines non-empty SITE_OWNER metadata with valid links and no plaintext email", () => {
    expect(SITE_OWNER.name.length).toBeGreaterThan(0);
    expect(SITE_OWNER.location.length).toBeGreaterThan(0);
    expect(SITE_OWNER.locationDe.length).toBeGreaterThan(0);
    expect("email" in SITE_OWNER).toBe(false);
    expect(new URL(SITE_OWNER.githubUrl).protocol).toBe("https:");
    expect(new URL(SITE_OWNER.linkedinUrl).protocol).toBe("https:");
  });

  it("resolves the expected owner email address on demand", () => {
    const email = resolveOwnerEmail();
    const parts = email.split("@");

    expect(email).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/u);
    expect(parts.length).toBe(2);
    expect(parts[0]).toBe(["christoph", "stach"].join("."));
    expect(parts[1]).toBe(["gmail", "com"].join("."));
    expect(email.length).toBe(25);
  });
});

describe("normalizePathname", () => {
  it("keeps root and collapses empty or slash-only inputs to /", () => {
    expect(normalizePathname("/")).toBe("/");
    expect(normalizePathname("")).toBe("/");
    expect(normalizePathname("   ")).toBe("/");
    expect(normalizePathname("///")).toBe("/");
  });

  it("ensures a leading slash and strips trailing slashes", () => {
    expect(normalizePathname("curriculum")).toBe("/curriculum");
    expect(normalizePathname("/curriculum/")).toBe("/curriculum");
    expect(normalizePathname("/impressum///")).toBe("/impressum");
    expect(normalizePathname("  /datenschutz/  ")).toBe("/datenschutz");
  });

  it("preserves nested path segments", () => {
    expect(normalizePathname("/admin/cvs/primary/")).toBe("/admin/cvs/primary");
    expect(normalizePathname("admin/postings")).toBe("/admin/postings");
  });
});
