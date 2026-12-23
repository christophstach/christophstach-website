import { describe, expect, it } from "vitest";
import { readCookie, safeDecodeCookieValue } from "../src/lib/cookies.ts";

describe("safeDecodeCookieValue", () => {
  it("decodes valid percent-encoded values", () => {
    expect(safeDecodeCookieValue("hello%20world")).toBe("hello world");
    expect(safeDecodeCookieValue("a%3Db%26c%3Dd")).toBe("a=b&c=d");
    expect(safeDecodeCookieValue("dark")).toBe("dark");
  });

  it("falls back to the raw value when percent-encoding is malformed", () => {
    expect(safeDecodeCookieValue("%E0%A4%A")).toBe("%E0%A4%A");
    expect(safeDecodeCookieValue("100%ZZ")).toBe("100%ZZ");
  });
});

describe("readCookie", () => {
  it("reads an exact cookie match without partial-name collisions", () => {
    const header = "mode=light; color-mode=dark; other=1%202";

    expect(readCookie(header, "color-mode")).toBe("dark");
    expect(readCookie(header, "mode")).toBe("light");
    expect(readCookie(header, "other")).toBe("1 2");
    expect(readCookie(header, "color")).toBeUndefined();
  });

  it("returns undefined for missing headers or absent cookies", () => {
    expect(readCookie(undefined, "color-mode")).toBeUndefined();
    expect(readCookie(null, "color-mode")).toBeUndefined();
    expect(readCookie("a=1; b=2", "c")).toBeUndefined();
  });

  it("preserves equals signs and falls back on malformed encoding", () => {
    expect(readCookie("sig=abc=def==; bad=%ZZ", "sig")).toBe("abc=def==");
    expect(readCookie("sig=abc=def==; bad=%ZZ", "bad")).toBe("%ZZ");
  });
});
