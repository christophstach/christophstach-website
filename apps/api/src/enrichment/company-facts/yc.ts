import { Cache, Duration, Effect, Exit, Option, Schema } from "effect";
import type { CompanyField, CompanyFunding } from "@christophstach/contracts/data/companies";
import { companyKey } from "@christophstach/contracts/lib/posting";
import { countryCode } from "@christophstach/contracts/lib/company";
import { ExternalFetchError } from "../../effect/errors.ts";
import { refusalEffect } from "../../retry.ts";

// Y Combinator's companies, from the unofficial yc-oss list: static JSON on
// GitHub Pages, rebuilt daily from YC's own directory. Free, no key. A company
// in it raised venture capital: YC itself invests.

const YC_LIST_URL = "https://yc-oss.github.io/api/companies/all.json";
const YC_FETCH_TIMEOUT = "15 seconds" as const;
const YC_CACHE_TTL = "6 hours" as const;
const YC_CACHE_KEY = "yc-companies" as const;

/** What the admin reads of a company in the list; other fields are ignored. */
const ycCompanySchema = Schema.Struct({
  name: Schema.String,
  former_names: Schema.optional(Schema.Array(Schema.String)),
  website: Schema.optional(Schema.String),
  batch: Schema.optional(Schema.String),
  regions: Schema.optional(Schema.Array(Schema.String)),
  industry: Schema.optional(Schema.String),
  subindustry: Schema.optional(Schema.String),
  tags: Schema.optional(Schema.Array(Schema.String)),
  url: Schema.optional(Schema.String),
  status: Schema.optional(Schema.String),
});

const ycListSchema = Schema.Array(Schema.Unknown);

const decodeYcList = Schema.decodeUnknownEffect(ycListSchema);
const decodeYcCompany = Schema.decodeUnknownOption(ycCompanySchema);

/** The facts a YC company gives. */
interface YcFacts {
  field: CompanyField | "";
  headquarters: string;
  /** Venture-backed, unless it went public or was bought. */
  funding: CompanyFunding;
  website: string;
  /** e.g. "W25". */
  batch: string;
  /** Its page on ycombinator.com. */
  url: string;
}

/** YC's status, as funding; any other (Active, Inactive) means venture-backed. */
const YC_FUNDING: Record<string, CompanyFunding> = { Public: "public", Acquired: "subsidiary" };

const SEASONS: Record<string, string> = { Winter: "W", Spring: "X", Summer: "S", Fall: "F" };

/** "Winter 2025" → "W25"; empty for "Unspecified" and anything else. */
function shortBatch(batch: string): string {
  const match = /^(Winter|Spring|Summer|Fall) \d{2}(\d{2})$/u.exec(batch);

  return match?.[1] === undefined || match[2] === undefined
    ? ""
    : `${SEASONS[match[1]] ?? ""}${match[2]}`;
}

/** Tags that make a company an AI company, whatever its industry. */
const AI_TAGS = new Set([
  "AI",
  "Artificial Intelligence",
  "Generative AI",
  "Machine Learning",
  "Deep Learning",
  "AI Assistant",
  "Conversational AI",
  "AIOps",
  "Reinforcement Learning",
]);

/** YC's industry and subindustry, as the admin's field. */
function ycField(industry: string, subindustry: string, tags: readonly string[]): CompanyField {
  if (tags.some((tag) => AI_TAGS.has(tag))) {
    return "ai";
  }

  const sub = subindustry.split(" -> ")[1] ?? "";

  switch (industry) {
    case "Fintech": {
      return "fintech";
    }
    case "Healthcare": {
      return "health";
    }
    case "Consumer": {
      return sub === "Transportation Services" ? "mobility" : "consumer";
    }
    case "Industrials": {
      return sub === "Automotive" || sub === "Aviation and Space" ? "mobility" : "other";
    }
    case "B2B": {
      if (sub === "Engineering, Product and Design") {
        return "devtools";
      }

      if (sub === "Infrastructure" || sub === "Analytics") {
        return "data";
      }

      if (sub === "Security") {
        return "security";
      }

      if (sub === "Retail") {
        return "commerce";
      }

      if (sub === "Supply Chain and Logistics") {
        return "mobility";
      }

      return "enterprise";
    }
    default: {
      return "other";
    }
  }
}

/** The first region that is a country, as its code: "United States of America" → "US". */
function ycCountry(regions: readonly string[]): string {
  for (const region of regions) {
    const code = countryCode(region);

    if (code !== "") {
      return code;
    }
  }

  return "";
}

