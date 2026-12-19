import handler from "virtual:solid-ssr-handler";
import { runScheduledPageChecks } from "./server/scheduled-page-checks";

export default {
  fetch(request: Request): Promise<Response> {
    return handler.fetch(request);
  },
  scheduled(_controller: ScheduledController, env: unknown, ctx: ExecutionContext): void {
    ctx.waitUntil(runScheduledPageChecks((request) => handler.fetch(request), env));
  },
};
