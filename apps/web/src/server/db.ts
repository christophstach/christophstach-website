import "server-only";
import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
  cvEntries,
  cvEntryPicks,
  cvEntryPicksRelations,
  cvs,
  cvsRelations,
  projects,
  skillGroups,
} from "../../server/db/schema";
import { drizzle } from "drizzle-orm/d1";
import { getBindings } from "./bindings";

const schema = {
  user: authUsers,
  session: authSessions,
  account: authAccounts,
  verification: authVerifications,
  cvEntries,
  cvEntryPicks,
  cvEntryPicksRelations,
  cvs,
  cvsRelations,
  projects,
  skillGroups,
};

export async function connect() {
  const { DB } = await getBindings();
  return drizzle(DB, { schema, casing: "snake_case" });
}

export type DatabaseClient = Awaited<ReturnType<typeof connect>>;
