import "server-only";
import { Context, Effect, Layer } from "effect";
import { type DatabaseClient, connect } from "../db";
import { ConfigError, DatabaseError } from "./errors";

export interface DatabaseService {
  readonly client: Effect.Effect<DatabaseClient, ConfigError>;
  readonly query: <A>(
    fn: (db: DatabaseClient) => Promise<A>,
    message?: string,
  ) => Effect.Effect<A, DatabaseError | ConfigError>;
}

export class Database extends Context.Service<Database, DatabaseService>()("app/Database") {}

const getClient = Effect.tryPromise({
  try: connect,
  catch: (cause) => new ConfigError({ message: "Could not access D1 binding DB.", cause }),
});

export const DatabaseLive: Layer.Layer<Database> = Layer.succeed(Database, {
  client: getClient,
  query: (fn, message = "Database query failed.") =>
    Effect.flatMap(getClient, (db) =>
      Effect.tryPromise({
        try: () => fn(db),
        catch: (cause) => new DatabaseError({ message, cause }),
      }),
    ),
});

/** Executes a Drizzle query against the `Database` service. */
export function dbQuery<A>(
  fn: (db: DatabaseClient) => Promise<A>,
  message = "Database query failed.",
): Effect.Effect<A, DatabaseError | ConfigError, Database> {
  return Effect.flatMap(Database, (database) => database.query(fn, message));
}

function readProperty(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }

  return Reflect.get(value, key);
}

/** Drizzle and D1 both wrap SQLite failures. Only unique conflicts map to 409. */
export function isUniqueViolation(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 5 && current !== null && current !== undefined; depth += 1) {
    const message = readProperty(current, "message");
    if (typeof message === "string" && /^(?:D1_ERROR: )?UNIQUE constraint failed:/u.test(message))
      return true;
    current = readProperty(current, "cause");
  }
  return false;
}
