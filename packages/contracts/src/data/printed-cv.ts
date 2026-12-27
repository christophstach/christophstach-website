import type { Cv } from "./cvs.ts";
import type { Profile, SkillGroup, TimelineEntry } from "./cv.ts";
import type { Project } from "./projects.ts";

/** A timeline entry as a CV prints it: its picked bullets, in order. */
type PrintedEntry = Omit<TimelineEntry, "bullets"> & { bullets: string[] };

/** Everything CvDocument renders for one CV. */
interface PrintedCv {
  profile: Profile;
  role: string;
  summary?: string;
  coreTechnologies: string[];
  experience: PrintedEntry[];
  education: PrintedEntry[];
  projects: Project[];
  skills: SkillGroup[];
  layout: Cv["layout"];
}

export type { PrintedCv, PrintedEntry };
