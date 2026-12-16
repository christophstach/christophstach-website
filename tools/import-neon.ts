// Run from the repository root with Node 24. Without a flag only in-memory
// SQLite is written. Never log query parameters or application rows.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Schema } from "effect";
import postgres from "postgres";

const tables = [
  "cv_profile",
  "cv_entries",
  "cvs",
  "cv_entry_picks",
  "skill_groups",
  "projects",
  "companies",
  "collectors",
  "job_postings",
  "applications",
  "cover_letters",
  "job_search",
] as const;

type Cell = string | number | null;
type Row = Record<string, Cell>;
type Query = (sql: string, params?: Cell[]) => Promise<Row[]>;

const CellSchema = Schema.Union([Schema.String, Schema.Finite, Schema.Null]);
const RowSchema = Schema.Record(Schema.String, CellSchema);
const D1PayloadSchema = Schema.Struct({
  success: Schema.Boolean,
  result: Schema.Array(
    Schema.Struct({
      success: Schema.Boolean,
      results: Schema.Array(RowSchema),
    }),
  ),
});

const decodeRows = Schema.decodeUnknownSync(Schema.Array(RowSchema));
const decodeD1Payload = Schema.decodeUnknownSync(D1PayloadSchema);

function log(line: string) {
  process.stdout.write(line + "\n");
}

function required(key: string) {
  const value = process.env[key];
  if (!value) throw new Error("Missing " + key);
  return value;
}

async function eachSequential<T>(
  items: readonly T[],
  fn: (item: T) => Promise<void>,
): Promise<void> {
  await items.reduce<Promise<void>>((chain, item) => chain.then(() => fn(item)), Promise.resolve());
}

export function convert(table: string, key: string, value: unknown): Cell {
  if (value === null || typeof value === "number" || typeof value === "string") return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "boolean") return Number(value);
  if (table === "cv_profile" && key === "links" && Array.isArray(value)) {
    return JSON.stringify(
      value.map((link: unknown) => {
        if (link && typeof link === "object" && "href" in link && typeof link.href === "string") {
          return {
            ...link,
            href: link.href.replace(
              /^https?:\/\/(?:www\.)?christophstach\.de(?=[/?#]|$)/i,
              "https://christophstach.dev",
            ),
          };
        }
        return link;
      }),
    );
  }
  if (typeof value === "object") return JSON.stringify(value);
  throw new Error("Unsupported value in " + table + "." + key);
}

export function checksum(columns: string[], rows: Row[]) {
  const hash = createHash("sha256");
  const lines = rows
    .map((row) => JSON.stringify(columns.map((key) => row[key] ?? null)))
    .toSorted();
  for (const line of lines) hash.update(line + "\n");
  return hash.digest("hex");
}

function remote(): Query {
  const url =
    "https://api.cloudflare.com/client/v4/accounts/" +
    required("CLOUDFLARE_ACCOUNT_ID") +
    "/d1/database/" +
    required("D1_DATABASE_ID") +
    "/query";
  const token = required("CLOUDFLARE_API_TOKEN");
  return async (sql, params = []) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ sql, params }),
    });
    if (!response.ok) throw new Error("D1 API status " + response.status);
    const payload = decodeD1Payload(await response.json());
    const result = payload.result[0];
    if (!payload.success || !result?.success) throw new Error("D1 query failed");
    return [...result.results];
  };
}

export async function copy(query: Query, table: string, columns: string[], rows: Row[]) {
  const chunk = Math.max(1, Math.floor(100 / columns.length));
  const fields = columns.map((key) => '"' + key + '"').join(",");
  const tuple = "(" + columns.map(() => "?").join(",") + ")";

  const pages: Row[][] = [];
  for (let i = 0; i < rows.length; i += chunk) {
    pages.push(rows.slice(i, i + chunk));
  }

  await eachSequential(pages, async (page) => {
    await query(
      "INSERT INTO " + table + " (" + fields + ") VALUES " + page.map(() => tuple).join(","),
      page.flatMap((row) => columns.map((key) => row[key] ?? null)),
    );
  });

  const actual: Row[] = [];
  const readPage = async (offset: number): Promise<void> => {
    const page = await query(
      "SELECT " + fields + " FROM " + table + " ORDER BY rowid LIMIT 100 OFFSET " + offset,
    );
    actual.push(...page);
    if (page.length === 100) {
      await readPage(offset + 100);
    }
  };
  await readPage(0);

  const digest = checksum(columns, rows);
  if (rows.length !== actual.length || digest !== checksum(columns, actual))
    throw new Error("Verification failed for " + table);
  return digest;
}

async function main() {
  const flags = process.argv.slice(2);
  if (flags.length > 1 || !["--dry-run", "--local", "--remote"].includes(flags[0] ?? "--dry-run"))
    throw new Error("Expected --dry-run, --local or --remote");
  const db = new DatabaseSync(":memory:");
  db.exec(
    "PRAGMA foreign_keys=ON;" + readFileSync("server/db/migrations/0000_baseline.sql", "utf8"),
  );
  const memory: Query = async (sql, params = []) => [...decodeRows(db.prepare(sql).all(...params))];
  const source = postgres(required("DATABASE_URL_UNPOOLED"), { max: 1, prepare: false });
  const snapshot = await source
    .begin("isolation level repeatable read read only", async (tx) => {
      const records: { table: string; columns: string[]; rows: Row[] }[] = [];
      await eachSequential(tables, async (table) => {
        const columns = db
          .prepare("pragma table_info(" + table + ")")
          .all()
          .map((row) => String(row.name));
        const data = await tx.unsafe("SELECT * FROM public." + table);
        if (
          data.columns.length !== columns.length ||
          data.columns.some((c) => !columns.includes(c.name))
        )
          throw new Error("Column mismatch for " + table);
        const rows = data.map((row) =>
          Object.fromEntries(columns.map((key) => [key, convert(table, key, row[key])])),
        );
        records.push({ table, columns, rows });
      });
      return records;
    })
    .finally(async () => source.end());
  async function run(query: Query) {
    await eachSequential(snapshot, async ({ table }) => {
      if ((await query("SELECT 1 FROM " + table + " LIMIT 1")).length)
        throw new Error("Target must be empty: " + table);
    });
    await eachSequential(snapshot, async ({ table, columns, rows }) => {
      const digest = await copy(query, table, columns, rows);
      log(`${table} ${rows.length} ${digest}`);
    });
    if ((await query("PRAGMA foreign_key_check")).length) throw new Error("Foreign key violations");
  }
  log("Rehearsal");
  await run(memory);
  db.close();
  if (flags[0] === "--remote") {
    log("Remote D1");
    await run(remote());
  }
  if (flags[0] === "--local") {
    const { getPlatformProxy } = await import("wrangler");
    const local = await getPlatformProxy<{ DB: import("@cloudflare/workers-types").D1Database }>();
    try {
      log("Local D1");
      await run(async (sql, params = []) => {
        const statement = local.env.DB.prepare(sql);
        return (await (params.length ? statement.bind(...params) : statement).all<Row>()).results;
      });
    } finally {
      await local.dispose();
    }
  }
}
if (import.meta.main) await main();
