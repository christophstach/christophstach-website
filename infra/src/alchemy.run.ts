import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

const name = "christophstach-website";
const apex = "christophstach.dev";

export default Alchemy.Stack(
  name,
  { providers: Cloudflare.providers(), state: Cloudflare.state() },
  Effect.gen(function* () {
    const stage = yield* Alchemy.Stage;
    if (stage !== "production" && stage !== "staging") {
      return yield* Effect.die(new Error("Pass --stage production or --stage staging"));
    }
    const production = stage === "production";
    const suffix = production ? "" : "-staging";
    const legacy =
      production &&
      (yield* Config.Boolean("ENABLE_LEGACY_REDIRECTS").pipe(Config.withDefault(false)));
    const database = yield* Cloudflare.D1.Database("Database", {
      name: name + "-db" + suffix,
      migrations: "../server/db/migrations",
    });
    const key = Option.getOrUndefined(
      yield* Config.Redacted("OPENROUTER_API_KEY").pipe(Config.option),
    );
    const model = Option.getOrUndefined(
      yield* Config.NonEmptyString("JOB_SCORE_MODEL").pipe(Config.option),
    );
    const web = yield* Cloudflare.Worker("Web", {
      name: name + suffix,
      main: "../.output/server/index.mjs",
      assets: {
        directory: "../.output/public",
        runWorkerFirst: [
          "/api/*",
          "/desk",
          "/desk/*",
          "/auth/*",
          "/robots.txt",
          "/sitemap.xml",
          "/christoph-stach-cv.pdf",
        ],
      },
      compatibility: { date: "2026-12-01", flags: ["nodejs_compat"] },
      workersDev: false,
      domain: production
        ? {
            name: apex,
            redirects: [
              "www." + apex,
              ...(legacy ? ["christophstach.de", "www.christophstach.de"] : []),
            ],
          }
        : "staging." + apex,
      env: {
        DB: database,
        BROWSER: Cloudflare.Browser(),
        SESSION_SECRET: yield* Config.Redacted("SESSION_SECRET"),
        GITHUB_CLIENT_ID: yield* Config.NonEmptyString("GITHUB_CLIENT_ID"),
        GITHUB_CLIENT_SECRET: yield* Config.Redacted("GITHUB_CLIENT_SECRET"),
        DESK_GITHUB_USER_ID: yield* Config.NonEmptyString("DESK_GITHUB_USER_ID"),
        CRON_SECRET: yield* Config.Redacted("CRON_SECRET"),
        CLOUDFLARE_ZONE_ID: yield* Config.NonEmptyString("CLOUDFLARE_ZONE_ID"),
        CACHE_PURGE_TOKEN: yield* Config.Redacted("CACHE_PURGE_TOKEN"),
        ...(key ? { OPENROUTER_API_KEY: key } : {}),
        ...(model ? { JOB_SCORE_MODEL: model } : {}),
      },
    });
    return { url: web.url, databaseId: database.databaseId };
  }),
);
