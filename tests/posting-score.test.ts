import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect } from "effect";
import { parseWorkersAiAnswer } from "../src/lib/posting-score-answer.ts";

await test("decodes Workers AI structured JSON object, JSON string, and choices payloads", async () => {
  const sample = {
    score: 88,
    reasons: ["Strong TypeScript match"],
    concerns: [],
    cvId: "staff",
  };

  assert.deepEqual(await Effect.runPromise(parseWorkersAiAnswer({ response: sample })), sample);
  assert.deepEqual(
    await Effect.runPromise(parseWorkersAiAnswer({ response: JSON.stringify(sample) })),
    sample,
  );
  assert.deepEqual(
    await Effect.runPromise(
      parseWorkersAiAnswer({
        choices: [{ message: { content: JSON.stringify(sample) } }],
      }),
    ),
    sample,
  );
  await assert.rejects(
    Effect.runPromise(parseWorkersAiAnswer({ response: { score: "not-a-number" } })),
  );
});
