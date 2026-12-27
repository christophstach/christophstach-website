import { Context } from "effect";

/** What a service may know of the deployment it runs in. It never asks which Worker. */
interface DeploymentInfo {
  /** The local dev server: its own Chrome, no edge cache, a sign-in without Google. */
  readonly dev: boolean;
  /** The site's build, not the API's: page checks and public cache keys name it. */
  readonly webBuild: string;
}

/** The Worker provides it from its own bindings (deployment-live.ts), a test as it likes. */
class Deployment extends Context.Service<Deployment, DeploymentInfo>()("app/Deployment") {}

/**
 * Keeps work running after the answer is sent, where the request allows it
 * (`ctx.waitUntil`). Without it the caller waits for the work.
 */
const AfterResponse = Context.Reference<((work: Promise<unknown>) => void) | undefined>(
  "app/AfterResponse",
  { defaultValue: () => undefined },
);

export { AfterResponse, Deployment };
export type { DeploymentInfo };
