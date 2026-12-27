import { action } from "solid-js";
import { type QueryName, noteFailure, noteSession, refreshQueries } from "../query";

/** What prints a CV: the public one and the admin's. */
const CV_PRINTS = ["cv-print", "admin-cv-print"] as const;
const SENT_PRINTS = ["admin-sent-cv", "admin-sent-letter"] as const;

/**
 * Every admin write with the reads it changes, derived ones included: a list that shows
 * another table's count, name or status changes with that table. Page checks aren't writes
 * and never run from here. A write that adds a dependency on the server adds it here too.
 */
const WRITES = {
  // CV content: deleting takes it out of the CVs, and every CV loses its page check.
  "entry.save": ["admin-cv-content", "admin-cvs", ...CV_PRINTS],
  "entry.delete": ["admin-cv-content", "admin-cvs", ...CV_PRINTS],
  "skills.save": ["admin-cv-content", "admin-cvs", ...CV_PRINTS],
  "project.save": ["admin-projects", "admin-cvs", ...CV_PRINTS],
  "project.delete": ["admin-projects", "admin-cvs", ...CV_PRINTS],
  // Letters print the profile's name and contact too.
  "profile.save": [
    "admin-profile",
    "admin-cvs",
    "admin-cover-letters",
    "admin-cover-letter-print",
    ...CV_PRINTS,
  ],

  // A letter prints the role of its application's CV; deleting a CV unlinks it there.
  "cv.save": ["admin-cvs", "admin-cover-letter-print", ...CV_PRINTS],
  "cv.delete": ["admin-cvs", "admin-applications", "admin-cover-letter-print", ...CV_PRINTS],
  "cv.mark": ["admin-cvs", "cv-print"],

  // Applications list their letter, letters their application's job.
  "letter.save": ["admin-cover-letters", "admin-applications", "admin-cover-letter-print"],
  "letter.delete": ["admin-cover-letters", "admin-applications", "admin-cover-letter-print"],

  // Postings show the status of the application made from them.
  "application.save": [
    "admin-applications",
    "admin-postings",
    "admin-cover-letters",
    "admin-cover-letter-print",
  ],
  "application.delete": [
    "admin-applications",
    "admin-postings",
    "admin-cover-letters",
    "admin-cover-letter-print",
    ...SENT_PRINTS,
  ],
  "application.settle": ["admin-applications"],
  "application.sent": ["admin-applications", "admin-postings", ...SENT_PRINTS],

  // A new or edited posting also describes its company; collectors count their postings.
  "posting.add": ["admin-postings", "admin-companies"],
  "posting.save": ["admin-postings", "admin-companies"],
  "posting.status": ["admin-postings"],
  "posting.delete": ["admin-postings", "admin-collectors", "admin-applications"],
  "posting.apply": ["admin-postings", "admin-applications"],
  "posting.score": ["admin-postings"],
  "search.save": ["admin-job-search"],

  "collector.create": ["admin-collectors"],
  "collector.update": ["admin-collectors"],
  "collector.run": ["admin-collectors", "admin-postings", "admin-companies"],
  "collector.reread": ["admin-collectors", "admin-postings"],
  // The secret is only in the answer; no read shows it.
  "collector.renew": [],
  "collector.delete": ["admin-collectors", "admin-postings"],

  // Postings find their company by name, in the browser.
  "company.create": ["admin-companies"],
  "company.save": ["admin-companies"],
  "company.delete": ["admin-companies"],
  "company.check": ["admin-companies"],
} as const satisfies Record<string, readonly QueryName[]>;

type AdminWrite = keyof typeof WRITES;

/**
 * Wraps an admin write in Solid's `action()`: it runs once, and after it succeeded the reads
 * it changes are refreshed before it answers. A failed write refreshes nothing.
 */
function adminAction<Args extends unknown[], Result>(
  write: AdminWrite,
  fn: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  async function run(...args: Args): Promise<Result> {
    try {
      const result = await fn(...args);
      noteSession();
      return result;
    } catch (error) {
      noteFailure(error);
      throw error;
    }
  }

  return action(function* (...args: Args): Generator<Promise<unknown>, Result, Result> {
    const result = yield run(...args);
    yield refreshQueries(WRITES[write]);
    return result;
  });
}

export { WRITES, adminAction };
export type { AdminWrite };
