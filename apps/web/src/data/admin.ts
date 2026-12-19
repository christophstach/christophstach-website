import {
  IconBriefcase,
  IconBuilding,
  IconFileCv,
  IconFolders,
  IconId,
  IconInbox,
  IconLayoutDashboard,
  IconMail,
  IconRss,
  IconSchool,
  IconSend,
  IconStack,
  IconTools,
} from "../components/icons";
import type { IconProps } from "../components/icons";
import type { JSX } from "@solidjs/web";
import { paths } from "../lib/paths";

/** A link of the private admin's sidebar. */
export interface AdminLink {
  to: string;
  label: string;
  /** Shown alone when the sidebar is collapsed. */
  icon: (props: IconProps) => JSX.Element;
}

/** A sidebar section; its pages show under it while the sidebar is open. */
export interface AdminSection extends AdminLink {
  pages?: AdminLink[];
}

/** Under "content": what every CV picks from, with what the content page says of each. */
export const adminContentLinks: (AdminLink & { hint: string })[] = [
  {
    to: paths.admin.content.profile(),
    label: "profile",
    icon: IconId,
    hint: "Name, contact and links: the header of every CV and letter.",
  },
  {
    to: paths.admin.content.experience(),
    label: "experience",
    icon: IconBriefcase,
    hint: "Jobs, with the bullets the CVs pick from.",
  },
  {
    to: paths.admin.content.education(),
    label: "education",
    icon: IconSchool,
    hint: "Degrees, with the bullets the CVs pick from.",
  },
  {
    to: paths.admin.content.skills(),
    label: "skills",
    icon: IconTools,
    hint: "Skill groups: the home page shows all, the CVs pick which they print.",
  },
  {
    to: paths.admin.content.projects(),
    label: "projects",
    icon: IconFolders,
    hint: "Projects for /curriculum, picked by the website CV.",
  },
];

export const adminSections: AdminSection[] = [
  { to: paths.admin(), label: "overview", icon: IconLayoutDashboard },
  {
    to: paths.admin.applications(),
    label: "applications",
    icon: IconSend,
    pages: [
      { to: paths.admin.postings(), label: "postings", icon: IconInbox },
      { to: paths.admin.companies(), label: "companies", icon: IconBuilding },
      { to: paths.admin["cover-letters"](), label: "cover-letters", icon: IconMail },
      { to: paths.admin.collectors(), label: "collectors", icon: IconRss },
    ],
  },
  { to: paths.admin.cvs(), label: "cvs", icon: IconFileCv },
  { to: paths.admin.content(), label: "content", icon: IconStack, pages: adminContentLinks },
];
