import { Schema, SchemaGetter } from "effect";

const UnsetSettingSchema = Schema.Union([Schema.Literal(""), Schema.Undefined]).pipe(
  Schema.decodeTo(Schema.Undefined, {
    decode: SchemaGetter.transform(() => undefined),
    encode: SchemaGetter.transform(() => undefined),
  }),
);

function optionalSetting<S extends Schema.Codec<string, string>>(schema: S) {
  return Schema.Union([UnsetSettingSchema, schema]);
}

/** What the API reads from its bindings (env.ts). */
const ServerEnvSchema = Schema.Struct({
  SESSION_SECRET: Schema.String.check(
    Schema.makeFilter(
      (value) =>
        value.split(",").every((secret) => secret.trim().length >= 32) ||
        "Every SESSION_SECRET must be at least 32 characters",
    ),
  ),
  GOOGLE_CLIENT_ID: Schema.String.check(Schema.isMinLength(1)),
  GOOGLE_CLIENT_SECRET: Schema.String.check(Schema.isMinLength(1)),
  /** Lower case, as Better Auth stores addresses. */
  ADMIN_GOOGLE_EMAIL: Schema.String.check(Schema.isPattern(/^[^\s@]+@[^\s@]+$/u)).pipe(
    Schema.decodeTo(Schema.String, {
      decode: SchemaGetter.transform((email) => email.toLowerCase()),
      encode: SchemaGetter.transform((email) => email),
    }),
  ),
  CACHE_PURGE_TOKEN: optionalSetting(Schema.String.check(Schema.isMinLength(1))),
  CLOUDFLARE_ZONE_ID: optionalSetting(Schema.String.check(Schema.isPattern(/^[a-f0-9]{32}$/iu))),
  CRON_SECRET: optionalSetting(Schema.String.check(Schema.isMinLength(16))),
  APP_STAGE: optionalSetting(Schema.String.check(Schema.isMinLength(1))),
  /** The site's build, the same id web has; see deployment.ts. */
  WEB_BUILD_ID: optionalSetting(Schema.String.check(Schema.isMinLength(1))),
  JOB_SCORE_MODEL: optionalSetting(
    Schema.String.check(Schema.isPattern(/^@(?:cf|hf)\/[\w.-]+\/[\w.:-]+$/u)),
  ),
});

export { ServerEnvSchema };
