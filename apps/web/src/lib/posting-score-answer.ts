import { Effect, Schema } from "effect";

/** What the model answers; lenient on purpose, cleaned up in toScore. */
const answerSchema = Schema.Struct({
  reasons: Schema.Array(Schema.String),
  concerns: Schema.Array(Schema.String),
  score: Schema.Finite,
  cvId: Schema.String,
});

type Answer = Schema.Schema.Type<typeof answerSchema>;

const DESCRIPTION_OMISSION = "\n\n[...middle omitted...]\n\n";

/**
 * Builds the JSON schema with reasons and concerns before score (free
 * structured reasoning before committing to a number) and constrains cvId
 * to the known CVs plus "".
 */
function buildAnswerJsonSchema(cvIds: readonly string[]) {
  const allowedCvIds = ["", ...new Set(cvIds.filter((id) => id !== ""))];

  return {
    type: "object",
    properties: {
      reasons: { type: "array", items: { type: "string" } },
      concerns: { type: "array", items: { type: "string" } },
      score: { type: "integer" },
      cvId: { type: "string", enum: allowedCvIds },
    },
    required: ["reasons", "concerns", "score", "cvId"],
    additionalProperties: false,
  } as const;
}

const ANSWER_JSON_SCHEMA = buildAnswerJsonSchema([]);

const OPENAI_CHAT_MODEL_PREFIXES = [
  "@cf/google/gemma-4-",
  "@cf/qwen/qwen3.8-",
  "@cf/deepseek-ai/deepseek-v4-",
  "@cf/openai/gpt-oss-",
  "@cf/nvidia/nemotron-",
  "@cf/moonshotai/kimi-",
  "@cf/zai-org/glm-",
] as const;

const DISABLE_THINKING_PREFIXES = [
  "@cf/google/gemma-4-",
  "@cf/zai-org/glm-4.7-",
  "@cf/moonshotai/kimi-k2.7-",
] as const;

const REASONING_EFFORT_PREFIXES = [
  "@cf/qwen/qwen3.8-",
  "@cf/deepseek-ai/deepseek-v4-",
  "@cf/openai/gpt-oss-",
  "@cf/moonshotai/kimi-k2.6",
  "@cf/zai-org/glm-5.",
] as const;

const GUIDED_JSON_PREFIXES = [
  "@cf/google/gemma-3-",
  "@cf/mistralai/mistral-small-3.1-",
  "@cf/qwen/qwq-",
] as const;

function matchesAnyPrefix(model: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => model.startsWith(prefix));
}

/**
 * Builds the Workers AI payload for the configured model family:
 * - OpenAI ChatCompletions models (e.g. Gemma 4, Qwen 3.8, GPT-OSS) use the
 *   wrapped `json_schema: { name, strict, schema }` format.
 * - `guided_json` models (e.g. Gemma 3, Mistral Small 3.1, QwQ) use `guided_json`.
 * - Legacy Workers AI models (e.g. Llama 3.3 / 4, Qwen 3 30B) take the raw schema.
 */
function buildWorkersAiRequest({
  model,
  system,
  user,
  cvIds,
}: {
  model: string;
  system: string;
  user: string;
  cvIds: readonly string[];
}): Record<string, unknown> {
  const schema = buildAnswerJsonSchema(cvIds);
  const messages = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];

  if (matchesAnyPrefix(model, OPENAI_CHAT_MODEL_PREFIXES)) {
    const usesReasoningEffort = matchesAnyPrefix(model, REASONING_EFFORT_PREFIXES);
    const disableThinking = matchesAnyPrefix(model, DISABLE_THINKING_PREFIXES);

    return {
      messages,
      temperature: 0,
      max_tokens: usesReasoningEffort ? 1024 : 512,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "posting_score",
          strict: true,
          schema,
        },
      },
      ...(disableThinking ? { chat_template_kwargs: { enable_thinking: false } } : {}),
      ...(usesReasoningEffort ? { reasoning_effort: "low" } : {}),
    };
  }

  if (matchesAnyPrefix(model, GUIDED_JSON_PREFIXES)) {
    return {
      messages,
      temperature: 0,
      max_tokens: model.startsWith("@cf/qwen/qwq-") ? 1024 : 512,
      guided_json: schema,
    };
  }

  return {
    messages,
    temperature: 0,
    max_tokens: model.includes("deepseek-r1") ? 1024 : 512,
    response_format: {
      type: "json_schema",
      json_schema: schema,
    },
  };
}

