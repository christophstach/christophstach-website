import { getRequestEvent, isServer } from "@solidjs/web";
import {
  type InvalidateQueryFilters,
  QueryCache,
  QueryClient,
  type QueryKey,
  QueryObserver,
  hashKey,
  notifyManager,
} from "@tanstack/query-core";
import { createMemo, createSignal, from } from "solid-js";

// The app's reads on TanStack Query Core, which has no Solid 2 adapter: `createQuery` is it.
// A read is defined once with `defineQuery`; its route preloads it with `preloadQuery`, the
// page reads it with `createQuery`, and both share one request through the same key. How a
// read travels is only in the function given to `defineQuery`.

/** Every kind of read. A write names the ones it changes (`src/lib/admin/mutation.ts`). */
type QueryName =
  | "admin-applications"
  | "admin-collectors"
  | "admin-companies"
  | "admin-cover-letter-print"
  | "admin-cover-letters"
  | "admin-cv-content"
  | "admin-cv-print"
  | "admin-cvs"
  | "admin-job-search"
  | "admin-postings"
  | "admin-profile"
  | "admin-projects"
  | "admin-sent-cv"
  | "admin-sent-letter"
  | "admin-user"
  | "cv-print";

/** One read with its arguments: what to ask, and the key its answer is shared under. */
interface QueryRead<Result> {
  queryKey: QueryKey;
  queryFn: () => Promise<Result>;
}

// Refetches answer when the network does; a timer in between would leave a gap in which a
// finished write still shows the old list.
notifyManager.setScheduler(queueMicrotask);

function createClient(cache?: QueryCache): QueryClient {
  return new QueryClient({
    ...(cache === undefined ? {} : { queryCache: cache }),
    defaultOptions: {
      queries: {
        // Only writes make a read stale. Nothing refetches or retries on its own.
        staleTime: Infinity,
        retry: false,
        refetchOnReconnect: false,
        refetchOnWindowFocus: false,
        // Offline, a read fails at once instead of waiting for a connection.
        networkMode: "always",
      },
    },
  });
}

// ── Session ──────────────────────────────────────────────────────────────────
// The browser's answers live in memory, for one session. None may outlive it.

/** Bumped when a new session takes over, so what is on screen asks again. */
const [generation, setGeneration] = createSignal(0);
let ended = false;
let identity: string | undefined;

/** Whether an error says that nobody (or somebody else) is signed in. */
function isSessionError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error.status === 401 || error.status === 403)
  );
}

/** Whoever is signed in was just let through: a session is there (again). */
function noteSession(): void {
  if (ended) {
    ended = false;
    setGeneration((current) => current + 1);
  }
}

const browserClient = createClient(
  new QueryCache({
    onSuccess: noteSession,
    onError: (error) => {
      noteFailure(error);
    },
  }),
);

/**
 * Forgets every answer and drops the requests still running, whose late answers go nowhere.
 * Views keep what they show, so an editor keeps its draft, and ask again once a request
 * succeeds in a new session.
 */
function endSession(): void {
  ended = true;
  identity = undefined;
  browserClient.clear();
}

/** Ends the session when a failed read or write says it's over. */
function noteFailure(error: unknown): void {
  if (isSessionError(error)) {
    endSession();
  }
}

/** Another account answers now: everything read for the one before goes. */
function noteIdentity(name: QueryName, current: string): void {
  const changed = identity !== undefined && identity !== current;
  identity = current;

  if (changed) {
    browserClient.removeQueries({ predicate: (query) => query.queryKey[0] !== name });
    setGeneration((value) => value + 1);
  }
}

// ── Reads ────────────────────────────────────────────────────────────────────

/** One client per rendered request, so two visitors' renders never share an answer. */
const requestClients = new WeakMap<object, QueryClient>();

function currentClient(): QueryClient {
  if (!isServer) {
    return browserClient;
  }

  const event = getRequestEvent();

  if (event === undefined) {
    return createClient();
  }

  const client = requestClients.get(event) ?? createClient();
  requestClients.set(event, client);
  return client;
}

/**
 * Defines a read, typically a `"use server"` function. `identify` names the account an
 * answer belongs to, for the read that tells who is signed in.
 */
