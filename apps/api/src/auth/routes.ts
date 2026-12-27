import { AdminReads, Auth, CurrentAdmin, SchemaFailures } from "@christophstach/contracts";
import { noteError } from "@christophstach/contracts/telemetry/tracer";
import { Effect, Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";
import { HttpApi, HttpApiBuilder, HttpApiGroup } from "effect/http-api";
import { toContract } from "../contract-errors.ts";
import type { AppError } from "../effect/errors.ts";
import { currentRequest } from "../request.ts";
import { Observed } from "../telemetry.ts";
import { readSessionEffect } from "./session.ts";
import { betterAuthEffect, devSignInEffect, googleSignInEffect, signOutEffect } from "./sign-in.ts";

/** Sign-in, and who is signed in. */
export const AuthApi = HttpApi.make("auth")
  .add(Auth)
  .add(HttpApiGroup.make("adminReads").add(AdminReads.endpoints.user))
  .middleware(SchemaFailures)
  .middleware(Observed);

/**
 * Answers with a web `Response` as it is, each of its cookies included. A failure
 * is its message in plain text, as the contract has it for these addresses.
 */
function passOn<E extends AppError, R>(
  answer: (request: Request) => Effect.Effect<Response, E, R>,
) {
  return currentRequest.pipe(
    Effect.flatMap(answer),
    Effect.tapError(noteError),
    Effect.match({
      onSuccess: (response) => HttpServerResponse.fromWeb(response),
      onFailure: ({ message, status }) => HttpServerResponse.text(message, { status }),
    }),
  );
}

const betterAuth = passOn(betterAuthEffect);

const Handlers = Layer.mergeAll(
  HttpApiBuilder.group(AuthApi, "auth", (handlers) =>
    handlers
      .handle("googleSignIn", () => passOn(googleSignInEffect))
      .handle("devSignIn", () => passOn(devSignInEffect))
      .handle("googleCallback", () => betterAuth)
      // Raw: Better Auth reads the body itself.
      .handleRaw("signInSocial", () => betterAuth)
      .handleRaw("signOut", () => passOn(signOutEffect))
      .handle("signInError", () => betterAuth)
      .handle("session", () =>
        currentRequest.pipe(
          Effect.flatMap((request) => readSessionEffect(request)),
          Effect.map((user) => user ?? null),
          Effect.mapError(toContract),
        ),
      ),
  ),
  HttpApiBuilder.group(AuthApi, "adminReads", (handlers) =>
    handlers.handle("user", () => CurrentAdmin),
  ),
);

/** Everything else under Better Auth's address is its own to answer or refuse. */
const Rest = HttpRouter.use((router) =>
  Effect.all([
    router.add("*", "/api/auth", betterAuth),
    router.add("*", "/api/auth/*", betterAuth),
  ]),
);

export const AuthRoutes = Layer.mergeAll(
  HttpApiBuilder.layer(AuthApi).pipe(Layer.provide(Handlers)),
  Rest,
);
