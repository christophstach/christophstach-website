import { Layer } from "effect";
import { Deployment } from "./deployment.ts";
import { env } from "./env.ts";

/** From the API's bindings. Never from a request, which a browser could set. */
export const DeploymentLive: Layer.Layer<Deployment> = Layer.sync(Deployment, () => {
  const { APP_STAGE: stage, WEB_BUILD_ID: webBuild } = env;

  if (webBuild === undefined) {
    throw new Error("Missing WEB_BUILD_ID: the site's build is unknown.");
  }

  return { dev: stage === "dev", webBuild };
});
