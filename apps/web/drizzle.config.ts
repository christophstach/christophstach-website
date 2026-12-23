import { defineConfig } from "drizzle-kit";

// Used by tools/db-generate.ts, which copies the result out of the scratch folder.
// Alchemy applies the migrations in server/db/migrations to D1.
export default defineConfig({
  dialect: "sqlite",
  schema: "./server/db/schema.ts",
  out: "./.drizzle",
  casing: "snake_case",
});
