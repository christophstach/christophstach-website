import { Effect } from "effect";
import type { EntryRecord, SkillGroupRecord } from "@christophstach/contracts/data/cv";
import type { ProjectRecord } from "@christophstach/contracts/data/projects";
import { revalidatePathsEffect } from "../print/purge.ts";
import type { CvBody } from "./bodies.ts";
import { deleteEntryEffect, saveEntryEffect, saveSkillGroupsEffect } from "./cv-content.ts";
import { listCvsEffect, markCvEffect, saveCvEffect } from "./cvs.ts";
import { deleteProjectEffect, saveProjectEffect } from "./projects.ts";
import { allPublicPaths, publicPaths } from "./public-paths.ts";

// The writes that can change a public page: each stores first, then empties the
// cache of the pages the change can reach. `request` only says which site.

interface Saving {
  /** Whether the id has to be free (else 409) or has to be there (else 404). */
  readonly create: boolean;
}

const publishEntryEffect = Effect.fn("publish.publishEntry")(function* (
  request: Request,
  entry: EntryRecord,
  { create }: Saving,
) {
  yield* saveEntryEffect(entry, { create });
  yield* revalidatePathsEffect(request, allPublicPaths());

  return entry;
});

const unpublishEntryEffect = Effect.fn("publish.unpublishEntry")(function* (
  request: Request,
  id: string,
) {
  yield* deleteEntryEffect(id);
  yield* revalidatePathsEffect(request, allPublicPaths());
});

const publishSkillGroupsEffect = Effect.fn("publish.publishSkillGroups")(function* (
  request: Request,
  groups: SkillGroupRecord[],
) {
  yield* saveSkillGroupsEffect(groups);
  yield* revalidatePathsEffect(request, allPublicPaths());

  return groups;
});

const publishProjectEffect = Effect.fn("publish.publishProject")(function* (
  request: Request,
  project: ProjectRecord,
  { create }: Saving,
) {
  yield* saveProjectEffect(project, { create });

  // A new project isn't picked by any CV yet, so nothing public changes.
  if (!create) {
    yield* revalidatePathsEffect(request, publicPaths({ primary: true, website: true }));
  }

  return project;
});

const unpublishProjectEffect = Effect.fn("publish.unpublishProject")(function* (
  request: Request,
  id: string,
) {
  yield* deleteProjectEffect(id);
  yield* revalidatePathsEffect(request, publicPaths({ primary: true, website: true }));
});

const publishCvEffect = Effect.fn("publish.publishCv")(function* (
  request: Request,
  cv: CvBody,
  { create }: Saving,
) {
  yield* saveCvEffect(cv, { create });

  // A new CV has no public role yet; saving one that has renews it.
  if (!create) {
    const { primaryId, websiteId } = yield* listCvsEffect();

    yield* revalidatePathsEffect(
      request,
      publicPaths({ primary: primaryId === cv.id, website: websiteId === cv.id }),
    );
  }
});

/** Gives a CV the primary role (the PDF) or the website role (/curriculum). */
const publishRoleEffect = Effect.fn("publish.publishRole")(function* (
  request: Request,
  id: string,
  role: "primary" | "website",
) {
  yield* markCvEffect(id, role === "primary" ? "isPrimary" : "isWebsite");
  yield* revalidatePathsEffect(
    request,
    publicPaths({ primary: role === "primary", website: role === "website" }),
  );
});

export {
  publishCvEffect,
  publishEntryEffect,
  publishProjectEffect,
  publishRoleEffect,
  publishSkillGroupsEffect,
  unpublishEntryEffect,
  unpublishProjectEffect,
};
