// Kit v1 groups each migration and snapshot in a timestamped directory.
// Alchemy accepts only the flat, numbered SQL history. Reconstruct Kit's
// layout in scratch and copy back only newly generated pairs.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, rmSync, constants } from "node:fs";
import path from "node:path";

const api = path.resolve(import.meta.dirname, "..");
const migrations = path.join(api, "server/db/migrations");
const snapshots = path.join(api, "server/db/snapshots");
const scratch = path.join(api, ".drizzle");
const history = readdirSync(migrations).toSorted();
const metadata = readdirSync(snapshots).toSorted();

if (history.length !== metadata.length) throw new Error("Missing migration or snapshot.");
rmSync(scratch, { recursive: true, force: true });
try {
  const existing = new Set<string>();
  for (const [index, file] of history.entries()) {
    const snapshot = metadata[index];
    const name = snapshot?.replace(/\.json$/u, "");
    if (
      snapshot === undefined ||
      name === undefined ||
      !/^\d{14}_/u.test(name) ||
      file !== `${String(index).padStart(4, "0")}_${name.slice(15)}.sql`
    ) {
      throw new Error(`Migration and snapshot disagree at ${file}.`);
    }
    existing.add(name);
    const dir = path.join(scratch, name);
    mkdirSync(dir, { recursive: true });
    copyFileSync(path.join(migrations, file), path.join(dir, "migration.sql"));
    copyFileSync(path.join(snapshots, snapshot), path.join(dir, "snapshot.json"));
  }

  const { status } = spawnSync("drizzle-kit", ["generate", ...process.argv.slice(2)], {
    cwd: api,
    stdio: "inherit",
  });
  if (status === 0) {
    for (const name of readdirSync(scratch).toSorted()) {
      if (existing.has(name)) continue;
      if (!/^\d{14}_/u.test(name) || name <= (metadata.at(-1) ?? "")) {
        throw new Error("Expected a newer timestamped Kit migration.");
      }
      const file = `${String(existing.size).padStart(4, "0")}_${name.slice(15)}.sql`;
      const dir = path.join(scratch, name);
      copyFileSync(
        path.join(dir, "snapshot.json"),
        path.join(snapshots, `${name}.json`),
        constants.COPYFILE_EXCL,
      );
      copyFileSync(
        path.join(dir, "migration.sql"),
        path.join(migrations, file),
        constants.COPYFILE_EXCL,
      );
      existing.add(name);
      process.stdout.write(`Added server/db/migrations/${file}\n`);
    }
  }
  process.exitCode = status ?? 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
