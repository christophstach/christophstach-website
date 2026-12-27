import { Effect } from "effect";
import { eq } from "drizzle-orm";
import type { Profile } from "@christophstach/contracts/data/cv";
import { coverLetters, cvProfile, cvs } from "../../server/db/schema.ts";
import { type Database, dbQuery } from "../effect/db.ts";
import { type ConfigError, DatabaseError } from "../effect/errors.ts";
import { stored } from "../stored/cv.ts";

/** The CV's header, the one row of cv_profile. */
const loadProfileEffect = Effect.fn("profile.loadProfile")(function* (): Effect.fn.Return<
  Profile,
  DatabaseError | ConfigError,
  Database
> {
  const [row] = yield* dbQuery(
    (db) => db.select().from(cvProfile).where(eq(cvProfile.id, 1)),
    "Failed to load CV profile.",
  ).pipe(stored.profiles);

  if (!row) {
    return yield* new DatabaseError({ message: "No CV profile in the database." });
  }

  return {
    name: row.name,
    role: row.role,
    location: row.location,
    email: row.email,
    phone: row.phone,
    links: row.links,
  };
});

/** Writes the profile; CVs and letters print it, so their page checks are out of date. */
const saveProfileEffect = Effect.fn("profile.saveProfile")((
  profile: Profile,
): Effect.Effect<void, DatabaseError | ConfigError, Database> => {
  return dbQuery(async (tx) => {
    const columns = { ...profile, updatedAt: new Date() };

    await tx.batch([
      tx
        .insert(cvProfile)
        .values({ id: 1, ...columns })
        .onConflictDoUpdate({ target: cvProfile.id, set: columns }),
      tx.update(cvs).set({ pageFillsBuild: "" }),
      tx.update(coverLetters).set({ pageFillsBuild: "" }),
    ]);
  }, "Failed to save CV profile.");
});

export { loadProfileEffect, saveProfileEffect };
