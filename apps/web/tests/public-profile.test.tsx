import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, expect, it } from "vitest";
import { HomeContactCta } from "../src/components/home/HomeContactCta.tsx";
import { HomeHero } from "../src/components/home/HomeHero.tsx";
import { HomeResults } from "../src/components/home/HomeResults.tsx";
import { CV_PDF_PATH } from "../src/data/endpoints.ts";
import { careerChart } from "../src/lib/career.ts";
import { SITE_OWNER, resolveOwnerEmail } from "../src/lib/site.ts";

afterEach(cleanup);

const DOWNLOAD = { name: "Download CV (PDF)" };

function renderContact() {
  return render(() => (
    <HomeContactCta
      githubUrl={SITE_OWNER.githubUrl}
      linkedinUrl={SITE_OWNER.linkedinUrl}
      curriculumHref="/curriculum"
      cvPdfHref={CV_PDF_PATH}
    />
  ));
}

const CAREER = careerChart(
  [{ id: "now", title: "Senior Engineer", organization: "Acme Ltd", from: "2023-10" }],
  [
    {
      id: "msc",
      title: "M.Sc. Computer Science",
      organization: "Test University",
      from: "2019-10",
      to: "2023-09",
    },
  ],
  "2026-12",
);

it("introduces the owner with their current work", () => {
  const { container } = render(() => (
    <HomeHero yearsEmployed={10} curriculumHref="/curriculum" career={CAREER} />
  ));

  expect(container).toHaveTextContent("At MBition (Mercedes-Benz) I own the Python platform");
  expect(container).toHaveTextContent("in-car voice assistant in several million vehicles");
  expect(screen.getByRole("link", DOWNLOAD)).toHaveAttribute("href", CV_PDF_PATH);
});

it("explains every result next to its figure", () => {
  render(() => <HomeResults />);

  expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    "50% less memory per Kubernetes pod, down from 4 GB to 2 GB",
    "15 min per deployment, down from ~2 hours by hand",
    "~50% shorter build times, with several products in one pnpm monorepo",
  ]);
});

it("offers email before the other ways to continue", () => {
  const { container } = renderContact();

  expect(
    [...container.querySelectorAll("a, button")].map((action) => action.textContent.trim()),
  ).toEqual([
    "Reveal email",
    "Copy email",
    "Curriculum",
    "Download CV (PDF)",
    "LinkedIn",
    "GitHub",
  ]);
  expect(screen.getByRole("link", DOWNLOAD)).toHaveAttribute("href", CV_PDF_PATH);
});

it("shows the email address only once it is asked for", () => {
  const { container } = renderContact();
  const email = resolveOwnerEmail();

  expect(container.innerHTML).not.toContain(email);
  fireEvent.click(screen.getByRole("button", { name: "Reveal email" }));
  flush();
  expect(screen.getByRole("link", { name: email })).toHaveAttribute("href", `mailto:${email}`);
});
