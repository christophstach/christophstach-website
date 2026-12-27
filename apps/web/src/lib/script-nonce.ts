import { getRequestEvent, isServer } from "@solidjs/web";

/** The nonce this request's inline scripts render with; undefined in the browser. */
export function resolveScriptNonce(): string | undefined {
  if (!isServer) {
    return undefined;
  }

  const event = getRequestEvent();
  if (event === undefined) {
    return undefined;
  }

  const raw: unknown = Reflect.get(event, "nonce");
  if (typeof raw === "string" && raw.length > 0) {
    return raw;
  }

  if (typeof raw === "object" && raw !== null) {
    const script: unknown = Reflect.get(raw, "script");
    if (typeof script === "string" && script.length > 0) {
      return script;
    }
  }

  return undefined;
}
