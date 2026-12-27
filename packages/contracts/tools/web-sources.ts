import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Sources } from "./operations.ts";

const WEB = resolve(import.meta.dirname, "../../../apps/web");

/** The source of apps/web, without what is generated. */
export function readWebSources(): Sources {
  const files = readdirSync(resolve(WEB, "src"), { recursive: true, encoding: "utf8" })
    .map((file) => `src/${file.replaceAll("\\", "/")}`)
    .filter((file) => /\.tsx?$/u.test(file) && !file.endsWith(".gen.ts"))
    .toSorted();

  return new Map(files.map((file) => [file, readFileSync(resolve(WEB, file), "utf8")]));
}
