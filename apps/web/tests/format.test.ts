import { describe, expect, it } from "vitest";
import {
  formatDay,
  formatMonth,
  formatRelative,
  monthsBetween,
  stripScheme,
  textParts,
} from "../src/lib/format.ts";

describe("formatMonth", () => {
  it("formats ISO YYYY-MM strings into English short month and year", () => {
    expect(formatMonth("2024-03")).toBe("Mar 2024");
    expect(formatMonth("2026-11")).toBe("Nov 2026");
    expect(formatMonth("2020-01")).toBe("Jan 2020");
  });
});

describe("formatDay", () => {
  it("formats ISO dates in English and German locales", () => {
    expect(formatDay("2026-11-02", "en")).toBe("2 November 2026");
    expect(formatDay("2026-11-02", "de")).toBe("2. November 2026");
  });
});

describe("stripScheme", () => {
  it("removes http:// and https:// prefixes only", () => {
    expect(stripScheme("https://christophstach.de/curriculum")).toBe(
      "christophstach.de/curriculum",
    );
    expect(stripScheme("http://example.com")).toBe("example.com");
    expect(stripScheme("christophstach.de")).toBe("christophstach.de");
    expect(stripScheme("mailto:christoph.stach@gmail.com")).toBe(
      "mailto:christoph.stach@gmail.com",
    );
  });
});

describe("textParts", () => {
  it("handles empty and plain text without links", () => {
    expect(textParts("")).toEqual([]);
    expect(textParts("Built LLM agents in Python.")).toEqual([
      { text: "Built LLM agents in Python." },
    ]);
  });

  it("splits text around http(s) markdown links while preserving order", () => {
    expect(
      textParts("See [GitHub](https://github.com/christophstach) and [Site](http://example.com)."),
    ).toEqual([
      { text: "See " },
      { text: "GitHub", href: "https://github.com/christophstach" },
      { text: " and " },
      { text: "Site", href: "http://example.com" },
      { text: "." },
    ]);
  });

  it("does not turn non-http(s) markdown syntax into links", () => {
    const input = "Ignore [script](javascript:alert(1)) and [mail](mailto:test@example.com)";

    expect(textParts(input)).toEqual([{ text: input }]);
  });
});

describe("monthsBetween", () => {
  it("computes whole months between two ISO month strings", () => {
    expect(monthsBetween("2020-01", "2022-01")).toBe(24);
    expect(monthsBetween("2023-06", "2024-02")).toBe(8);
    expect(monthsBetween("2025-05", "2025-05")).toBe(0);
  });

  it("treats an omitted or empty end month as the current month", () => {
    const now = new Date();
    const currentIso = `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    expect(monthsBetween(currentIso)).toBe(0);
    expect(monthsBetween(currentIso, "")).toBe(0);
  });
});

describe("formatRelative", () => {
  it("formats timestamps relative to a fixed reference time", () => {
    const now = Date.UTC(2026, 10, 27, 12, 0, 0);

    expect(formatRelative(new Date(now - 30_000).toISOString(), now)).toBe("just now");
    expect(formatRelative(new Date(now - 5 * 60_000).toISOString(), now)).toBe("5 minutes ago");
    expect(formatRelative(new Date(now - 2 * 3_600_000).toISOString(), now)).toBe("2 hours ago");
    expect(formatRelative(new Date(now - 86_400_000).toISOString(), now)).toBe("yesterday");
    expect(formatRelative(new Date(now - 3 * 86_400_000).toISOString(), now)).toBe("3 days ago");
  });
});
