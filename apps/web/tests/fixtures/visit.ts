import type { StartMiddleware } from "@solidjs/vite-plugin";
import { createRequestEvent } from "@solidjs/web";
import { provideRequestEvent } from "@solidjs/web/storage";
import middleware from "../../src/middleware.ts";

export type Render = (nonce: string) => Response | Promise<Response>;

/** One request through the site's middleware, as the Worker runs it, with `render` in place of the page. */
export function visit(request: Request, render: Render): Promise<Response> {
  const event: Parameters<StartMiddleware>[0] = createRequestEvent(request);
  const dispatch = async (index: number): Promise<Response> => {
    const step = middleware[index];
    if (step !== undefined) {
      return step(event, () => dispatch(index + 1));
    }
    const { nonce } = event;
    if (typeof nonce !== "object" || nonce === null || typeof nonce.script !== "string") {
      throw new TypeError("The page renders without a script nonce.");
    }
    return render(nonce.script);
  };
  return provideRequestEvent(event, () => dispatch(0));
}
