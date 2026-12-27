import { AdminReads, AdminWrites, SchemaFailures } from "@christophstach/contracts";
import { Effect, Layer } from "effect";
import { HttpApi, HttpApiBuilder, HttpApiGroup } from "effect/http-api";
import { publicPaths } from "../cv/public-paths.ts";
import { revalidatePathsEffect } from "../print/purge.ts";
import { toContract } from "../contract-errors.ts";
import { currentRequest } from "../request.ts";
import { Observed } from "../telemetry.ts";
import { loadProfileEffect, saveProfileEffect } from "./profile.ts";

/** The header of every CV and letter. */
export const ProfileApi = HttpApi.make("profile")
  .add(HttpApiGroup.make("adminReads").add(AdminReads.endpoints.profile))
  .add(HttpApiGroup.make("adminWrites").add(AdminWrites.endpoints.saveProfile))
  .middleware(SchemaFailures)
  .middleware(Observed);

const Handlers = Layer.mergeAll(
  HttpApiBuilder.group(ProfileApi, "adminReads", (handlers) =>
    handlers.handle("profile", () => loadProfileEffect().pipe(Effect.mapError(toContract))),
  ),
  HttpApiBuilder.group(ProfileApi, "adminWrites", (handlers) =>
    handlers.handle("saveProfile", ({ payload }) =>
      Effect.gen(function* () {
        yield* saveProfileEffect(payload);
        yield* revalidatePathsEffect(
          yield* currentRequest,
          publicPaths({ primary: true, website: false }),
        );

        return payload;
      }).pipe(Effect.mapError(toContract)),
    ),
  ),
);

export const ProfileRoutes = HttpApiBuilder.layer(ProfileApi).pipe(Layer.provide(Handlers));
