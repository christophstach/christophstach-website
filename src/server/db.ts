import "server-only";
import {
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
  if (!DB) throw new Error("Missing D1 binding DB.");
  return drizzle(DB, { schema, casing: "snake_case" });
}

export type DatabaseClient = Awaited<ReturnType<typeof connect>>;
