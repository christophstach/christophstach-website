import { createFileRoute } from "@tanstack/solid-router";
import { CV_PDF_PATH } from "../../data/endpoints";
import type { SkillGroup } from "../../data/cv";
import { HomeAbout } from "../../components/home/HomeAbout";
import { HomeContactCta } from "../../components/home/HomeContactCta";
import { HomeHero } from "../../components/home/HomeHero";
import { HomeResults } from "../../components/home/HomeResults";
import { HomeStack } from "../../components/home/HomeStack";
import { type Career, careerChart } from "../../lib/career";
import { monthsBetween } from "../../lib/format";
import { paths } from "../../lib/paths";
import { SITE_OWNER } from "../../lib/site";

interface HomeData {
  yearsEmployed: number;
  /** The website CV's jobs and degrees, as /curriculum lists them. */
  career: Career;
  skillGroups: SkillGroup[];
}

async function getHomeData(): Promise<HomeData> {
  "use server";

  const { callApi } = await import("../../server/private-api");
  const [{ experience, skillGroups }, cv] = await Promise.all([
    callApi((api) => api.publicData.home()),
    callApi((api) => api.publicData.websiteCv()),
  ]);
  const monthsEmployed = experience.reduce(
    (sum, entry) => sum + monthsBetween(entry.from, entry.to),
    0,
  );
  const yearsEmployed = Math.floor(monthsEmployed / 120) * 10;

  return {
    yearsEmployed,
    career: careerChart(cv.experience, cv.education, new Date().toISOString().slice(0, 7)),
    skillGroups,
  };
}

function Home() {
  const data = Route.useLoaderData();

  return (
    <>
      <HomeHero
        yearsEmployed={data().yearsEmployed}
        career={data().career}
        curriculumHref={paths.curriculum()}
      />
      <HomeResults />
      <HomeAbout />
      <HomeStack skills={data().skillGroups} />
      <HomeContactCta
        githubUrl={SITE_OWNER.githubUrl}
        linkedinUrl={SITE_OWNER.linkedinUrl}
        curriculumHref={paths.curriculum()}
        cvPdfHref={CV_PDF_PATH}
      />
    </>
  );
}

export const Route = createFileRoute("/_site/")({
  loader: () => getHomeData(),
  component: Home,
});
