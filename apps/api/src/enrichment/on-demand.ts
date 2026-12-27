import type { PostingEdit } from "@christophstach/contracts/data/postings";
import { companyKey } from "@christophstach/contracts/lib/posting";
import { Clock, Effect } from "effect";
import { readUrlEffect } from "../collectors/index.ts";
import { requireCompanyEffect, startCompanyEffect } from "../companies/companies.ts";
import {
  addPostingsEffect,
  postingId,
  requirePostingEffect,
  savePostingEffect,
} from "../postings/postings.ts";
import { checkCompaniesEffect, checkCompaniesQuietlyEffect } from "./company-check.ts";
import { scorePostingsEffect, scoreSoonEffect } from "./posting-score.ts";

// The company checks and scores the admin asks for, or that follow its own
// write. None checks a session: the caller does.

/** Starts describing a company, by the name its postings give; answers its id. */
const describeCompanyEffect = Effect.fn("onDemand.describeCompany")(function* (name: string) {
  const id = yield* startCompanyEffect(name);
  const now = yield* Clock.currentTimeMillis;

  yield* checkCompaniesEffect({ deadline: now + 20_000, keys: new Set([companyKey(name)]) });

  return id;
});

/** Asks the free sources about the company again, even if they were asked lately. */
const recheckCompanyEffect = Effect.fn("onDemand.recheckCompany")(function* (id: string) {
  const company = yield* requireCompanyEffect(id);
  const now = yield* Clock.currentTimeMillis;

  yield* checkCompaniesEffect({
    deadline: now + 20_000,
    keys: new Set([companyKey(company.name)]),
    force: true,
  });
});

/** Checks a posting's company again: its ad may say more now than when it was last checked. */
const checkCompanyOfEffect = Effect.fn("onDemand.checkCompanyOf")(function* (posting: {
  company: string;
}) {
  const now = yield* Clock.currentTimeMillis;

  yield* checkCompaniesQuietlyEffect({
    deadline: now + 15_000,
    keys: new Set([companyKey(posting.company)]),
    force: true,
  });
});

/** Reads the job ad at an address into the inbox; answers its posting's id, also if it was there. */
const addPostingByUrlEffect = Effect.fn("onDemand.addPostingByUrl")(function* (address: string) {
  const started = yield* Clock.currentTimeMillis;
  const found = yield* readUrlEffect(address);
  // A posting the admin has already keeps its id and status.
  const added = yield* addPostingsEffect([found], null);

  yield* checkCompanyOfEffect(found);
  yield* scoreSoonEffect(added, { started });

  return postingId(found);
});

/** Saves the admin's edit of a posting, then checks the company it names. */
const editPostingEffect = Effect.fn("onDemand.editPosting")((id: string, edit: PostingEdit) => {
  return Effect.andThen(savePostingEffect(id, edit), checkCompanyOfEffect(edit));
});

/** Scores one posting now, also if it has a score; answers how the run went. */
const scorePostingNowEffect = Effect.fn("onDemand.scorePostingNow")(function* (id: string) {
  yield* requirePostingEffect(id);

  const now = yield* Clock.currentTimeMillis;

  return yield* scorePostingsEffect({ deadline: now + 50_000, ids: [id], deliberate: true });
});

/** Scores the postings due for it, for about a minute; the scheduled job takes the rest. */
const scoreDueNowEffect = Effect.fn("onDemand.scoreDueNow")(function* () {
  const now = yield* Clock.currentTimeMillis;

  return yield* scorePostingsEffect({ deadline: now + 50_000, deliberate: true });
});

export {
  addPostingByUrlEffect,
  describeCompanyEffect,
  editPostingEffect,
  recheckCompanyEffect,
  scoreDueNowEffect,
  scorePostingNowEffect,
};
