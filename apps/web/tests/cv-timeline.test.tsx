import "@testing-library/jest-dom/vitest";
import { render, screen } from "@solidjs/testing-library";
import { expect, it } from "vitest";
import { CvTimeline } from "../src/components/CvTimeline.tsx";
import { IconBriefcase } from "../src/components/icons.tsx";

it("keeps the hyphenated words of a job title together", () => {
  const title = "Frontend Engineer (part-time, alongside B.Sc. and M.Sc.)";
  render(() => (
    <CvTimeline
      icon={IconBriefcase}
      entries={[
        { id: "dericon", title, organization: "DERICON GmbH", from: "2016-12", bullets: [] },
      ]}
    />
  ));

  expect(screen.getByRole("heading")).toHaveTextContent(`${title} @ DERICON GmbH`);
  expect(screen.getByText("(part-time,").tagName).toBe("SPAN");
});