/**
 * Normalizes whitespace and trims long ads by keeping head (~70%) and tail (~30%),
 * preserving both the role summary at the top and requirements/salary at the bottom.
 */
function trimDescription(raw: string, maxChars = 10_000): string {
  const cleaned = raw
    .replaceAll(/\r\n?/gu, "\n")
    .replaceAll(/[ \t]+/gu, " ")
    .replaceAll(/ *\n */gu, "\n")
    .replaceAll(/\n{3,}/gu, "\n\n")
    .trim();

  if (cleaned.length <= maxChars) {
    return cleaned;
  }

  const budget = Math.max(0, maxChars - DESCRIPTION_OMISSION.length);
  const headChars = Math.floor(budget * 0.7);
  const tailChars = budget - headChars;

  return `${cleaned.slice(0, headChars).trimEnd()}${DESCRIPTION_OMISSION}${cleaned.slice(-tailChars).trimStart()}`;
}

const FATAL_ERROR_PATTERNS = [
  /\b429\b/u,
  /quota/iu,
  /neuron/iu,
  /rate[\s-]?limit/iu,
  /too many requests/iu,
  /daily.*limit|limit.*exceeded/iu,
  /paid\b/iu,
  /binding/iu,
  /unauthorized|forbidden|authentication/iu,
  /no such model|model not found|invalid model/iu,
] as const;

/**
 * Errors that will fail every subsequent posting in the run (e.g. daily neuron
 * quota exhausted, bad model name, missing binding). Non-fatal errors (single
 * timeout or malformed output) skip the posting instead of blocking the queue.
 */
function isFatalScoringError(message: string): boolean {
  return FATAL_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

const responseFieldSchema = Schema.Struct({
  response: Schema.Unknown,
});

const openAiChoicesSchema = Schema.Struct({
  choices: Schema.Array(
    Schema.Struct({
      message: Schema.Struct({
        content: Schema.Unknown,
      }),
    }),
  ),
});

function extractRawAnswer(raw: unknown): unknown {
  const fromResponse = Schema.decodeUnknownOption(responseFieldSchema)(raw);
  if (fromResponse._tag === "Some") {
    return fromResponse.value.response;
  }

  const fromChoices = Schema.decodeUnknownOption(openAiChoicesSchema)(raw);
  if (fromChoices._tag === "Some") {
    return fromChoices.value.choices[0]?.message.content;
  }

  return raw;
}

function stripJsonFence(text: string): string {
  const trimmed = text.trim();
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/iu.exec(trimmed);

  return match?.[1]?.trim() ?? trimmed;
}

/** Decodes Workers AI output (parsed JSON object, JSON string, or choices message). */
function parseWorkersAiAnswer(raw: unknown): Effect.Effect<Answer, Schema.SchemaError> {
  const candidate = extractRawAnswer(raw);

  return typeof candidate === "string"
    ? Schema.decodeEffect(Schema.fromJsonString(answerSchema))(stripJsonFence(candidate))
    : Schema.decodeUnknownEffect(answerSchema)(candidate);
}

export {
  ANSWER_JSON_SCHEMA,
  buildAnswerJsonSchema,
  buildWorkersAiRequest,
  isFatalScoringError,
  parseWorkersAiAnswer,
  trimDescription,
};
export type { Answer };
