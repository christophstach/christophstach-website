import "server-only";
import { Effect } from "effect";
import { listEntriesEffect, listSkillGroupsEffect, loadProfileEffect } from "./cv-content";
import { runServerEffect } from "./effect";
import { listApplicationsEffect } from "./applications";
import { listCollectorsEffect } from "./collector-store";
import { listCompaniesEffect } from "./companies";
import { listCoverLettersEffect } from "./cover-letters";
import { listCvsEffect } from "./cvs";
import { listPostingsEffect } from "./postings";
import { listProjectsEffect } from "./projects";
import { requireUserEffect } from "./auth";

// The admin's reads. Each checks the session first: the page guard doesn't
// cover server functions, which anyone can call.

function adminCvsEffect() {
  return Effect.gen(function* () {
    yield* requireUserEffect();

    return yield* listCvsEffect();
  });
}

function adminCvs() {
  return runServerEffect(adminCvsEffect());
}

function adminApplicationsEffect() {
  return Effect.gen(function* () {
    yield* requireUserEffect();

    return yield* listApplicationsEffect();
  });
}

function adminApplications() {
  return runServerEffect(adminApplicationsEffect());
}

function adminCoverLettersEffect() {
  return Effect.gen(function* () {
    yield* requireUserEffect();

    return yield* listCoverLettersEffect();
  });
}

function adminCoverLetters() {
  return runServerEffect(adminCoverLettersEffect());
}

function adminContentEffect() {
  return Effect.gen(function* () {
    yield* requireUserEffect();

    const [entries, skills] = yield* Effect.all([listEntriesEffect(), listSkillGroupsEffect()], {
      concurrency: "unbounded",
    });

    return { entries, skills };
  });
}

function adminContent() {
  return runServerEffect(adminContentEffect());
}

function adminProfileEffect() {
  return Effect.gen(function* () {
    yield* requireUserEffect();

    return yield* loadProfileEffect();
  });
}

function adminProfile() {
  return runServerEffect(adminProfileEffect());
}

function adminProjectsEffect() {
  return Effect.gen(function* () {
    yield* requireUserEffect();

    return yield* listProjectsEffect();
  });
}

function adminProjects() {
  return runServerEffect(adminProjectsEffect());
}

function adminPostingsEffect() {
  return Effect.gen(function* () {
    yield* requireUserEffect();

    return yield* listPostingsEffect();
  });
}

function adminPostings() {
  return runServerEffect(adminPostingsEffect());
}

function adminCompaniesEffect() {
  return Effect.gen(function* () {
    yield* requireUserEffect();

    return yield* listCompaniesEffect();
  });
}

function adminCompanies() {
  return runServerEffect(adminCompaniesEffect());
}

function adminCollectorsEffect() {
  return Effect.gen(function* () {
    yield* requireUserEffect();

    return yield* listCollectorsEffect();
  });
}

function adminCollectors() {
  return runServerEffect(adminCollectorsEffect());
}

export {
  adminApplications,
  adminApplicationsEffect,
  adminCollectors,
  adminCollectorsEffect,
  adminCompanies,
  adminCompaniesEffect,
  adminContent,
  adminContentEffect,
  adminCoverLetters,
  adminCoverLettersEffect,
  adminCvs,
  adminCvsEffect,
  adminPostings,
  adminPostingsEffect,
  adminProfile,
  adminProfileEffect,
  adminProjects,
  adminProjectsEffect,
};
export { requireUser, requireUserEffect } from "./auth";
