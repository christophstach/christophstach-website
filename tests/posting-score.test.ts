import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Effect } from "effect";
import {
  buildAnswerJsonSchema,
  buildWorkersAiRequest,
  isFatalScoringError,
  parseWorkersAiAnswer,
  trimDescription,
} from "../src/lib/posting-score-answer.ts";
import { POSTING_SCORE_EVAL_CASES } from "./fixtures/posting-score-eval.ts";

await describe("parseWorkersAiAnswer", async () => {
  await it("decodes structured JSON objects, JSON strings, fenced JSON, and choices payloads", async () => {
    const sample = {
      reasons: ["Strong TypeScript match"],
      concerns: [],
      score: 88,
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
    assert.deepEqual(
      await Effect.runPromise(
        parseWorkersAiAnswer({
          choices: [{ message: { content: `\`\`\`json\n${JSON.stringify(sample)}\n\`\`\`` } }],
        }),
      ),
      sample,
    );
    await assert.rejects(
      Effect.runPromise(parseWorkersAiAnswer({ response: { score: "not-a-number" } })),
    );
  });
});

await describe("buildAnswerJsonSchema", async () => {
  await it("orders reasons and concerns before score and constrains cvId to known CVs", () => {
    const schema = buildAnswerJsonSchema(["staff", "frontend", "staff", ""]);

    assert.deepEqual(Object.keys(schema.properties), ["reasons", "concerns", "score", "cvId"]);
    assert.deepEqual(schema.required, ["reasons", "concerns", "score", "cvId"]);
    assert.deepEqual(schema.properties.cvId.enum, ["", "staff", "frontend"]);
  });
});

await describe("buildWorkersAiRequest", async () => {
  await it("formats Gemma 4 with OpenAI json_schema, temperature 0, and thinking disabled", () => {
    const request = buildWorkersAiRequest({
      model: "@cf/google/gemma-4-26b-a4b-it",
      system: "sys",
      user: "usr",
      cvIds: ["staff"],
    });

    assert.equal(request.temperature, 0);
    assert.equal(request.max_tokens, 512);
    assert.deepEqual(request.chat_template_kwargs, { enable_thinking: false });
    assert.deepEqual(request.response_format, {
      type: "json_schema",
      json_schema: {
        name: "posting_score",
        strict: true,
        schema: buildAnswerJsonSchema(["staff"]),
      },
    });
  });

  await it("formats reasoning_effort models with low effort and 1024 max_tokens", () => {
    const request = buildWorkersAiRequest({
      model: "@cf/qwen/qwen3.8-27b",
      system: "sys",
      user: "usr",
      cvIds: ["staff"],
    });

    assert.equal(request.reasoning_effort, "low");
    assert.equal(request.max_tokens, 1024);
    assert.equal("chat_template_kwargs" in request, false);
  });

  await it("formats guided_json models with guided_json", () => {
    const request = buildWorkersAiRequest({
      model: "@cf/google/gemma-3-12b-it",
      system: "sys",
      user: "usr",
      cvIds: ["staff"],
    });

    assert.equal(request.temperature, 0);
    assert.equal("response_format" in request, false);
    assert.deepEqual(request.guided_json, buildAnswerJsonSchema(["staff"]));
  });

  await it("formats legacy Workers AI models with raw json_schema", () => {
    const request = buildWorkersAiRequest({
      model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      system: "sys",
      user: "usr",
      cvIds: ["staff"],
    });

    assert.equal(request.temperature, 0);
    assert.deepEqual(request.response_format, {
      type: "json_schema",
      json_schema: buildAnswerJsonSchema(["staff"]),
    });
  });
});

await describe("trimDescription", async () => {
  await it("collapses whitespace and keeps head and tail when over limit", () => {
    assert.equal(
      trimDescription("  Hello   world \r\n\r\n\r\n  line 2  "),
      "Hello world\n\nline 2",
    );

    const head = `HEAD ${"a".repeat(800)}`;
    const middle = `MIDDLE ${"m".repeat(500)}`;
    const tail = `${"z".repeat(400)} SALARY €120k`;
    const trimmed = trimDescription(`${head}\n${middle}\n${tail}`, 300);

    assert.ok(trimmed.length <= 300);
    assert.ok(trimmed.startsWith("HEAD "));
    assert.ok(trimmed.includes("[...middle omitted...]"));
    assert.ok(trimmed.endsWith("SALARY €120k"));
  });
});

await describe("isFatalScoringError", async () => {
  await it("distinguishes quota/account errors from isolated per-posting failures", () => {
    assert.equal(isFatalScoringError("429 Too Many Requests: daily neuron quota exceeded"), true);
    assert.equal(isFatalScoringError("Cloudflare Workers AI binding (AI) is not available"), true);
    assert.equal(isFatalScoringError("Model requires a paid plan"), true);
    assert.equal(isFatalScoringError("Workers AI returned an unexpected score payload."), false);
    assert.equal(isFatalScoringError("Scoring timed out."), false);
  });
});

await describe("posting score eval fixture", async () => {
  await it("provides valid score ranges and builds bounded requests for every case", () => {
    assert.ok(POSTING_SCORE_EVAL_CASES.length >= 8);

    for (const item of POSTING_SCORE_EVAL_CASES) {
      const [min, max] = item.expectedRange;

      assert.ok(min >= 0 && max <= 100 && min <= max, `${item.id} has valid range`);
      const trimmed = trimDescription(item.description, 10_000);
      assert.ok(trimmed.length <= 10_000, `${item.id} fits description budget`);
    }
  });
});
