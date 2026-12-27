import { NotFoundError } from "@christophstach/contracts";
import { Layer } from "effect";
import { HttpRouter, HttpServer, HttpServerResponse } from "effect/http";
import { ApplicationsApi, ApplicationsRoutes } from "./applications/routes.ts";
import { SessionsLive } from "./auth/guard.ts";
import { AuthApi, AuthRoutes } from "./auth/routes.ts";
import { CollectorsApi, CollectorsRoutes } from "./collectors/routes.ts";
import { CvApi, CvRoutes } from "./cv/routes.ts";
import type { AppServices } from "./effect/services.ts";
import { ProfileApi, ProfileRoutes } from "./profile/routes.ts";
import { SchemaFailuresLive } from "./schema-failures.ts";
import { ObservedLive } from "./telemetry.ts";

// Puts the areas together. Each one takes its endpoints from the contract's
// groups into an `HttpApi` of its own and answers them in its own folder, so an
// area grows without a change here.

/** Which operations are answered here, by area. */
export const AREAS = {
  auth: AuthApi,
  profile: ProfileApi,
  cv: CvApi,
  applications: ApplicationsApi,
  collectors: CollectorsApi,
};

const { _tag, message, status } = new NotFoundError({ message: "Not found." });

/** The answer to every address nothing here serves. */
const NotFound = HttpRouter.add(
  "*",
  "/*",
  HttpServerResponse.jsonUnsafe(
    { _tag, message },
    { status, headers: { "cache-control": "private, no-store" } },
  ),
);

const Routes = Layer.mergeAll(
  AuthRoutes,
  ProfileRoutes,
  CvRoutes,
  ApplicationsRoutes,
  CollectorsRoutes,
  NotFound,
).pipe(Layer.provide([SessionsLive, SchemaFailuresLive, ObservedLive, HttpServer.layerServices]));

/** The API as a function of a request, over the services it is given. */
export function makeApi(services: Layer.Layer<AppServices>) {
  return HttpRouter.toWebHandler(Routes.pipe(HttpRouter.provideRequest(services)), {
    disableLogger: true,
  });
}
