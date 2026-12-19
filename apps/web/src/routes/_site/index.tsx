import { createFileRoute } from "@tanstack/solid-router";
import { CV_PDF_PATH } from "../../data/endpoints";
import type { SkillGroup } from "../../data/cv";
import { HomeAbout } from "../../components/home/HomeAbout";
import { HomeContactCta } from "../../components/home/HomeContactCta";
import { HomeHero } from "../../components/home/HomeHero";
import { HomeStack } from "../../components/home/HomeStack";
import { HomeStats } from "../../components/home/HomeStats";
import { monthsBetween } from "../../lib/format";
import { paths } from "../../lib/paths";
import { SITE_OWNER } from "../../lib/site";

interface HomeData {
  yearsEmployed: number;
  companyCount: number;
  degreeCount: number;
  totalSkills: number;
  skillGroups: SkillGroup[];
}

async function getHomeData(): Promise<HomeData> {
  "use server";

  const [{ loadCvHomeEffect }, { runServerEffect }] = await Promise.all([
    import("../../server/cv-content"),
    import("../../server/effect"),
  ]);
  const { experience, degreeCount, skillGroups } = await runServerEffect(loadCvHomeEffect());
  const totalSkills = skillGroups.reduce((sum, group) => sum + group.items.length, 0);
  const monthsEmployed = experience.reduce(
    (sum, entry) => sum + monthsBetween(entry.from, entry.to),
    0,
  );
  const yearsEmployed = Math.floor(monthsEmployed / 120) * 10;
  const companyCount = new Set(experience.map((entry) => entry.organization)).size;

  return {
    yearsEmployed,
    companyCount,
    degreeCount,
    totalSkills,
    skillGroups,
  };
}

function Home() {
  const data = Route.useLoaderData();

  return (
    <div class="container">
      <HomeHero yearsEmployed={data().yearsEmployed} curriculumHref={paths.curriculum()} />
      <HomeStats
        yearsEmployed={data().yearsEmployed}
        companyCount={data().companyCount}
        degreeCount={data().degreeCount}
        totalSkills={data().totalSkills}
      />
      <HomeAbout />
      <HomeStack skills={data().skillGroups} />
      <HomeContactCta
        githubUrl={SITE_OWNER.githubUrl}
        linkedinUrl={SITE_OWNER.linkedinUrl}
        curriculumHref={paths.curriculum()}
        cvPdfHref={CV_PDF_PATH}
      />
    </div>
  );
}

export const Route = createFileRoute("/_site/")({
  loader: () => getHomeData(),
  component: Home,
});
