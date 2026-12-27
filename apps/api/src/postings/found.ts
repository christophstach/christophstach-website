import type {
  PostingSource,
  SalaryCurrency,
  Workplace,
} from "@christophstach/contracts/data/postings";

/** A job ad as a collector reads it, before it is stored. */
interface FoundPosting {
  source: PostingSource;
  /** The source's id for it; with the source, it says whether the admin has it already. */
  externalId: string;
  url: string;
  company: string;
  title: string;
  location: string;
  description: string;
  /** ISO date or empty. */
  postedOn: string;
  workplace: Workplace | "";
  /** Per year, in whole units of the currency; null if not stated. */
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: SalaryCurrency | "";
  /** What it was read from, so a better reader can read it again. */
  raw: string;
}

export type { FoundPosting };
