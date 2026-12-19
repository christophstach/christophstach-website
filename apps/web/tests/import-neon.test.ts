import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { checksum, convert, copy } from "../tools/import-neon.ts";

describe("import-neon", () => {
  it("converts Postgres values for D1 and rewrites legacy profile links to christophstach.dev", () => {
    expect(convert("cvs", "is_primary", true)).toBe(1);
    expect(convert("cvs", "is_primary", false)).toBe(0);
    expect(convert("cvs", "updated_at", new Date("2026-12-01T12:00:00.000Z"))).toBe(1796126400000);
    expect(convert("cv_entries", "bullets", ["a", "b"])).toBe('["a","b"]');
    expect(
      convert("cv_profile", "links", [
        { label: "Website", href: "https://www.christophstach.de/curriculum?lang=en" },
        { label: "GitHub", href: "https://github.com/christophstach" },
      ]),
    ).toBe(
      JSON.stringify([
        { label: "Website", href: "https://christophstach.dev/curriculum?lang=en" },
        { label: "GitHub", href: "https://github.com/christophstach" },
      ]),
    );
  });

  it("copies rows into the D1 baseline schema and verifies checksums and foreign keys", async () => {
    const db = new DatabaseSync(":memory:");
    db.exec(
      `PRAGMA foreign_keys=ON;${readFileSync("server/db/migrations/0000_baseline.sql", "utf8")}`,
    );
    const query = (sql: string, params: (string | number | null)[] = []) => {
      const rows: Record<string, string | number | null>[] = [];
      for (const raw of db.prepare(sql).all(...params)) {
        const row: Record<string, string | number | null> = {};
        for (const [key, value] of Object.entries(raw)) {
          if (value === null || typeof value === "string" || typeof value === "number") {
            row[key] = value;
          }
        }
        rows.push(row);
      }
      return Promise.resolve(rows);
    };

    const columns = ["id", "name", "role", "location", "email", "phone", "links", "updated_at"];
    const rows = [
      {
        id: 1,
        name: "Christoph Stach",
        role: "Staff Engineer",
        location: "Berlin",
        email: "mail@christophstach.dev",
        phone: "",
        links: '[{"label":"Website","href":"https://christophstach.dev"}]',
        updated_at: 1796126400000,
      },
    ];

    const digest = await copy(query, "cv_profile", columns, rows);
    expect(digest).toBe(checksum(columns, rows));
    expect((await query("PRAGMA foreign_key_check")).length).toBe(0);
    db.close();
  });
});
