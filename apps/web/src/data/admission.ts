// Shared by the Worker dispatcher and the Alchemy bindings. Each operation has
// its own namespace, even where today's budgets happen to match.
export const RATE_PERIOD = 60;
export const REQUEST_BUDGETS = {
  OAUTH_START: { namespace: 1, limit: 10, bytes: 64 * 1024 },
  AUTH: { namespace: 2, limit: 60, bytes: 64 * 1024 },
  COLLECTOR: { namespace: 3, limit: 60, bytes: 8 * 1024 * 1024 },
  BROWSER_WRITE: { namespace: 4, limit: 120, bytes: 2 * 1024 * 1024 },
  CRON: { namespace: 5, limit: 5, bytes: 0 },
} as const;

export type RequestOperation = keyof typeof REQUEST_BUDGETS;
