import { createFileRoute } from "@tanstack/solid-router";
import { CV_PDF_PATH } from "../../data/endpoints";
import type { SkillGroup } from "../../data/cv";
import { HomeAbout } from "../../components/home/HomeAbout";
import { HomeContactCta } from "../../components/home/HomeContactCta";
import { HomeHero } from "../../components/home/HomeHero";
import { HomeResults } from "../../components/home/HomeResults";
import { HomeStack } from "../../components/home/HomeStack";
import { monthsBetween } from "../../lib/format";
import { paths } from "../../lib/paths";
import { SITE_OWNER } from "../../lib/site";

interface HomeData {
  yearsEmployed: number;
  skillGroups: SkillGroup[];
}

async function getHomeData(): Promise<HomeData> {
  "use server";

  const { callApi } = await import("../../server/private-api");
  const { experience, skillGroups } = await callApi((api) => api.publicData.home());
  const monthsEmployed = experience.reduce(
    (sum, entry) => sum + monthsBetween(entry.from, entry.to),
    0,
  );
  const yearsEmployed = Math.floor(monthsEmployed / 120) * 10;

  return {
    yearsEmployed,
    skillGroups,
  };
}

function Home() {
  const data = Route.useLoaderData();

  return (
    <div class="container">
      <HomeHero yearsEmployed={data().yearsEmployed} curriculumHref={paths.curriculum()} />
      <HomeResults />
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
