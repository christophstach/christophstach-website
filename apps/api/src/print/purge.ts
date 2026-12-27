import { Effect } from "effect";
import { publicCacheKey } from "@christophstach/contracts/lib/public-cache";
import { Deployment } from "../deployment.ts";
import { ExternalFetchError } from "../effect/errors.ts";
import { env } from "../env.ts";

// The writing half of the public cache: the site fills and reads it
// (src/server/edge-cache.ts in web), a change here empties it.

interface Purge {
  /** Any address of the site; its origin is part of the keys. */
  readonly base: string;
  readonly paths: readonly string[];
  readonly webBuild: string;
  readonly zone: string;
  readonly token: string;
  readonly signal: AbortSignal;
}

export async function purgePublicCache({
  base,
  paths,
  webBuild,
  zone,
  token,
  signal,
}: Purge): Promise<void> {
  const files = paths.map((path) => publicCacheKey(path, base, webBuild));
  const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${zone}/purge_cache`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ files }),
    signal,
  });
  const result: unknown = await response.json();
  if (
    !response.ok ||
    result === null ||
    typeof result !== "object" ||
    !("success" in result) ||
    result.success !== true
  ) {
    throw new Error(`Cloudflare cache purge failed (${response.status})`);
  }
}

/** Purge across all PoPs. Cache.delete would evict only in the current data centre. */
export const revalidatePathsEffect = Effect.fn("publicCache.revalidatePaths")(function* (
  request: Request,
  paths: readonly string[],
): Effect.fn.Return<void, ExternalFetchError, Deployment> {
  const { dev, webBuild } = yield* Deployment;

  if (paths.length === 0 || dev) {
    return undefined;
  }

  const { CACHE_PURGE_TOKEN: token, CLOUDFLARE_ZONE_ID: zone } = env;

  if (zone === undefined || zone === "" || token === undefined || token === "") {
    return yield* new ExternalFetchError({ message: "Missing cache purge configuration." });
  }

  return yield* Effect.tryPromise({
    try: (signal) => purgePublicCache({ base: request.url, paths, webBuild, zone, token, signal }),
    catch: (cause) => new ExternalFetchError({ message: "Could not purge public cache.", cause }),
  }).pipe(
    Effect.timeoutOrElse({
      duration: "10 seconds",
      orElse: () => Effect.fail(new ExternalFetchError({ message: "Cache purge timed out." })),
    }),
  );
});
