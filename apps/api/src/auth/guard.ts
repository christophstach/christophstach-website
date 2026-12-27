import { AdminDocumentSession, AdminSession, CurrentAdmin } from "@christophstach/contracts";
import { Effect, Layer } from "effect";
import { toContract } from "../contract-errors.ts";
import { currentRequest } from "../request.ts";
import { requireOwnerEffect } from "./owner.ts";

const currentAdmin = currentRequest.pipe(
  Effect.flatMap((request) => requireOwnerEffect(request)),
  Effect.mapError(toContract),
);

/** The session check in front of every private endpoint, before its input is read. */
export const SessionsLive = Layer.mergeAll(
  Layer.succeed(AdminSession, (handler) =>
    Effect.provideServiceEffect(handler, CurrentAdmin, currentAdmin),
  ),
  Layer.succeed(AdminDocumentSession, (handler) =>
    Effect.provideServiceEffect(handler, CurrentAdmin, currentAdmin),
  ),
);
