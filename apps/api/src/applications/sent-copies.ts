import { stored } from "../stored/applications.ts";
import { Effect } from "effect";
import { applications, coverLetters } from "../../server/db/schema.ts";
import { eq } from "drizzle-orm";
import { printStoredCvEffect, requireCvEffect } from "../cv/cvs.ts";
import { type Database, dbQuery } from "../effect/db.ts";
import {
  type BadRequestError,
  type ConfigError,
  type DatabaseError,
  NotFoundError,
} from "../effect/errors.ts";
import type { PrintedCoverLetter } from "@christophstach/contracts/data/cover-letters";
import type { PrintedCv } from "@christophstach/contracts/data/printed-cv";
import type { SentCopy } from "@christophstach/contracts/data/sent-copy";
import { requireApplicationEffect } from "./applications.ts";
import { freeEventId } from "./history.ts";
import { printCoverLetterEffect } from "./cover-letters.ts";
import { readSentCopy } from "@christophstach/contracts/data/sent-copy";

/** Today's date (UTC), e.g. "2026-11-12". */
function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Marks an application as sent: freezes its CV and cover letter as they
 * print now, moves a not-yet-sent one to "applied" (dated today unless it
 * has a date) and notes it in the history. Marking it again replaces the copy.
 */
const markSentEffect = Effect.fn("sentCopies.markSent")(function* (
  id: string,
): Effect.fn.Return<void, BadRequestError | NotFoundError | DatabaseError | ConfigError, Database> {
  const application = yield* requireApplicationEffect(id);
  const cv = application.cvId === "" ? undefined : yield* requireCvEffect(application.cvId);
  // At most one; kept as a list in the copy.
  const letters = yield* dbQuery(
    (db) =>
      db
        .select({ id: coverLetters.id, label: coverLetters.label })
        .from(coverLetters)
        .where(eq(coverLetters.applicationId, id)),
    `Failed to load cover letters for application "${id}".`,
  );
  const [printedCv, printedLetters] = yield* Effect.all(
    [
      cv === undefined ? Effect.succeed(null) : printStoredCvEffect(cv),
      Effect.forEach(
        letters,
        (letter) =>
          printCoverLetterEffect(letter.id).pipe(
            Effect.map((printed) => ({ ...letter, letter: printed })),
          ),
        { concurrency: "unbounded" },
      ),
    ],
    { concurrency: "unbounded" },
  );
  const copy: SentCopy = {
    sentAt: new Date().toISOString(),
    cv: printedCv,
    letters: printedLetters,
  };
  const sentWith = [
    cv === undefined ? "" : `the CV "${cv.label}"`,
    letters.length === 0 ? "" : "its cover letter",
  ].filter((part) => part !== "");
  const today = todayUtc();

  yield* dbQuery(
    (db) =>
      db
        .update(applications)
        .set({
          sent: copy,
          status: "applied",
          appliedOn: application.appliedOn === "" ? today : application.appliedOn,
          events: [
            ...application.events,
            {
              id: freeEventId(application.events),
              date: today,
              text: sentWith.length === 0 ? "Sent." : `Sent with ${sentWith.join(" and ")}.`,
            },
          ],
          updatedAt: new Date(),
        })
        .where(eq(applications.id, id)),
    `Failed to mark application "${id}" as sent.`,
  );

  return undefined;
});

/** The stored copy of what the application sent; a 404 if there is none it can render. */
const requireSentCopyEffect = Effect.fn("sentCopies.requireSentCopy")(function* (
  id: string,
): Effect.fn.Return<SentCopy, NotFoundError | DatabaseError | ConfigError, Database> {
  const [row] = yield* dbQuery(
    (db) =>
      db.select({ sent: applications.sent }).from(applications).where(eq(applications.id, id)),
    `Failed to load sent copy for application "${id}".`,
  ).pipe(stored.sentCopies);
  const copy = row === undefined ? undefined : readSentCopy(row.sent);

  if (copy === undefined) {
    return yield* new NotFoundError({
      message: `Application "${id}" has no sent copy the admin can show.`,
    });
  }

  return copy;
});

/** The CV the application sent, as it printed then. */
const sentCvEffect = Effect.fn("sentCopies.sentCv")(function* (
  id: string,
): Effect.fn.Return<PrintedCv, NotFoundError | DatabaseError | ConfigError, Database> {
  const { cv } = yield* requireSentCopyEffect(id);

  if (cv === null) {
    return yield* new NotFoundError({ message: `Application "${id}" sent no CV.` });
  }

  return cv;
});

/** A cover letter the application sent, as it printed then. */
const sentLetterEffect = Effect.fn("sentCopies.sentLetter")(function* (
  id: string,
  letterId: string,
): Effect.fn.Return<PrintedCoverLetter, NotFoundError | DatabaseError | ConfigError, Database> {
  const copy = yield* requireSentCopyEffect(id);
  const sent = copy.letters.find((letter) => letter.id === letterId);

  if (sent === undefined) {
    return yield* new NotFoundError({
      message: `Application "${id}" sent no cover letter "${letterId}".`,
    });
  }

  return sent.letter;
});

export { markSentEffect, requireSentCopyEffect, sentCvEffect, sentLetterEffect };
