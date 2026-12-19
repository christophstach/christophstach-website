import { defineConfig } from "drizzle-kit";

// Generate SQLite migrations here. Wrangler applies them to the selected D1 binding.
export default defineConfig({
  dialect: "sqlite",
  schema: "./server/db/schema.ts",
  out: "./server/db/migrations",
  casing: "snake_case",
});
