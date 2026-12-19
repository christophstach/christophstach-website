import { isServer } from "@solidjs/web";
import { createSignal } from "solid-js";

interface QueryBucket {
  version: () => number;
  bump: () => void;
}

const buckets = new Map<string, QueryBucket>();

function getBucket(key: string): QueryBucket {
  const existing = buckets.get(key);
  if (existing !== undefined) {
    return existing;
  }

  const [version, setVersion] = createSignal(0);
  const bucket: QueryBucket = {
    version,
    bump: () => {
      setVersion((current) => current + 1);
    },
  };

  buckets.set(key, bucket);
  return bucket;
}

function serializeArgs(args: readonly unknown[]): string {
  if (args.length === 0) {
    return "";
  }

  return JSON.stringify(args);
}

/**
 * Wraps an async read (typically a `"use server"` function) with a reactive
 * revision key so Solid 2 `createMemo` readers automatically refresh when
 * `revalidate(key)` or `revalidateAll()` is called.
 */
export function query<Args extends unknown[], Result>(
  fn: (...args: Args) => Promise<Result>,
  key: string,
): (...args: Args) => Promise<Result> {
  const cache = new Map<string, { version: number; value: Result }>();

  return (...args: Args): Promise<Result> => {
    if (isServer) {
      return fn(...args);
    }

    const bucket = getBucket(key);
    const rev = bucket.version();
    const argsKey = serializeArgs(args);
    const cached = cache.get(argsKey);

    if (cached !== undefined && cached.version === rev) {
      return Promise.resolve(cached.value);
    }

    return fn(...args).then((value) => {
      if (bucket.version() === rev) {
        cache.set(argsKey, { version: rev, value });
      }
      return value;
    });
  };
}

/** Marks one or more query keys stale so active Solid memos refetch them. */
export function revalidate(keys?: string | readonly string[]): void {
  if (isServer) {
    return;
  }

  if (keys === undefined) {
    revalidateAll();
    return;
  }

  const list = typeof keys === "string" ? [keys] : keys;
  for (const key of list) {
    buckets.get(key)?.bump();
  }
}

/** Invalidates every active query key (called after admin write mutations). */
export function revalidateAll(): void {
  if (isServer) {
    return;
  }

  for (const bucket of buckets.values()) {
    bucket.bump();
  }
}