/** A full http(s) address; empty for anything else. */
function webAddress(value: string): string {
  try {
    const url = new URL(value.trim());

    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

const fetchYcJsonEffect = Effect.fn("ycList.fetchYcJson")((): Effect.Effect<
  unknown,
  ExternalFetchError
> => {
  return Effect.gen(function* () {
    const response = yield* Effect.tryPromise({
      try: (signal) =>
        fetch(YC_LIST_URL, {
          headers: { accept: "application/json", "user-agent": "admin-company-facts/1.0" },
          signal,
        }),
      catch: (cause) =>
        new ExternalFetchError({
          message: "The YC list did not answer.",
          url: YC_LIST_URL,
          transient: true,
          cause,
        }),
    });

    if (!response.ok) {
      return yield* new ExternalFetchError({
        message: `The YC list answered ${response.status}.`,
        url: YC_LIST_URL,
        ...(yield* refusalEffect(response)),
      });
    }

    return yield* Effect.tryPromise({
      try: (): Promise<unknown> => response.json(),
      catch: (cause) =>
        new ExternalFetchError({
          message: "The YC list returned invalid JSON.",
          url: YC_LIST_URL,
          cause,
        }),
    });
  }).pipe(
    Effect.timeout(YC_FETCH_TIMEOUT),
    Effect.catchTag(
      "TimeoutError",
      (cause) =>
        new ExternalFetchError({
          message: "The YC list timed out.",
          url: YC_LIST_URL,
          transient: true,
          cause,
        }),
    ),
  );
});

/** Fetches and indexes the YC list by companyKey, current and former names; ambiguous keys are left out. */
const fetchAndIndexYcListEffect = Effect.fn("ycList.fetchAndIndexYcList")(
  function* (): Effect.fn.Return<ReadonlyMap<string, YcFacts>, ExternalFetchError> {
    const json = yield* fetchYcJsonEffect();
    const items = yield* decodeYcList(json).pipe(
      Effect.mapError(
        (cause) =>
          new ExternalFetchError({
            message: "The YC list isn't a list.",
            url: YC_LIST_URL,
            cause,
          }),
      ),
    );

    const byKey = new Map<string, YcFacts>();
    const twice = new Set<string>();

    for (const item of items) {
      const company = decodeYcCompany(item);

      if (Option.isNone(company)) {
        continue;
      }

      const data = company.value;
      const { name, former_names: former = [], tags = [] } = data;
      const facts: YcFacts = {
        field: ycField(data.industry ?? "", data.subindustry ?? "", tags),
        headquarters: ycCountry(data.regions ?? []),
        funding: YC_FUNDING[data.status ?? ""] ?? "vc",
        website: webAddress(data.website ?? ""),
        batch: shortBatch(data.batch ?? ""),
        url: webAddress(data.url ?? ""),
      };

      for (const key of new Set([name, ...former].map(companyKey))) {
        if (key === "") {
          continue;
        }

        if (byKey.has(key)) {
          twice.add(key);
        }

        byKey.set(key, facts);
      }
    }

    // Two YC companies with one name: the admin can't tell which is meant.
    for (const key of twice) {
      byKey.delete(key);
    }

    return byKey;
  },
);

type YcListCache = Cache.Cache<
  typeof YC_CACHE_KEY,
  ReadonlyMap<string, YcFacts>,
  ExternalFetchError
>;

let ycListCache: YcListCache | undefined;

const getYcListCacheEffect = Effect.fn("ycList.getYcListCache")(
  function* (): Effect.fn.Return<YcListCache> {
    if (ycListCache !== undefined) {
      return ycListCache;
    }

    // Cache the parsed YC dataset for 6 hours; failed lookups expire
    // immediately so transient outages aren't sticky.
    const created = yield* Cache.makeWith<
      typeof YC_CACHE_KEY,
      ReadonlyMap<string, YcFacts>,
      ExternalFetchError
    >(() => fetchAndIndexYcListEffect(), {
      capacity: 1,
      timeToLive: (exit) => (Exit.isSuccess(exit) ? YC_CACHE_TTL : Duration.zero),
    });

    ycListCache ??= created;

    return ycListCache;
  },
);

/** The YC list by companyKey, current and former names; companies whose key is taken twice are left out. */
const loadYcListEffect = Effect.fn("ycList.loadYcList")((): Effect.Effect<
  ReadonlyMap<string, YcFacts>,
  ExternalFetchError
> => {
  return Effect.flatMap(getYcListCacheEffect(), (cache) => Cache.get(cache, YC_CACHE_KEY));
});

export { loadYcListEffect, shortBatch, webAddress };
export type { YcFacts };
