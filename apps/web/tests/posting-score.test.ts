import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import {
  buildAnswerJsonSchema,
  buildWorkersAiRequest,
  isFatalScoringError,
  parseWorkersAiAnswer,
  trimDescription,
} from "../src/lib/posting-score-answer.ts";
import { POSTING_SCORE_EVAL_CASES } from "./fixtures/posting-score-eval.ts";

describe("parseWorkersAiAnswer", () => {
  it("decodes structured JSON objects, JSON strings, fenced JSON, and choices payloads", async () => {
    const sample = {
      reasons: ["Strong TypeScript match"],
      concerns: [],
      score: 88,
      cvId: "staff",
    };

    expect(await Effect.runPromise(parseWorkersAiAnswer({ response: sample }))).toEqual(sample);
    expect(
      await Effect.runPromise(parseWorkersAiAnswer({ response: JSON.stringify(sample) })),
    ).toEqual(sample);
    expect(
      await Effect.runPromise(
        parseWorkersAiAnswer({
          choices: [{ message: { content: JSON.stringify(sample) } }],
        }),
      ),
    ).toEqual(sample);
    expect(
      await Effect.runPromise(
        parseWorkersAiAnswer({
          choices: [{ message: { content: `\`\`\`json\n${JSON.stringify(sample)}\n\`\`\`` } }],
        }),
      ),
    ).toEqual(sample);
    await expect(
      Effect.runPromise(parseWorkersAiAnswer({ response: { score: "not-a-number" } })),
    ).rejects.toThrow();
  });
});

describe("buildAnswerJsonSchema", () => {
  it("orders reasons and concerns before score and constrains cvId to known CVs", () => {
    const schema = buildAnswerJsonSchema(["staff", "frontend", "staff", ""]);

    expect(Object.keys(schema.properties)).toEqual(["reasons", "concerns", "score", "cvId"]);
    expect(schema.required).toEqual(["reasons", "concerns", "score", "cvId"]);
    expect(schema.properties.cvId.enum).toEqual(["", "staff", "frontend"]);
  });
});

describe("buildWorkersAiRequest", () => {
  it("formats Gemma 4 with OpenAI json_schema, temperature 0, and thinking disabled", () => {
    const request = buildWorkersAiRequest({
      model: "@cf/google/gemma-4-26b-a4b-it",
      system: "sys",
      user: "usr",
      cvIds: ["staff"],
    });

    expect(request.temperature).toBe(0);
    expect(request.max_tokens).toBe(512);
    expect(request.chat_template_kwargs).toEqual({ enable_thinking: false });
    expect(request.response_format).toEqual({
      type: "json_schema",
      json_schema: {
        name: "posting_score",
        strict: true,
        schema: buildAnswerJsonSchema(["staff"]),
      },
    });
  });

  it("formats reasoning_effort models with low effort and 1024 max_tokens", () => {
    const request = buildWorkersAiRequest({
      model: "@cf/qwen/qwen3.8-27b",
      system: "sys",
      user: "usr",
      cvIds: ["staff"],
    });

    expect(request.reasoning_effort).toBe("low");
    expect(request.max_tokens).toBe(1024);
    expect("chat_template_kwargs" in request).toBe(false);
  });

  it("formats guided_json models with guided_json", () => {
    const request = buildWorkersAiRequest({
      model: "@cf/google/gemma-3-12b-it",
      system: "sys",
      user: "usr",
      cvIds: ["staff"],
    });

    expect(request.temperature).toBe(0);
    expect("response_format" in request).toBe(false);
    expect(request.guided_json).toEqual(buildAnswerJsonSchema(["staff"]));
  });

  it("formats legacy Workers AI models with raw json_schema", () => {
    const request = buildWorkersAiRequest({
      model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      system: "sys",
      user: "usr",
      cvIds: ["staff"],
    });

    expect(request.temperature).toBe(0);
    expect(request.response_format).toEqual({
      type: "json_schema",
      json_schema: buildAnswerJsonSchema(["staff"]),
    });
  });
});

describe("trimDescription", () => {
  it("collapses whitespace and keeps head and tail when over limit", () => {
    expect(trimDescription("  Hello   world \r\n\r\n\r\n  line 2  ")).toBe("Hello world\n\nline 2");

    const head = `HEAD ${"a".repeat(800)}`;
    const middle = `MIDDLE ${"m".repeat(500)}`;
    const tail = `${"z".repeat(400)} SALARY €120k`;
    const trimmed = trimDescription(`${head}\n${middle}\n${tail}`, 300);

    expect(trimmed.length).toBeLessThanOrEqual(300);
    expect(trimmed.startsWith("HEAD ")).toBe(true);
    expect(trimmed.includes("[...middle omitted...]")).toBe(true);
    expect(trimmed.endsWith("SALARY €120k")).toBe(true);
  });
});

describe("isFatalScoringError", () => {
  it("distinguishes quota/account errors from isolated per-posting failures", () => {
    expect(isFatalScoringError("429 Too Many Requests: daily neuron quota exceeded")).toBe(true);
    expect(isFatalScoringError("Cloudflare Workers AI binding (AI) is not available")).toBe(true);
    expect(isFatalScoringError("Model requires a paid plan")).toBe(true);
    expect(isFatalScoringError("Workers AI returned an unexpected score payload.")).toBe(false);
    expect(isFatalScoringError("Scoring timed out.")).toBe(false);
  });
});

describe("posting score eval fixture", () => {
  it("provides valid score ranges and builds bounded requests for every case", () => {
    expect(POSTING_SCORE_EVAL_CASES.length).toBeGreaterThanOrEqual(8);

    for (const item of POSTING_SCORE_EVAL_CASES) {
      const [min, max] = item.expectedRange;

      expect(min >= 0 && max <= 100 && min <= max, `${item.id} has valid range`).toBe(true);
      const trimmed = trimDescription(item.description, 10_000);
      expect(trimmed.length <= 10_000, `${item.id} fits description budget`).toBe(true);
    }
  });
});
