import "@testing-library/jest-dom/vitest";
import axe from "axe-core";
import { render, waitFor } from "@solidjs/testing-library";
import { RouterProvider, createMemoryHistory } from "@tanstack/solid-router";
import { describe, expect, it } from "vitest";
import { EmailReveal } from "../src/components/EmailReveal.tsx";
import { HomeAbout } from "../src/components/home/HomeAbout.tsx";
import { HomeContactCta } from "../src/components/home/HomeContactCta.tsx";
import { HomeHero } from "../src/components/home/HomeHero.tsx";
import { HomeResults } from "../src/components/home/HomeResults.tsx";
import { HomeStack } from "../src/components/home/HomeStack.tsx";
import { careerChart } from "../src/lib/career.ts";
import { SITE_OWNER } from "../src/lib/site.ts";
import { createAppRouter } from "../src/router.ts";

const AXE_OPTIONS: axe.RunOptions = {
  runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"],
  rules: {
    // jsdom has no layout/paint engine for color contrast calculation.
    "color-contrast": { enabled: false },
  },
};

async function expectNoViolations(container: HTMLElement) {
  const results = await axe.run(container, AXE_OPTIONS);
  expect(results.violations).toEqual([]);
}

describe("Route & component WCAG accessibility (axe-core)", () => {
  for (const path of ["/legal-notice", "/privacy-policy", "/login", "/no-such-page"]) {
    it(`renders ${path} with zero axe violations`, async () => {
      const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
      await router.load();
      const { container, unmount } = render(() => <RouterProvider router={router} />);

      await waitFor(() => {
        expect(container.querySelector("main")).toBeInTheDocument();
        expect(container.querySelector("h1")).toBeInTheDocument();
      });

      await expectNoViolations(container);
      unmount();
    });
  }

  it("renders home page sections and interactive widgets with zero axe violations", async () => {
    const { container, unmount } = render(() => (
      <main>
        <HomeHero
          yearsEmployed={10}
          curriculumHref="/curriculum"
          career={careerChart(
            [
              { id: "now", title: "Engineer", organization: "Acme", from: "2023-10" },
              {
                id: "before",
                title: "Developer",
                organization: "Initech",
                from: "2016-12",
                to: "2023-10",
              },
            ],
            [],
            "2026-12",
          )}
        />
        <HomeResults />
        <HomeAbout />
        <HomeStack
          skills={[
            { label: "languages", title: "Languages", items: ["TypeScript", "Python"] },
            { label: "web", title: "Web", items: ["SolidJS", "Vite"] },
          ]}
        />
        <HomeContactCta
          githubUrl={SITE_OWNER.githubUrl}
          linkedinUrl={SITE_OWNER.linkedinUrl}
          curriculumHref="/curriculum"
          cvPdfHref="/christoph-stach-cv.pdf"
        />
        <section aria-label="Contact email">
          <EmailReveal />
        </section>
      </main>
    ));

    expect(container.querySelector("h1")).toBeInTheDocument();
    await expectNoViolations(container);
    unmount();
  });
});
