import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { checksum, convert, copy } from "../tools/import-neon.ts";

void test("converts Postgres values for D1 and rewrites legacy profile links to christophstach.dev", () => {
  assert.equal(convert("cvs", "is_primary", true), 1);
  assert.equal(convert("cvs", "is_primary", false), 0);
  assert.equal(convert("cvs", "updated_at", new Date("2026-12-01T12:00:00.000Z")), 1796126400000);
  assert.equal(convert("cv_entries", "bullets", ["a", "b"]), '["a","b"]');
  assert.equal(
    convert("cv_profile", "links", [
      { label: "Website", href: "https://www.christophstach.de/curriculum?lang=en" },
      { label: "GitHub", href: "https://github.com/christophstach" },
    ]),
    JSON.stringify([
      { label: "Website", href: "https://christophstach.dev/curriculum?lang=en" },
      { label: "GitHub", href: "https://github.com/christophstach" },
    ]),
  );
});

await test("copies rows into the D1 baseline schema and verifies checksums and foreign keys", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(
    "PRAGMA foreign_keys=ON;" + readFileSync("server/db/migrations/0000_baseline.sql", "utf8"),
  );
  const query = (sql: string, params: (string | number | null)[] = []) => {
    const rows: Record<string, string | number | null>[] = [];
    for (const raw of db.prepare(sql).all(...params)) {
      const row: Record<string, string | number | null> = {};
      for (const [k, v] of Object.entries(raw)) {
        if (v === null || typeof v === "string" || typeof v === "number") {
          row[k] = v;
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
  assert.equal(digest, checksum(columns, rows));
  assert.equal((await query("PRAGMA foreign_key_check")).length, 0);
  db.close();
});
