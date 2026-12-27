import { type Failure, thrown } from "@christophstach/contracts/telemetry/fields";
import { Context, Effect, Layer } from "effect";
import { type DatabaseClient, connect } from "../db.ts";
import { ConfigError, DatabaseError } from "./errors.ts";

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

/** The innermost cause: Drizzle and D1 each wrap the one before. */
function rootCause(error: unknown): unknown {
  let current = error;
  for (let depth = 0; depth < 5; depth += 1) {
    const cause = readProperty(current, "cause");
    if (cause === undefined || cause === null) {
      break;
    }
    current = cause;
  }

  return current;
}

/**
 * Why a query failed, as a code for the log. Never the driver's words: they quote
 * the query's parameters.
 */
export function databaseFailureCode(cause: unknown): string {
  const given = readProperty(rootCause(cause), "message");
  const message = typeof given === "string" ? given : "";
  const sqlite = /SQLITE_[A-Z_]+/u.exec(message)?.[0];

  if (sqlite !== undefined) {
    return sqlite;
  }

  if (/overloaded|too many requests/iu.test(message)) {
    return "overloaded";
  }

  if (/network connection|connection lost|disconnected|fetch failed/iu.test(message)) {
    return "connection";
  }

  if (/timed? ?out|reset/iu.test(message)) {
    return "timeout";
  }

  return /locked|busy/iu.test(message) ? "locked" : "other";
}

/**
 * A failed query for the log: the code, and the class of the innermost error with its place
 * in our code, which tell a bug of ours ("TypeError") from D1's "other".
 */
export function databaseFailure(
  cause: unknown,
): { reason: string } & Pick<Failure, "error" | "at"> {
  const { at, error } = thrown(rootCause(cause));

  return { reason: databaseFailureCode(cause), error, at };
}

export const DatabaseLive: Layer.Layer<Database> = Layer.succeed(Database, {
  client: getClient,
  query: (fn, message = "Database query failed.") =>
    Effect.flatMap(getClient, (db) =>
      Effect.tryPromise({
        try: () => fn(db),
        catch: (cause) => new DatabaseError({ message, cause }),
      }).pipe(
        // The caller learns that it failed; only this says why.
        Effect.tapError(({ cause }) =>
          isUniqueViolation(cause)
            ? Effect.void
            : Effect.logWarning("Database query failed.", databaseFailure(cause)),
        ),
      ),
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
