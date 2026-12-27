import handler from "virtual:solid-ssr-handler";
import { observeSite, reportSiteErrors } from "./server/telemetry";

// The local dev server keeps Solid's own words in the terminal.
if (!import.meta.env.DEV) {
  reportSiteErrors();
}

export default {
  fetch(request: Request, bindings: unknown, ctx: ExecutionContext): Promise<Response> {
    return observeSite(request, bindings, ctx, async () => handler.fetch(request));
  },
};
