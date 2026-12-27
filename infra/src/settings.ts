import * as Config from "effect/Config";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { ServerEnvSchema } from "../../apps/api/src/settings.ts";
import { ExportSettingsSchema } from "../../packages/contracts/src/telemetry/export-settings.ts";

// The API Worker's settings, read before anything is deployed: a remote stage without
// one of them, or with one the API would refuse on its first request, stops here.

const fields = { ...ServerEnvSchema.fields, ...ExportSettingsSchema.fields };

const SECRETS = [
  "SESSION_SECRET",
  "GOOGLE_CLIENT_SECRET",
  // Not a secret as such, but nobody else's business.
  "ADMIN_GOOGLE_EMAIL",
  "CRON_SECRET",
  "CACHE_PURGE_TOKEN",
  "OTEL_EXPORTER_OTLP_HEADERS",
] as const;
const PLAIN = [
  "GOOGLE_CLIENT_ID",
  "CLOUDFLARE_ZONE_ID",
  "JOB_SCORE_MODEL",
  "OTEL_EXPORTER_OTLP_ENDPOINT",
] as const;

type SecretName = (typeof SECRETS)[number];
type PlainName = (typeof PLAIN)[number];
type Name = SecretName | PlainName;

/** The API has a default of its own for the model; without an endpoint no span is exported. */
const OPTIONAL: ReadonlySet<Name> = new Set<Name>([
  "JOB_SCORE_MODEL",
  "OTEL_EXPORTER_OTLP_ENDPOINT",
  "OTEL_EXPORTER_OTLP_HEADERS",
]);

/** What local development runs with; none of them opens anything. */
const DEV_DEFAULTS: Partial<Record<Name, string>> = {
  SESSION_SECRET: "dev-only-session-secret-change-before-deploying-32chars",
  GOOGLE_CLIENT_ID: "dev-google-client-id",
  GOOGLE_CLIENT_SECRET: "dev-google-client-secret",
  ADMIN_GOOGLE_EMAIL: "owner@example.com",
};

/** Names what is wrong, never a value. */
class SettingsError extends Data.TaggedError("SettingsError")<{ readonly message: string }> {}

function readOne(name: Name, dev: boolean) {
  return Config.Redacted(name).pipe(
    Config.option,
    Effect.map((given) => {
      const value = Option.match(given, { onNone: () => "", onSome: Redacted.value });

      return { name, value: value === "" && dev ? (DEV_DEFAULTS[name] ?? "") : value };
    }),
  );
}

function list(names: readonly Name[]): string {
  return names.join(", ");
}

/** The settings as bindings; one that isn't set gets none. */
export function readSettings({ dev }: { dev: boolean }) {
  return Effect.gen(function* () {
    const read = yield* Effect.forEach([...SECRETS, ...PLAIN], (name) => readOne(name, dev));
    const missing = read.filter(({ name, value }) => value === "" && !OPTIONAL.has(name));
    const invalid = read.filter(
      ({ name, value }) => value !== "" && Option.isNone(Schema.decodeOption(fields[name])(value)),
    );

    if (!dev && missing.length > 0) {
      return yield* new SettingsError({
        message: `Missing deployment settings: ${list(missing.map(({ name }) => name))}.`,
      });
    }

    if (invalid.length > 0) {
      return yield* new SettingsError({
        message: `Invalid deployment settings: ${list(invalid.map(({ name }) => name))}.`,
      });
    }

    const secrets = new Set<Name>(SECRETS);
    const bindings: Partial<Record<Name, string | Redacted.Redacted>> = {};

    for (const { name, value } of read) {
      if (value !== "") {
        bindings[name] = secrets.has(name) ? Redacted.make(value) : value;
      }
    }

    return bindings;
  });
}

/** Of those settings, what the site gets too: where its own spans go. */
export function exportSettings({
  OTEL_EXPORTER_OTLP_ENDPOINT,
  OTEL_EXPORTER_OTLP_HEADERS,
}: Partial<Record<Name, string | Redacted.Redacted>>) {
  return {
    ...(OTEL_EXPORTER_OTLP_ENDPOINT !== undefined && { OTEL_EXPORTER_OTLP_ENDPOINT }),
    ...(OTEL_EXPORTER_OTLP_HEADERS !== undefined && { OTEL_EXPORTER_OTLP_HEADERS }),
  };
}
