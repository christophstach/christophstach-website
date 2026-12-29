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
    label: "Profile",
    icon: IconId,
    hint: "Name, contact and links: the header of every CV and letter.",
  },
  {
    to: paths.admin.content.experience(),
    label: "Experience",
    icon: IconBriefcase,
    hint: "Jobs, with the bullets the CVs pick from.",
  },
  {
    to: paths.admin.content.education(),
    label: "Education",
    icon: IconSchool,
    hint: "Degrees, with the bullets the CVs pick from.",
  },
  {
    to: paths.admin.content.skills(),
    label: "Skills",
    icon: IconTools,
    hint: "Skill groups: the home page shows all, the CVs pick which they print.",
  },
  {
    to: paths.admin.content.projects(),
    label: "Projects",
    icon: IconFolders,
    hint: "Projects for /curriculum, picked by the website CV.",
  },
];

export const adminSections: AdminSection[] = [
  { to: paths.admin(), label: "Overview", icon: IconLayoutDashboard },
  {
    to: paths.admin.applications(),
    label: "Applications",
    icon: IconSend,
    pages: [
      { to: paths.admin.postings(), label: "Postings", icon: IconInbox },
      { to: paths.admin.companies(), label: "Companies", icon: IconBuilding },
      { to: paths.admin["cover-letters"](), label: "Cover letters", icon: IconMail },
      { to: paths.admin.collectors(), label: "Collectors", icon: IconRss },
    ],
  },
  { to: paths.admin.cvs(), label: "CVs", icon: IconFileCv },
  { to: paths.admin.content(), label: "Content", icon: IconStack, pages: adminContentLinks },
];
