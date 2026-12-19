import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";

const name = "christophstach-website";
const apex = "christophstach.dev";

const stateLayer = Layer.unwrap(
  Alchemy.ALCHEMY_DEV.pipe(
    Effect.orDie,
    Effect.map((isDev) => (isDev ? Alchemy.localState() : Cloudflare.state())),
  ),
);

function optionalString(key: string) {
  return Config.NonEmptyString(key).pipe(Config.option, Effect.map(Option.getOrUndefined));
}

function optionalRedacted(key: string) {
  return Config.Redacted(key).pipe(Config.option, Effect.map(Option.getOrUndefined));
}

export default Alchemy.Stack(
  name,
  {
    providers: Cloudflare.providers(),
    state: stateLayer,
  },
  Effect.gen(function* () {
    const isDev = yield* Alchemy.ALCHEMY_DEV;
    const stage = yield* Alchemy.Stage;

    if (!isDev && stage !== "production" && stage !== "staging") {
      return yield* Effect.die(new Error("Pass --stage production or --stage staging"));
    }

    const production = !isDev && stage === "production";
    const suffix = production ? "" : isDev ? "-dev" : "-staging";

    const database = yield* Cloudflare.D1.Database("Database", {
      name: `${name}-db${suffix}`,
      migrations: "../apps/web/server/db/migrations",
    });

    const model = yield* optionalString("JOB_SCORE_MODEL");

    const sessionSecret = isDev
      ? ((yield* optionalRedacted("SESSION_SECRET")) ??
        Redacted.make("dev-only-session-secret-change-before-deploying-32chars"))
      : yield* Config.Redacted("SESSION_SECRET");

    const githubClientId = isDev
      ? ((yield* optionalString("GITHUB_CLIENT_ID")) ?? "dev-github-client-id")
      : yield* Config.NonEmptyString("GITHUB_CLIENT_ID");

    const githubClientSecret = isDev
      ? ((yield* optionalRedacted("GITHUB_CLIENT_SECRET")) ??
        Redacted.make("dev-github-client-secret"))
      : yield* Config.Redacted("GITHUB_CLIENT_SECRET");

    const adminGithubUserId = isDev
      ? ((yield* optionalString("ADMIN_GITHUB_USER_ID")) ?? "1")
      : yield* Config.NonEmptyString("ADMIN_GITHUB_USER_ID");

    const cronSecret = isDev
      ? yield* optionalRedacted("CRON_SECRET")
      : yield* Config.Redacted("CRON_SECRET");

    const cloudflareZoneId = isDev
      ? yield* optionalString("CLOUDFLARE_ZONE_ID")
      : yield* Config.NonEmptyString("CLOUDFLARE_ZONE_ID");

    const cachePurgeToken = isDev
      ? yield* optionalRedacted("CACHE_PURGE_TOKEN")
      : yield* Config.Redacted("CACHE_PURGE_TOKEN");

    const web = yield* Cloudflare.Website.Vite("Web", {
      name: `${name}${suffix}`,
      rootDir: "../apps/web",
      main: "src/worker.ts",
      memo: {
        include: ["**/*", "../../packages/ui/src/**"],
        lockfile: true,
      },
      assets: {
        runWorkerFirst: [
          "/api/*",
          "/admin",
          "/admin/*",
          "/auth/*",
          "/robots.txt",
          "/sitemap.xml",
          "/christoph-stach-cv.pdf",
        ],
      },
      compatibility: { date: "2026-11-24", flags: ["nodejs_compat"] },
      ...(isDev ? {} : { workersDev: false }),
      crons: production ? ["*/15 * * * *"] : [],
      ...(isDev
        ? {}
        : {
            domain: production
              ? {
                  name: apex,
                  redirects: [`www.${apex}`, "christophstach.de", "www.christophstach.de"],
                }
              : `staging.${apex}`,
          }),
      env: {
        APP_STAGE: isDev ? "dev" : stage,
        DB: database,
        AI: Cloudflare.Workers.AI(),
        BROWSER: Cloudflare.Browser(),
        SESSION_SECRET: sessionSecret,
        GITHUB_CLIENT_ID: githubClientId,
        GITHUB_CLIENT_SECRET: githubClientSecret,
        ADMIN_GITHUB_USER_ID: adminGithubUserId,
        ...(cronSecret === undefined ? {} : { CRON_SECRET: cronSecret }),
        ...(cloudflareZoneId === undefined ? {} : { CLOUDFLARE_ZONE_ID: cloudflareZoneId }),
        ...(cachePurgeToken === undefined ? {} : { CACHE_PURGE_TOKEN: cachePurgeToken }),
        ...(model === undefined ? {} : { JOB_SCORE_MODEL: model }),
      },
    });

    return { url: web.url, databaseId: database.databaseId };
  }),
);
