import { ADMISSION } from "@christophstach/contracts/data/admission";

/** What the site answers a request it doesn't let through (server/request-admission.ts). */
async function readRefusal(response: Response): Promise<{ message: string } | undefined> {
  if (response.headers.get("content-type")?.startsWith("application/json") !== true) {
    return undefined;
  }

  const answer: unknown = await response
    .clone()
    .json()
    .catch(() => undefined);

  return typeof answer === "object" && answer !== null && "code" in answer
    ? Object.entries(ADMISSION).find(([code]) => code === answer.code)?.[1]
    : undefined;
}

/**
 * Sends a server function's request. One the site refuses before it runs says nothing
 * about the session, so its error carries no status: the query layer ends the session on
 * a 401 or 403 (lib/query.ts).
 */
export async function sendServerFunction(address: string, init: RequestInit): Promise<Response> {
  // Sent before anything is awaited: hydration adopts only reads asked in the same tick.
  const response = await fetch(address, init);
  const refusal = response.ok ? undefined : await readRefusal(response);

  if (refusal !== undefined) {
    throw new Error(refusal.message);
  }

  return response;
}
