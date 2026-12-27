import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import {
  RATE_PERIOD,
  REQUEST_BUDGETS,
  type RequestOperation,
} from "../../apps/web/src/data/admission.ts";
import { exportSettings, readSettings } from "./settings.ts";
import { COMPATIBILITY as compatibility, SITE_MAIN, SITE_ROOT } from "./site.ts";

const name = "christophstach-website";
const apex = "christophstach.dev";

const stateLayer = Layer.unwrap(
  Alchemy.ALCHEMY_DEV.pipe(
    Effect.orDie,
    Effect.map((isDev) => (isDev ? Alchemy.localState() : Cloudflare.state())),
  ),
);

/**
 * One id per deployment, given to both Workers: the site keys its cache by it, and the
 * API purges those keys and marks page checks with it. Never built into either.
 */
const readBuildId = Config.NonEmptyString("GITHUB_SHA").pipe(
  Config.option,
  Effect.map(Option.getOrElse(() => Date.now().toString(36))),
);

/**
 * Our own events, one line of JSON each (docs/observability.md). Cloudflare's line per
 * invocation and its automatic traces stay off: both hold the request's address, where a
 * sign-in has its code, and the traces the SQL as well.
 */
const observability = {
  enabled: true,
  headSamplingRate: 1,
  logs: { enabled: true, invocationLogs: false, headSamplingRate: 1, persist: true },
  traces: { enabled: false },
};

/**
 * The browser journey's (apps/web/tools/journey.ts): the site build-site.ts wrote to this
 * directory instead of Vite's dev server, on this port. Read in local development only.
 */
const readJourney = Config.all({
  site: Config.NonEmptyString("JOURNEY_SITE"),
  port: Config.Port("JOURNEY_PORT"),
}).pipe(Config.option, Effect.map(Option.getOrUndefined), Effect.orDie);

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

    // Before any resource, so nothing is deployed with a setting missing.
    const settings = yield* readSettings({ dev: isDev }).pipe(Effect.orDie);
    const buildId = yield* readBuildId;
    const journey = isDev ? yield* readJourney : undefined;

    const production = !isDev && stage === "production";
    const suffix = production ? "" : isDev ? "-dev" : "-staging";

    function rateLimit(operation: RequestOperation) {
      const { namespace, limit } = REQUEST_BUDGETS[operation];
      return Cloudflare.Workers.RateLimit(`LIMIT_${operation}`, {
        namespaceId: (production ? 34000 : isDev ? 34020 : 34010) + namespace,
        simple: { limit, period: RATE_PERIOD },
      });
    }

    const database = yield* Cloudflare.D1.Database("Database", {
      name: `${name}-db${suffix}`,
      migrations: "../apps/api/server/db/migrations",
    });

    // No domain, no route and no workers.dev address: only the site's binding reaches it.
    const api = yield* Cloudflare.Workers.Worker("Api", {
      name: `${name}-api${suffix}`,
      main: "../apps/api/src/worker.ts",
      compatibility,
      observability,
      workersDev: false,
      crons: production ? ["*/15 * * * *"] : [],
      env: {
        APP_STAGE: isDev ? "dev" : stage,
        WEB_BUILD_ID: buildId,
        DB: database,
        AI: Cloudflare.Workers.AI(),
        // The journey prints nothing, and this one would download a Chrome of its own.
        ...(journey === undefined && { BROWSER: Cloudflare.Browser() }),
        ...settings,
      },
    });

    const assets = {
      runWorkerFirst: [
        "/api/*",
        "/admin",
        "/admin/*",
        "/auth/*",
        "/robots.txt",
        "/sitemap.xml",
        "/christoph-stach-cv.pdf",
      ],
    };
    const site = {
      name: `${name}${suffix}`,
      compatibility,
      observability,
      ...(isDev ? {} : { workersDev: false }),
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
        LIMIT_OAUTH_START: rateLimit("OAUTH_START"),
        LIMIT_AUTH: rateLimit("AUTH"),
        LIMIT_CRON: rateLimit("CRON"),
        LIMIT_COLLECTOR: rateLimit("COLLECTOR"),
        LIMIT_BROWSER_WRITE: rateLimit("BROWSER_WRITE"),
        WEB_BUILD_ID: buildId,
        API: api,
        ...exportSettings(settings),
      },
    };

    const web =
      journey === undefined
        ? yield* Cloudflare.Website.Vite("Web", {
            ...site,
            rootDir: SITE_ROOT,
            main: SITE_MAIN,
            memo: {
              include: ["**/*", "../../packages/ui/src/**", "../../packages/contracts/src/**"],
              lockfile: true,
            },
            assets,
          })
        : yield* Cloudflare.Workers.Worker("Web", {
            ...site,
            main: `${journey.site}/worker/index.js`,
            bundle: false,
            assets: { ...assets, directory: `${journey.site}/client` },
            dev: { port: journey.port, strictPort: true },
          });

    return { url: web.url, databaseId: database.databaseId };
  }),
);
