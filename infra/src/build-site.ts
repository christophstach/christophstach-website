// Builds the site as a deployment does and writes it to a directory, for the browser journey
// (apps/web/tools/journey.ts): node src/build-site.ts <directory>
// Its Worker is <directory>/worker/index.js, the browser's files are in <directory>/client.
import { cp, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { viteBuildInProcess } from "@alchemy.run/cloudflare/Workers/Sources/Vite";
import { PlatformServices } from "alchemy/Util/PlatformServices";
import * as Effect from "effect/Effect";
import { COMPATIBILITY, SITE_MAIN, SITE_ROOT } from "./site.ts";

const [out] = process.argv.slice(2);

if (out === undefined) {
  throw new Error("Usage: node src/build-site.ts <directory>");
}

const target = resolve(out);
const root = resolve(SITE_ROOT);

process.env["NODE_ENV"] = "production";
// Vite and its plugins read files relative to the working directory.
process.chdir(root);

const { bundle, client } = await Effect.runPromise(
  Effect.gen(function* () {
    const { clientDirectory, serverBundle } = yield* viteBuildInProcess(
      root,
      {},
      {
        main: join(root, SITE_MAIN),
        compatibilityDate: COMPATIBILITY.date,
        compatibilityFlags: COMPATIBILITY.flags,
      },
    );

    return { bundle: yield* serverBundle, client: clientDirectory };
  }).pipe(Effect.provide(PlatformServices)),
);

if (bundle === undefined || client === undefined) {
  throw new Error("The build has no Worker or nothing for the browser.");
}

// The first file is the entry; the others are where it imports them from.
const [entry, ...others] = bundle.files;
const worker = join(target, "worker");

for (const { path, content } of [
  { ...entry, path: join(dirname(entry.path), "index.js") },
  ...others,
]) {
  const file = join(worker, relative(dirname(entry.path), path));

  // oxlint-disable-next-line eslint/no-await-in-loop -- a few dozen small files.
  await mkdir(dirname(file), { recursive: true });
  // oxlint-disable-next-line eslint/no-await-in-loop -- as above.
  await writeFile(file, content);
}

await cp(resolve(root, client), join(target, "client"), { recursive: true });
