import { expect, it } from "vitest";
import { careerChart } from "../src/lib/career.ts";

const job = { id: "job", organization: "Acme Ltd", title: "Engineer" };

it("places entries on an axis from the first January to now", () => {
  const { bars, years } = careerChart(
    [{ ...job, from: "2016-01" }],
    [{ ...job, id: "degree", from: "2010-07", to: "2015-12" }],
    "2019-12",
  );

  // Ten years: the degree starts after half a year, and both ends count whole.
  expect(bars.map(({ id, kind, start, width }) => ({ id, kind, start, width }))).toEqual([
    { id: "job", kind: "work", start: 60, width: 40 },
    { id: "degree", kind: "study", start: 5, width: 55 },
  ]);
  expect(years).toEqual([
    { year: 2010, at: 0 },
    { year: 2014, at: 40 },
    { year: 2018, at: 80 },
  ]);
});

it("marks an entry without an end as ongoing", () => {
  const { bars } = careerChart(
    [
      { ...job, from: "2019-01" },
      { ...job, from: "2018-01", to: "" },
      { ...job, from: "2018-01", to: "2018-06" },
    ],
    [],
    "2019-12",
  );

  expect(bars.map((bar) => bar.to)).toEqual([undefined, undefined, "2018-06"]);
  expect(bars[0]).toMatchObject({ start: 50, width: 50 });
});

it("leaves room for the label of now", () => {
  const { years } = careerChart([{ ...job, from: "2010-01" }], [], "2014-02");

  expect(years).toEqual([{ year: 2010, at: 0 }]);
});

it("names an entry by its role alone", () => {
  const titles = [
    "Senior Software Engineer – AI Agent Platform",
    "Frontend Engineer (part-time, alongside B.Sc. and M.Sc.)",
    "M.Sc. Applied Computer Science",
  ];
  const { bars } = careerChart(
    titles.map((title) => ({ id: title, title, organization: "Acme Ltd", from: "2010-01" })),
    [],
    "2014-02",
  );

  expect(bars.map(({ title }) => title)).toEqual([
    "Senior Software Engineer",
    "Frontend Engineer",
    "M.Sc. Applied Computer Science",
  ]);
});

it("has nothing to draw without entries", () => {
  expect(careerChart([], [], "2026-01")).toEqual({ bars: [], years: [] });
});
