import type { Application } from "@christophstach/contracts/data/applications";
import { slugify } from "@christophstach/contracts/lib/cover-letter";
import { Effect } from "effect";
import {
  applicationIdsEffect,
  linkPostingEffect,
  saveApplicationEffect,
} from "../applications/applications.ts";
import { listCvsEffect } from "../cv/cvs.ts";
import { requirePostingEffect } from "./postings.ts";

/** An application id that is free: the slug, or the slug with a number. */
const freeApplicationIdEffect = Effect.fn("postings.freeApplicationId")(function* (slug: string) {
  const taken = new Set(yield* applicationIdsEffect());

  for (let number = 1; ; number += 1) {
    const id = number === 1 ? slug : `${slug}-${number}`;

    if (!taken.has(id)) {
      return id;
    }
  }
});

/**
 * Makes an application from a posting, its job fields copied. The link marks
 * the posting as applied to. Answers the application's id.
 */
const applyToPostingEffect = Effect.fn("postings.applyToPosting")(function* (id: string) {
  const posting = yield* requirePostingEffect(id);
  const slug = slugify(`${posting.company} ${posting.title}`) || posting.id;
  const [applicationId, { cvs }] = yield* Effect.all(
    [freeApplicationIdEffect(slug), listCvsEffect()],
    { concurrency: "unbounded" },
  );
  // The CV its score suggests, while that CV still exists.
  const cvId = cvs.some((cv) => cv.id === posting.score?.cvId) ? (posting.score?.cvId ?? "") : "";
  const application: Application = {
    id: applicationId,
    company: posting.company || "Unknown company",
    jobTitle: posting.title,
    jobUrl: posting.url,
    jobDescription: posting.description,
    location: posting.location,
    workplace: posting.workplace,
    salaryMin: posting.salaryMin,
    salaryMax: posting.salaryMax,
    salaryCurrency: posting.salaryCurrency,
    source: posting.source === "linkedin" ? "linkedin" : "direct",
    status: "preparing",
    cvId,
    appliedOn: "",
    nextStep: "",
    nextStepOn: "",
    contacts: [],
    events: [],
    note: "",
  };

  yield* saveApplicationEffect(application, { create: true });
  yield* linkPostingEffect(applicationId, posting.id);

  return applicationId;
});

export { applyToPostingEffect };
