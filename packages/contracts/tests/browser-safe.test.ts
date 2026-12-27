import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { isNode, parse, walk } from "../tools/syntax.ts";

const src = resolve(import.meta.dirname, "../src");

it("imports nothing but Effect and its own files, so a browser may load all of it", () => {
  const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((file) =>
    file.endsWith(".ts"),
  );
  const outside = files.flatMap((file) => {
    const imported: string[] = [];

    walk(parse(file, readFileSync(resolve(src, file), "utf8")), ({ source }) => {
      const from: unknown = isNode(source) ? source["value"] : undefined;

      if (typeof from === "string" && !/^(?:effect(?:\/|$)|\.{1,2}\/)/u.test(from)) {
        imported.push(`${file}: ${from}`);
      }

      // Out of the package is outside too.
      if (typeof from === "string" && from.startsWith(".")) {
        const target = resolve(src, file, "..", from);

        if (!target.startsWith(`${src}/`)) {
          imported.push(`${file}: ${from}`);
        }
      }
    });

    return imported;
  });

  expect(files.length).toBeGreaterThan(20);
  expect(outside).toEqual([]);
});
