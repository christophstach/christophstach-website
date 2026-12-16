import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Effect } from "effect";

const VIRTUAL_STUBS = new Set(["server-only", "virtual:solid-env/server", "@solidjs/web"]);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (VIRTUAL_STUBS.has(specifier)) {
      return { shortCircuit: true, url: `virtual-test-stub:${specifier}` };
    }

    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith("file:") === true &&
      !/\.[a-z0-9]+$/iu.test(specifier)
    ) {
      const parentUrl = new URL(context.parentURL);
      const fileCandidate = new URL(`${specifier}.ts`, parentUrl);

      if (existsSync(fileURLToPath(fileCandidate))) {
        return { shortCircuit: true, url: pathToFileURL(fileURLToPath(fileCandidate)).href };
      }

      const indexCandidate = new URL(`${specifier}/index.ts`, parentUrl);

      if (existsSync(fileURLToPath(indexCandidate))) {
        return { shortCircuit: true, url: pathToFileURL(fileURLToPath(indexCandidate)).href };
      }
    }

    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === "virtual-test-stub:server-only") {
      return { format: "module", shortCircuit: true, source: "export {};" };
    }

    if (url === "virtual-test-stub:virtual:solid-env/server") {
      return { format: "module", shortCircuit: true, source: "export const env = {};" };
    }

    if (url === "virtual-test-stub:@solidjs/web") {
      return {
        format: "module",
        shortCircuit: true,
        source:
          "export const getRequestEvent = () => undefined; export const markSafeError = (e) => e;",
      };
    }

    return nextLoad(url, context);
  },
});

const { parseWorkersAiAnswerEffect } = await import("../src/server/posting-score.ts");

await test("decodes Workers AI structured JSON object, JSON string, and choices payloads", async () => {
  const sample = {
    score: 88,
    reasons: ["Strong TypeScript match"],
    concerns: [],
    cvId: "staff",
  };

  assert.deepEqual(
    await Effect.runPromise(parseWorkersAiAnswerEffect({ response: sample })),
    sample,
  );
  assert.deepEqual(
    await Effect.runPromise(parseWorkersAiAnswerEffect({ response: JSON.stringify(sample) })),
    sample,
  );
  assert.deepEqual(
    await Effect.runPromise(
      parseWorkersAiAnswerEffect({
        choices: [{ message: { content: JSON.stringify(sample) } }],
      }),
    ),
    sample,
  );
  await assert.rejects(
    Effect.runPromise(parseWorkersAiAnswerEffect({ response: { score: "not-a-number" } })),
    /unexpected score payload/u,
  );
});
