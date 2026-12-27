import type { Application } from "@christophstach/contracts/data/applications";
import type {
  ApplicationBodySchema,
  SettleNextStepSchema,
} from "@christophstach/contracts/schemas/bodies";
import { Effect } from "effect";
import type { Database } from "../effect/db.ts";
import type {
  BadRequestError,
  ConfigError,
  ConflictError,
  DatabaseError,
  NotFoundError,
} from "../effect/errors.ts";
import { requireUniqueEffect } from "../input.ts";
import { requireApplicationEffect, saveApplicationEffect } from "./applications.ts";

/** How many days "later" moves a next step on. */
const LATER_DAYS = 3;

/**
 * An application from a body the contract let through; the address's id wins. A
 * contact without a name is dropped, the history is sorted by date. Fails with
 * 400 when an id is used twice.
 */
function toApplicationEffect(
  id: string,
  body: typeof ApplicationBodySchema.Type,
): Effect.Effect<Application, BadRequestError> {
  return Effect.gen(function* () {
    yield* requireUniqueEffect(
      body.contacts.map((contact) => contact.id),
      "contact",
    );
    yield* requireUniqueEffect(
      body.events.map((event) => event.id),
      "history entry",
    );

    return {
      ...body,
      id,
      contacts: body.contacts.filter((contact) => contact.name !== ""),
      events: body.events.toSorted((first, second) => first.date.localeCompare(second.date)),
    };
  });
}

/** The ISO day `days` after an ISO day. */
function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);

  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

/** An event id of the form "event-N" that the history doesn't have yet. */
function freeEventId(events: { id: string }[]): string {
  const taken = new Set(events.map((event) => event.id));
  let number = events.length + 1;

  while (taken.has(`event-${number}`)) {
    number += 1;
  }

  return `event-${number}`;
}

/**
 * Settles an application's next step from the overview: "done" writes it into
 * the history (dated `today`, the browser's day) and clears it; "later" moves
 * it three days past today.
 */
function settleNextStepEffect(
  id: string,
  { action, today }: typeof SettleNextStepSchema.Type,
): Effect.Effect<
  void,
  BadRequestError | ConflictError | NotFoundError | DatabaseError | ConfigError,
  Database
> {
  return Effect.gen(function* () {
    const application = yield* requireApplicationEffect(id);
    const updated =
      action === "later"
        ? { ...application, nextStepOn: addDays(today, LATER_DAYS) }
        : {
            ...application,
            events: [
              ...application.events,
              {
                id: freeEventId(application.events),
                date: today,
                text: application.nextStep || "Next step done",
              },
            ],
            nextStep: "",
            nextStepOn: "",
          };

    yield* saveApplicationEffect(updated, { create: false });
  });
}

export { freeEventId, settleNextStepEffect, toApplicationEffect };
