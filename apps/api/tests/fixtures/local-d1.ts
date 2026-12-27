import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

const directory = resolve(import.meta.dirname, "../../server/db/migrations");

/** An in-memory database with every migration applied, as D1 has it. */
export function migratedDatabase(): DatabaseSync {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync(directory).toSorted()) {
    sqlite.exec(readFileSync(`${directory}/${file}`, "utf8"));
  }
  return sqlite;
}

class LocalStatement {
  private readonly sqlite: DatabaseSync;
  private readonly query: string;
  private readonly values: SQLInputValue[];

  constructor(sqlite: DatabaseSync, query: string, values: SQLInputValue[] = []) {
    this.sqlite = sqlite;
    this.query = query;
    this.values = values;
  }

  bind(...values: SQLInputValue[]) {
    return new LocalStatement(this.sqlite, this.query, values);
  }

  execute() {
    const statement = this.sqlite.prepare(this.query);
    return { success: true, meta: {}, results: statement.all(...this.values) };
  }

  async all() {
    return this.execute();
  }

  async run() {
    return this.execute();
  }

  async first() {
    return this.execute().results[0] ?? null;
  }

  async raw() {
    const statement = this.sqlite.prepare(this.query);
    statement.setReturnArrays(true);
    return statement.all(...this.values);
  }
}

/** The parts of a D1 binding Drizzle calls; like D1, a batch is one transaction. */
export class LocalD1 {
  readonly sqlite: DatabaseSync;

  constructor(sqlite: DatabaseSync) {
    this.sqlite = sqlite;
  }

  prepare(query: string) {
    return new LocalStatement(this.sqlite, query);
  }

  async batch(statements: LocalStatement[]) {
    this.sqlite.exec("begin");
    try {
      const results = statements.map((statement) => statement.execute());
      this.sqlite.exec("commit");
      return results;
    } catch (error) {
      this.sqlite.exec("rollback");
      throw error;
    }
  }
}
