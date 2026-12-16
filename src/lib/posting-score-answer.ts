import { Effect, Schema } from "effect";

/** What the model answers; lenient on purpose, cleaned up in toScore. */
const answerSchema = Schema.Struct({
  score: Schema.Finite,
  reasons: Schema.Array(Schema.String),
  concerns: Schema.Array(Schema.String),
  cvId: Schema.String,
});

type Answer = Schema.Schema.Type<typeof answerSchema>;

const ANSWER_JSON_SCHEMA = {
  type: "object",
  properties: {
    score: { type: "number" },
    reasons: { type: "array", items: { type: "string" } },
    concerns: { type: "array", items: { type: "string" } },
    cvId: { type: "string" },
  },
  required: ["score", "reasons", "concerns", "cvId"],
  additionalProperties: false,
} as const;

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

/** Decodes Workers AI output (parsed JSON object, JSON string, or choices message). */
function parseWorkersAiAnswer(raw: unknown): Effect.Effect<Answer, Schema.SchemaError> {
  const candidate = extractRawAnswer(raw);

  return typeof candidate === "string"
    ? Schema.decodeUnknownEffect(Schema.fromJsonString(answerSchema))(candidate.trim())
    : Schema.decodeUnknownEffect(answerSchema)(candidate);
}

export { ANSWER_JSON_SCHEMA, parseWorkersAiAnswer };
export type { Answer };
