import { defineRelations } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { cvEntryPicks, cvs } from "../server/db/schema.ts";
import { getBindings } from "./bindings.ts";

export const relations = defineRelations({ cvs, cvEntryPicks }, (r) => ({
  cvs: {
    entries: r.many.cvEntryPicks({ from: r.cvs.id, to: r.cvEntryPicks.cvId }),
  },
}));

export async function connect() {
  const { DB } = await getBindings();
  return drizzle(DB, { relations });
}

export type DatabaseClient = Awaited<ReturnType<typeof connect>>;
