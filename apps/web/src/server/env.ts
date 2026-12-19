import "server-only";
import { env as workerEnv } from "cloudflare:workers";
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

const ServerEnvSchema = Schema.Struct({
  SESSION_SECRET: Schema.String.check(
    Schema.makeFilter(
      (value) =>
        value.split(",").every((secret) => secret.trim().length >= 32) ||
        "Every SESSION_SECRET must be at least 32 characters",
    ),
  ),
  GITHUB_CLIENT_ID: Schema.String.check(Schema.isMinLength(1)),
  GITHUB_CLIENT_SECRET: Schema.String.check(Schema.isMinLength(1)),
  ADMIN_GITHUB_USER_ID: Schema.String.check(Schema.isPattern(/^\d+$/u)).pipe(
    Schema.decodeTo(Schema.Int, {
      decode: SchemaGetter.transform(Number),
      encode: SchemaGetter.transform(String),
    }),
  ),
  CV_PDF_CHROME_PATH: optionalSetting(Schema.String.check(Schema.isMinLength(1))),
  CACHE_PURGE_TOKEN: optionalSetting(Schema.String.check(Schema.isMinLength(1))),
  CLOUDFLARE_ZONE_ID: optionalSetting(Schema.String.check(Schema.isPattern(/^[a-f0-9]{32}$/iu))),
  CRON_SECRET: optionalSetting(Schema.String.check(Schema.isMinLength(16))),
  APP_STAGE: optionalSetting(Schema.String.check(Schema.isMinLength(1))),
  JOB_SCORE_MODEL: optionalSetting(
    Schema.String.check(Schema.isPattern(/^@(?:cf|hf)\/[\w.-]+\/[\w.:-]+$/u)),
  ),
});

export type ServerEnv = typeof ServerEnvSchema.Type;

const decodeServerEnv = Schema.decodeUnknownSync(ServerEnvSchema);

let cached: ServerEnv | undefined;

function readWorkerKey(key: string): unknown {
  const fromWorker: unknown = Reflect.get(workerEnv, key);
  if (fromWorker !== undefined) {
    return fromWorker;
  }

  return typeof process === "undefined" ? undefined : process.env[key];
}

/** Validates and returns the Worker server environment via Effect Schema. */
export function getServerEnv(): ServerEnv {
  cached ??= decodeServerEnv({
    SESSION_SECRET: readWorkerKey("SESSION_SECRET"),
    GITHUB_CLIENT_ID: readWorkerKey("GITHUB_CLIENT_ID"),
    GITHUB_CLIENT_SECRET: readWorkerKey("GITHUB_CLIENT_SECRET"),
    ADMIN_GITHUB_USER_ID: readWorkerKey("ADMIN_GITHUB_USER_ID"),
    CV_PDF_CHROME_PATH: readWorkerKey("CV_PDF_CHROME_PATH"),
    CACHE_PURGE_TOKEN: readWorkerKey("CACHE_PURGE_TOKEN"),
    CLOUDFLARE_ZONE_ID: readWorkerKey("CLOUDFLARE_ZONE_ID"),
    CRON_SECRET: readWorkerKey("CRON_SECRET"),
    APP_STAGE: readWorkerKey("APP_STAGE"),
    JOB_SCORE_MODEL: readWorkerKey("JOB_SCORE_MODEL"),
  });

  return cached;
}

/** Lazy validated view of the Worker server environment. */
export const env: ServerEnv = {
  get SESSION_SECRET() {
    return getServerEnv().SESSION_SECRET;
  },
  get GITHUB_CLIENT_ID() {
    return getServerEnv().GITHUB_CLIENT_ID;
  },
  get GITHUB_CLIENT_SECRET() {
    return getServerEnv().GITHUB_CLIENT_SECRET;
  },
  get ADMIN_GITHUB_USER_ID() {
    return getServerEnv().ADMIN_GITHUB_USER_ID;
  },
  get CV_PDF_CHROME_PATH() {
    return getServerEnv().CV_PDF_CHROME_PATH;
  },
  get CACHE_PURGE_TOKEN() {
    return getServerEnv().CACHE_PURGE_TOKEN;
  },
  get CLOUDFLARE_ZONE_ID() {
    return getServerEnv().CLOUDFLARE_ZONE_ID;
  },
  get CRON_SECRET() {
    return getServerEnv().CRON_SECRET;
  },
  get APP_STAGE() {
    return getServerEnv().APP_STAGE;
  },
  get JOB_SCORE_MODEL() {
    return getServerEnv().JOB_SCORE_MODEL;
  },
};
