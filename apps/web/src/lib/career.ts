/** What the chart needs of a CV's entry. */
interface CareerEntry {
  id: string;
  title: string;
  organization: string;
  /** ISO months; an entry without an end is ongoing. */
  from: string;
  to?: string | undefined;
}

/** An entry on the chart's axis, its place in percent of the axis. */
interface CareerBar {
  id: string;
  title: string;
  organization: string;
  kind: "work" | "study";
  from: string;
  /** Unset on an ongoing entry. */
  to?: string;
  start: number;
  width: number;
}

interface Career {
  bars: CareerBar[];
  /** The years written on the axis, with their place in percent. */
  years: { year: number; at: number }[];
}

/** Years between two labels of the axis. */
const YEAR_STEP = 4;
/** A label closer to the end than this, in percent, would run into "Now". */
const END_ROOM = 8;

/** Months since year 0. */
function monthIndex(isoMonth: string): number {
  const [year = 0, month = 1] = isoMonth.split("-").map(Number);

  return year * 12 + month - 1;
}

/** "Frontend Engineer (part-time)" and "Engineer – Platform" by their role alone. */
function shortTitle(title: string): string {
  return title.replace(/\s*\([^)]*\)$/u, "").split(" – ")[0] ?? title;
}

/**
 * A CV's jobs and degrees on one time axis, from the first one's January to `now`,
 * an ISO month. Both ends count whole: an entry lasts until the end of its last month.
 */
function careerChart(work: CareerEntry[], study: CareerEntry[], now: string): Career {
  const entries = [
    ...work.map((entry) => ({ entry, kind: "work" as const })),
    ...study.map((entry) => ({ entry, kind: "study" as const })),
  ];

  if (entries.length === 0) {
    return { bars: [], years: [] };
  }

  const firstYear = Math.floor(
    Math.min(...entries.map(({ entry }) => monthIndex(entry.from))) / 12,
  );
  const first = firstYear * 12;
  const span = monthIndex(now) + 1 - first;
  const percent = (months: number) => Math.round((months / span) * 10_000) / 100;

  const bars = entries.map(({ entry, kind }) => {
    const { id, title, organization, from, to } = entry;
    const ended = to !== undefined && to !== "";
    const start = monthIndex(from);

    const bar: CareerBar = {
      id,
      title: shortTitle(title),
      organization,
      kind,
      from,
      start: percent(start - first),
      width: percent(monthIndex(ended ? to : now) + 1 - start),
    };

    if (ended) {
      bar.to = to;
    }

    return bar;
  });
  const years = Array.from({ length: Math.ceil(span / 12 / YEAR_STEP) }, (_, index) => ({
    year: firstYear + index * YEAR_STEP,
    at: percent(index * YEAR_STEP * 12),
  })).filter(({ at }) => at <= 100 - END_ROOM);

  return { bars, years };
}

export { careerChart };
export type { Career, CareerBar, CareerEntry };