function defineQuery<Args extends unknown[], Result>(
  name: QueryName,
  fn: (...args: Args) => Promise<Result>,
  identify?: (result: Result) => string,
): (...args: Args) => QueryRead<Result> {
  return (...args) => ({
    queryKey: [name, ...args],
    queryFn: async () => {
      const result = await fn(...args);

      if (!isServer && identify !== undefined) {
        noteIdentity(name, identify(result));
      }

      return result;
    },
  });
}

/** Starts a read before the page that shows it renders, for route loaders. */
function preloadQuery<Result>(read: QueryRead<Result>): void {
  currentClient()
    .query(read)
    .catch(() => {
      // The page's own read reports the failure.
    });
}

/** The answer itself, for a route loader that waits for it. */
function fetchQuery<Result>(read: QueryRead<Result>): Promise<Result> {
  return currentClient().query(read);
}

/** Follows a read in the browser's client; `seed` is its answer from the server's render. */
function observe<Result>(
  read: QueryRead<Result>,
  seed: Result | undefined,
  next: (value: Result) => void,
  fail: (error: unknown) => void,
): () => void {
  if (seed !== undefined && browserClient.getQueryData(read.queryKey) === undefined) {
    browserClient.setQueryData(read.queryKey, seed);
  }

  const observer = new QueryObserver<Result>(browserClient, {
    ...read,
    notifyOnChangeProps: ["data", "error"],
  });
  let answered = false;

  // A failed refetch keeps the last answer: it must not take an editor's draft away.
  function emit() {
    const { data, error } = observer.getCurrentResult();

    if (data !== undefined) {
      answered = true;
      next(data);
    } else if (error !== null) {
      fail(error);
    }
  }

  const unsubscribe = observer.subscribe(emit);
  const query = observer.getCurrentQuery();
  const unwatch = browserClient.getQueryCache().subscribe((event) => {
    if (event.type === "removed" && event.query === query && !answered) {
      fail(Object.assign(new Error("Sign in to use the admin."), { status: 401 }));
    }
  });

  emit();

  return () => {
    unwatch();
    unsubscribe();
  };
}

/**
 * A read as an accessor: pending until its first answer, then following every refetch until
 * its owner is disposed. Pass a definition (`createQuery(adminCvsQuery)`), or a function when
 * it takes arguments (`createQuery(() => adminCvPrintQuery({ id: params().id }))`).
 */
function createQuery<Result>(read: () => QueryRead<Result>): () => Result {
  if (isServer) {
    return createMemo(() => currentClient().query(read()));
  }

  // While hydrating, Solid runs the compute once without opening its source, shows the
  // server's answer, and runs it again afterwards with that answer as `previous`. It seeds
  // the cache then, unless the arguments changed meanwhile.
  let opened = false;
  let hydrated: string | undefined;

  return createMemo<Result>((previous) => {
    generation();

    const current = read();
    const hash = hashKey(current.queryKey);
    const seed = !opened && hydrated === hash ? previous : undefined;
    hydrated = hash;

    return from<Result>((next, fail) => {
      opened = true;
      return observe(current, seed, next, fail);
    });
  });
}

// ── Writes ───────────────────────────────────────────────────────────────────

/**
 * Refreshes these reads after a write: the ones on screen are asked again, and the others are
 * forgotten, so a page opened next never starts from what was there before. Resolves once the
 * screen is up to date, also if a refetch failed.
 */
async function refreshQueries(names: readonly QueryName[]): Promise<void> {
  const affected = new Set<unknown>(names);
  const filters: InvalidateQueryFilters = {
    predicate: (query) => affected.has(query.queryKey[0]),
  };

  browserClient.removeQueries({ ...filters, type: "inactive" });

  // Query Core lets a first request finish instead of asking again, yet it may have read the
  // state before the write.
  const first = browserClient
    .getQueryCache()
    .findAll({ ...filters, fetchStatus: "fetching" })
    .some((query) => query.state.data === undefined);

  await browserClient.invalidateQueries(filters);

  if (first) {
    await browserClient.refetchQueries({ ...filters, type: "active" });
  }
}

export {
  createQuery,
  defineQuery,
  endSession,
  fetchQuery,
  noteFailure,
  noteSession,
  preloadQuery,
  refreshQueries,
};
export type { QueryName, QueryRead };
