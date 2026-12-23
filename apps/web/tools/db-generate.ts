// `pnpm db:generate`: writes a migration for what changed in server/db/schema.ts.
// Arguments go to drizzle-kit, e.g. `pnpm db:generate --custom --name seed_x`.
//
// drizzle-kit keeps its snapshots in `meta/` beside the migrations, but Alchemy
// refuses to deploy a migrations folder that has one. So they live in
// server/db/snapshots, and drizzle-kit runs in a scratch folder with both.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";

const web = path.resolve(import.meta.dirname, "..");
const migrations = path.join(web, "server/db/migrations");
const snapshots = path.join(web, "server/db/snapshots");
/** `out` in drizzle.config.ts; ignored by git. */
const scratch = path.join(web, ".drizzle");
const scratchMeta = path.join(scratch, "meta");

rmSync(scratch, { recursive: true, force: true });

try {
  cpSync(migrations, scratch, { recursive: true });
  cpSync(snapshots, scratchMeta, { recursive: true });

  const { status } = spawnSync("drizzle-kit", ["generate", ...process.argv.slice(2)], {
    cwd: web,
    stdio: "inherit",
  });

  if (status === 0) {
    for (const file of readdirSync(scratch)) {
      const target = path.join(migrations, file);

      if (file.endsWith(".sql") && !existsSync(target)) {
        cpSync(path.join(scratch, file), target);
        process.stdout.write(`Added server/db/migrations/${file}\n`);
      }
    }

    cpSync(scratchMeta, snapshots, { recursive: true });
  }

  process.exitCode = status ?? 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
