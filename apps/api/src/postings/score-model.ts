import { env } from "../env.ts";

/** Default Cloudflare Workers AI model: Gemma 4 26B A4B MoE (free-tier, fast, strict JSON schema). */
const DEFAULT_MODEL = "@cf/google/gemma-4-26b-a4b-it";

/** The model that scores postings. */
export function scoreModel(): string {
  return env.JOB_SCORE_MODEL ?? DEFAULT_MODEL;
}
