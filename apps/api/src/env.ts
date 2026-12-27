import { env as workerEnv } from "cloudflare:workers";
import { Schema } from "effect";
import { ServerEnvSchema } from "./settings.ts";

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
    CACHE_PURGE_TOKEN: readWorkerKey("CACHE_PURGE_TOKEN"),
    CLOUDFLARE_ZONE_ID: readWorkerKey("CLOUDFLARE_ZONE_ID"),
    CRON_SECRET: readWorkerKey("CRON_SECRET"),
    APP_STAGE: readWorkerKey("APP_STAGE"),
    WEB_BUILD_ID: readWorkerKey("WEB_BUILD_ID"),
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
  get WEB_BUILD_ID() {
    return getServerEnv().WEB_BUILD_ID;
  },
  get JOB_SCORE_MODEL() {
    return getServerEnv().JOB_SCORE_MODEL;
  },
};
