import { Effect } from "effect";
import type { EntryRecord, SkillGroupRecord } from "@christophstach/contracts/data/cv";
import type { Cv } from "@christophstach/contracts/data/cvs";
import type { ProjectRecord } from "@christophstach/contracts/data/projects";
import type {
  CvBodySchema,
  EntryBodySchema,
  ProjectBodySchema,
  SkillGroupsBodySchema,
} from "@christophstach/contracts/schemas/bodies";
import type { BadRequestError } from "../effect/errors.ts";
import { requireUniqueEffect } from "../input.ts";

// From a body the contract let through to what is stored: the address's id wins
// over any in the body, and fields a tab from before a deploy doesn't know yet
// get their defaults.

/**
 * A CV as the admin sends it. No note counts as empty; no core technologies or
 * layout keeps the stored ones.
 */
type CvBody = Omit<Cv, "coreTechnologies" | "layout"> & {
  coreTechnologies?: Cv["coreTechnologies"];
  layout?: Cv["layout"];
};

/** Whether its ids exist in the content is saveCvEffect's check. */
function toCvBody(id: string, body: typeof CvBodySchema.Type): CvBody {
  const { note, ...cv } = body;

  return { ...cv, id, note: note ?? "" };
}

function toProjectRecord(id: string, body: typeof ProjectBodySchema.Type): ProjectRecord {
  return { ...body, id, name: body.name ?? body.title, note: body.note ?? "" };
}

/** Fails with 400 when a bullet's id is used twice. */
function toEntryRecordEffect(
  id: string,
  body: typeof EntryBodySchema.Type,
): Effect.Effect<EntryRecord, BadRequestError> {
  return requireUniqueEffect(
    body.bullets.map((bullet) => bullet.id),
    "bullet",
  ).pipe(Effect.as({ ...body, id, name: body.name ?? body.organization, note: body.note ?? "" }));
}

/** Fails with 400 when a group's id is used twice. */
function toSkillGroupsEffect(
  body: typeof SkillGroupsBodySchema.Type,
): Effect.Effect<SkillGroupRecord[], BadRequestError> {
  return requireUniqueEffect(
    body.map((group) => group.label),
    "skill group",
  ).pipe(
    Effect.as(
      body.map((group) => ({ ...group, name: group.name ?? group.title, note: group.note ?? "" })),
    ),
  );
}

export type { CvBody };
export { toCvBody, toEntryRecordEffect, toProjectRecord, toSkillGroupsEffect };
