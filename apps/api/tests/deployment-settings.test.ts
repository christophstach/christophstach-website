import { ConfigProvider, Effect, Redacted } from "effect";
import { expect, it } from "vitest";
import { exportSettings, readSettings } from "../../../infra/src/settings.ts";

const SETTINGS = {
  SESSION_SECRET: "0123456789abcdef0123456789abcdef0123456789abcdef",
  GOOGLE_CLIENT_SECRET: "private-google",
  CRON_SECRET: "private-cron-secret-0123456789",
  CACHE_PURGE_TOKEN: "private-purge",
  GOOGLE_CLIENT_ID: "client",
  ADMIN_GOOGLE_EMAIL: "private-owner@example.com",
  CLOUDFLARE_ZONE_ID: "0123456789abcdef0123456789abcdef",
};

function read(environment: Record<string, string>, dev = false) {
  return Effect.runPromise(
    readSettings({ dev }).pipe(
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(environment))),
    ),
  );
}

it("gives the API every setting, secrets hidden", async () => {
  const settings = await read(SETTINGS);

  expect(Object.keys(settings).toSorted()).toEqual(Object.keys(SETTINGS).toSorted());
  expect(Redacted.isRedacted(settings.CRON_SECRET)).toBe(true);
  expect(JSON.stringify(settings)).not.toContain("private-");
  expect(settings.GOOGLE_CLIENT_ID).toBe("client");
});

it.each(Object.keys(SETTINGS))("deploys nothing without %s", async (name) => {
  await expect(read({ ...SETTINGS, [name]: "" })).rejects.toThrow(
    `Missing deployment settings: ${name}.`,
  );
});

it("names each setting the API would refuse, never its value", async () => {
  const error = await read({
    ...SETTINGS,
    SESSION_SECRET: "private-short",
    ADMIN_GOOGLE_EMAIL: "private-name",
  }).catch((failure: unknown) => failure);

  expect(error).toMatchObject({
    message: "Invalid deployment settings: SESSION_SECRET, ADMIN_GOOGLE_EMAIL.",
  });
  expect(String(error)).not.toContain("private-");
});

it("runs locally without any", async () => {
  await expect(read({}, true)).resolves.toHaveProperty("SESSION_SECRET");
});

it("exports traces only where a destination is set, and hides its headers", async () => {
  const none = await read({ ...SETTINGS, OTEL_EXPORTER_OTLP_ENDPOINT: "" });
  const set = await read({
    ...SETTINGS,
    OTEL_EXPORTER_OTLP_ENDPOINT: "https://telemetry.example",
    OTEL_EXPORTER_OTLP_HEADERS: "authorization=private-token",
  });

  expect(exportSettings(none)).toEqual({});
  // All of it that the site gets: none of the API's secrets.
  expect(Object.keys(exportSettings(set))).toEqual([
    "OTEL_EXPORTER_OTLP_ENDPOINT",
    "OTEL_EXPORTER_OTLP_HEADERS",
  ]);
  expect(JSON.stringify(set)).not.toContain("private-");
  await expect(
    read({ ...SETTINGS, OTEL_EXPORTER_OTLP_ENDPOINT: "http://private-host.example" }),
  ).rejects.toThrow("Invalid deployment settings: OTEL_EXPORTER_OTLP_ENDPOINT.");
});
