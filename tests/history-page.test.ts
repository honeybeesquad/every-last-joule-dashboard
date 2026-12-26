/**
 * Guards for `/history` and the payload behind it.
 *
 * The page makes claims a reader is expected to rely on — a constant region
 * set, disjoint monthly buckets, complete calendar years, a published
 * uncertainty band — and every one of those is a property of the committed
 * `data/historical/history-trends.json`, not of the prose. These tests check
 * the data actually has the shape the prose asserts, so a regenerated payload
 * that broke one of them would fail here rather than shipping a page whose
 * caveats had quietly stopped being true.
 *
 * The page leads with what grid operators and regulators counted, from
 * `data/historical/counted-by-year.csv`. Its figures are checked against their
 * sources in `tests/research/counted-by-year.test.ts`; here it is that the page
 * prints them, and that its sentences hold for them.
 *
 * Its hours come from `data/historical/counted-by-hour.json`, which
 * `tests/counted-by-hour.test.ts` checks against the yearly figures.
 *
 * The page-rendering block follows `tests/region-pages.test.ts`: run the loader
 * the way Observable Framework does and assert on its stdout.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { countedTotal, groupCountedSystems, readCountedSystems } from "../src/lib/counted-by-year.ts";
import { HISTORY_FUELS, type HistoryFuel } from "../src/lib/history-charts.ts";
import { escapeHtml } from "../src/lib/region-docs.ts";

/** The shape `scripts/build_history_trends.py` emits. */
interface ArchiveRegion {
  id: string;
  name: string;
  country: string;
  fuels: HistoryFuel[];
  canonical: boolean;
  monthlyGwh: number[];
  yearlyGwh: number[];
}

interface HistoryTrends {
  backfill: {
    regionCount: number;
    confidenceTier: string;
    tierFraction: number;
    firstObservation: string;
    lastObservation: string;
    partialMonthExcluded: string;
    partialYearExcluded: number;
    hourlyRows: number;
    months: string[];
    monthlyGwh: Record<HistoryFuel, number[]>;
    years: number[];
    yearlyGwh: Record<HistoryFuel, number[]>;
    regions: ArchiveRegion[];
  };
  archive: {
    days: string[];
    tiers: string[];
    coverage: Record<string, number[]>;
    totalTwh30d: number[];
    captureSource: (string | null)[];
    cutoverDay: string | null;
    eras: {
      captureSource: string;
      builds: number;
      rows: number;
      distinctTotals: number;
      regionsPerBuild: number;
      firstBuild: string;
      lastBuild: string;
    }[];
    totalRows: number;
    totalBuilds: number;
  };
}

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const PAYLOAD: HistoryTrends = JSON.parse(
  readFileSync(join(ROOT, "data", "historical", "history-trends.json"), "utf8"),
);
const { backfill, archive } = PAYLOAD;

describe("the history-trends payload", () => {
  it("carries every fuel series the charts stack, at one value per month", () => {
    for (const fuel of HISTORY_FUELS) {
      expect(backfill.monthlyGwh[fuel]).toHaveLength(backfill.months.length);
      expect(backfill.yearlyGwh[fuel]).toHaveLength(backfill.years.length);
    }
  });

  it("holds the region set constant across every month in the series", () => {
    // The page's central claim. If a region's series were shorter than the
    // month axis, the global total would fall at that end for a coverage
    // reason and read as a decline in curtailment.
    expect(backfill.regions).toHaveLength(backfill.regionCount);
    for (const region of backfill.regions) {
      expect(region.monthlyGwh).toHaveLength(backfill.months.length);
      expect(region.yearlyGwh).toHaveLength(backfill.years.length);
    }
  });

  it("sums the per-region series to the global series, month by month", () => {
    for (let i = 0; i < backfill.months.length; i++) {
      const fromFuels = HISTORY_FUELS.reduce((sum, f) => sum + backfill.monthlyGwh[f][i], 0);
      const fromRegions = backfill.regions.reduce((sum, r) => sum + r.monthlyGwh[i], 0);
      // Both sides are rounded to 0.1 GWh independently, so allow the rounding.
      expect(Math.abs(fromFuels - fromRegions)).toBeLessThan(backfill.regions.length * 0.05 + 0.5);
    }
  });

  it("excludes the trailing partial month, which would read as a collapse", () => {
    expect(backfill.months).not.toContain(backfill.partialMonthExcluded);
    const last = backfill.months[backfill.months.length - 1];
    expect(last < backfill.partialMonthExcluded).toBe(true);
    // And the excluded month is genuinely the one the archive stops inside.
    expect(backfill.lastObservation.slice(0, 7)).toBe(backfill.partialMonthExcluded);
  });

  it("excludes the partial year from the annual comparison", () => {
    expect(backfill.years).not.toContain(backfill.partialYearExcluded);
    expect(Math.max(...backfill.years)).toBeLessThan(backfill.partialYearExcluded);
  });

  it("uses months that are consecutive and unique, so the axis has no gaps", () => {
    expect(new Set(backfill.months).size).toBe(backfill.months.length);
    for (let i = 1; i < backfill.months.length; i++) {
      const [py, pm] = backfill.months[i - 1].split("-").map(Number);
      const [cy, cm] = backfill.months[i].split("-").map(Number);
      expect(cy * 12 + cm).toBe(py * 12 + pm + 1);
    }
  });

  it("reconciles each complete year against the months inside it", () => {
    // Disjoint buckets: the twelve monthly values for a year must add to that
    // year's annual value. This is what "no overlapping windows" means in
    // practice, and it is the property the rolling archive does not have.
    for (let y = 0; y < backfill.years.length; y++) {
      const year = String(backfill.years[y]);
      for (const fuel of HISTORY_FUELS) {
        const fromMonths = backfill.months.reduce(
          (sum, month, i) => (month.startsWith(year) ? sum + backfill.monthlyGwh[fuel][i] : sum),
          0,
        );
        expect(Math.abs(fromMonths - backfill.yearlyGwh[fuel][y])).toBeLessThan(1);
      }
    }
  });

  it("keeps every value non-negative", () => {
    for (const fuel of HISTORY_FUELS) {
      for (const value of backfill.monthlyGwh[fuel]) expect(value).toBeGreaterThanOrEqual(0);
    }
    for (const region of backfill.regions) {
      for (const value of region.monthlyGwh) expect(value).toBeGreaterThanOrEqual(0);
    }
  });

  it("names a single confidence tier and its published band", () => {
    expect(backfill.confidenceTier).toBe("T1b-live-domestic-anchored");
    expect(backfill.tierFraction).toBeCloseTo(0.5, 6);
  });

  it("marks which archive region ids still resolve to a region record", () => {
    // 27 of the 29 predate the per-fuel and per-TSO-zone splits. Linking one
    // that no longer exists would 404; claiming they are the current region
    // set would be worse.
    const canonical = backfill.regions.filter((r) => r.canonical);
    expect(canonical.length).toBeGreaterThan(0);
    expect(canonical.length).toBeLessThan(backfill.regionCount);
  });

  it("keeps the archive coverage series aligned to its day axis", () => {
    for (const tier of archive.tiers) {
      expect(archive.coverage[tier]).toHaveLength(archive.days.length);
    }
    expect(archive.totalTwh30d).toHaveLength(archive.days.length);
    expect(archive.captureSource).toHaveLength(archive.days.length);
  });

  it("records the capture-regime cutover the page marks on both archive charts", () => {
    expect(archive.days).toContain(archive.cutoverDay);
    const eras = archive.eras.map((e) => e.captureSource);
    expect(eras).toContain("committed-snapshot");
    expect(eras).toContain("deployed-build");
  });

  it("preserves the evidence that the committed-snapshot era is not a time series", () => {
    // 854 builds, 35 distinct totals. If a future append made this era look
    // like a genuine series, the page's counter-example argument would need
    // rewriting rather than silently becoming wrong.
    const committed = archive.eras.find((e) => e.captureSource === "committed-snapshot");
    expect(committed).toBeDefined();
    expect(committed!.distinctTotals).toBeLessThan(committed!.builds / 10);
  });
});

const page = execFileSync(
  process.execPath,
  ["--no-warnings=ExperimentalWarning", join(ROOT, "src", "history.md.js")],
  { encoding: "utf8", cwd: ROOT, maxBuffer: 16 * 1024 * 1024 },
);

describe("the counted years on the history page", () => {
  const systems = readCountedSystems(readFileSync(join(ROOT, "data", "historical", "counted-by-year.csv"), "utf8"));
  const { years, everyYear, later, hydro } = groupCountedSystems(systems);
  const totals = years.map((year) => countedTotal(everyYear, year));
  const total = (year: number) => totals[years.indexOf(year)];
  const cells = (values: (number | undefined)[], tag = (text: string) => text) =>
    values.map((gwh) => `<td>${tag(gwh === undefined ? "-" : (gwh / 1000).toFixed(2))}</td>`).join("");

  it("come before both archives", () => {
    const at = ["What eight grids counted", "At which hours", "The hourly reconstruction", "The snapshot archive"].map((title) => page.indexOf(`\n## ${title}`));
    expect(at[0]).toBeGreaterThan(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it("open with the total of the grids that have a count for every year", () => {
    expect(everyYear).toHaveLength(8);
    expect(years).toEqual([2020, 2021, 2022, 2023, 2024, 2025]);
    expect([total(2020), total(2025)].map((gwh) => (gwh / 1000).toFixed(1))).toEqual(["15.7", "38.7"]);
    expect(page).toContain("Eight grids have a count");
    expect(page).toContain("<strong>15.7 TWh in 2020</strong> to <strong>38.7 TWh in 2025</strong>, 2.5 times as much");
    expect((total(2025) / total(2020)).toFixed(1)).toBe("2.5");
  });

  it("are all in the table, and a missing year is a dash, not a zero", () => {
    for (const { name, gwh } of [...everyYear, ...later, ...hydro]) {
      expect(page, name).toContain(`<tr><th scope="row">${escapeHtml(name)}</th>${cells(years.map((year) => gwh.get(year)))}</tr>`);
    }
    expect(page).toContain(`<strong>Eight grids together</strong></th>${cells(totals, (text) => `<strong>${text}</strong>`)}</tr>`);
  });

  it("have a panel for each grid of the total, all on one scale", () => {
    const highest = Math.max(...everyYear.flatMap(({ gwh }) => [...gwh.values()]));
    const panels = page.slice(page.indexOf('<ol class="hc-cards hc-cards--years">'), page.indexOf('<table class="hc-table hc-table--years">'));
    const heights = [...panels.matchAll(/class="hc-col-bar" style="height: ([\d.]+)%"/g)].map((match) => Number(match[1]));
    const shares = everyYear.flatMap(({ gwh }) => years.map((year) => (gwh.get(year)! / highest) * 100));
    expect(heights).toHaveLength(shares.length);
    heights.forEach((height, i) => expect(Math.abs(height - shares[i])).toBeLessThan(0.051));
  });

  it("link every report that a figure was read in", () => {
    for (const { id, sources } of [...everyYear, ...later, ...hydro]) {
      for (const { url } of sources) expect(page, id).toContain(`href="${escapeHtml(url)}"`);
    }
  });

  it("say what is not in them, with China's own count of 2020", () => {
    const china = systems.find(({ id }) => id === "china")!;
    expect([...china.gwh]).toEqual([[2020, 21860]]);
    expect(page).toContain("21.9 TWh of lost wind and solar in 2020</a>, more than the eight grids together");
    expect(china.gwh.get(2020)!).toBeGreaterThan(total(2020));
    expect(page).toContain("comes to about 130 TWh");
  });

  it("name the grids that also count what the market turned down by price", () => {
    // The page's callout says it of these three, and that no European count of the total has the stops at negative prices.
    const byPrice = everyYear.filter(({ counts }) => /price|market's dispatch/.test(counts) && !/Not .*(negative prices|found no buyer)/.test(counts));
    expect(byPrice.map(({ name }) => name)).toEqual(["Eastern Australia", "California", "New York"]);
  });
});

describe("the counted hours on the history page", () => {
  const { systems } = JSON.parse(readFileSync(join(ROOT, "data", "historical", "counted-by-hour.json"), "utf8")) as {
    systems: { id: string; years: number[]; averageDayGw: number[][] }[];
  };
  const section = page.slice(page.indexOf("\n## At which hours"), page.indexOf("\n## The hourly reconstruction"));
  const latest = (id: string) => systems.find((system) => system.id === id)!.averageDayGw.at(-1)!;
  const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

  it("have a panel for each grid of the yearly table that is counted by the hour", () => {
    expect([...section.matchAll(/<span class="hc-card-name">([^<]+)<\/span>/g)].map(([, name]) => name)).toEqual([
      "Great Britain", "Spain", "Poland", "Eastern Australia", "Brazil, wind", "Brazil, hydro",
    ]);
    expect(section.match(/<svg class="hc-hours"/g)).toHaveLength(6);
    expect(section).toContain("The files of five operators are added up here by the hour");
    for (const { years } of systems) expect(years.at(-1)).toBe(2025);
  });

  it("have a table with the average day of each panel", () => {
    const shown = systems.filter(({ id }) => id !== "brazil-solar");
    for (const hour of [0, 12, 23]) {
      const cells = shown.map(({ averageDayGw }) => `<td>${averageDayGw.at(-1)![hour].toFixed(2)}</td>`).join("");
      expect(section).toContain(`<tr><th scope="row">${hour}:00 to ${hour + 1}:00</th>${cells}</tr>`);
    }
  });

  it("say what they show with the figures behind them", () => {
    const aroundNoon = (id: string) => Math.round((total(latest(id).slice(10, 16)) / total(latest(id))) * 100);
    expect([aroundNoon("poland"), aroundNoon("eastern-australia"), aroundNoon("spain")]).toEqual([73, 66, 59]);
    expect(section).toContain("In Poland, eastern Australia and Spain, the six hours from 10:00 to 16:00, a quarter of the day, had 73%, 66% and 59% of the loss in 2025.");
    const britain = latest("great-britain");
    expect(Math.round((Math.min(...britain) / Math.max(...britain)) * 100)).toBe(82);
    expect(section).toContain("the quietest hour had 82% of what the busiest had");
    const dams = systems.find(({ id }) => id === "brazil-hydro")!;
    expect([dams.averageDayGw[0], dams.averageDayGw.at(-1)!].map((day) => (day[12] / day[18]).toFixed(1))).toEqual(["1.3", "5.0"]);
    expect(section).toContain("they spilled 1.3 times as much as from 18:00 to 19:00 in 2020, and 5.0 times as much in 2025");
  });

  it("name the month with the most energy, not the one with the highest average", () => {
    // On average eastern Australia turned away a little more power in November, but December has a day more.
    expect(section).toMatch(/aria-label="Eastern Australia: [^"]* The month with the largest loss in 2025: December\."/);
    expect(page).toContain("the counts of Figure 3 have Spain's most in July and Great Britain's in October.");
  });

  it("do not pass for the hourly series that is modelled", () => {
    expect(page).toContain("The first is an hourly series too, for 29 regions since January 2020, but not a count.");
  });
});

describe("the rendered history page", () => {

  it("emits front matter and exactly one H1", () => {
    expect(page.startsWith("---\n")).toBe(true);
    expect(page).toContain("title: Historical record");
    expect(page.match(/^# /gm)?.length).toBe(1);
  });

  it("says what the x-axis means before drawing either archive", () => {
    const caveat = page.indexOf("trailing 30-day window");
    const firstChart = page.indexOf('<svg class="hc-monthly"');
    expect(caveat).toBeGreaterThan(-1);
    expect(caveat).toBeLessThan(firstChart);
  });

  it("does not pass the reconstruction's rise off as a rise in what was lost", () => {
    expect(page).toContain("The hourly reconstruction: output times one rate");
    expect(page).toContain("not how much more of it was lost");
  });

  it("calls the Spanish series Spain, because its source is the Spanish zone alone", () => {
    const zones = JSON.parse(readFileSync(join(ROOT, "scripts", "backfill", "zones.json"), "utf8")).zones as { id: string; domain?: string }[];
    expect(zones.find(({ id }) => id === "spain")?.domain).toBe("10YES-REE------0");
    expect(backfill.regions.find(({ id }) => id === "iberia")?.name).toBe("Spain");
  });

  it("describes the archive's largest step with the archive's own numbers", () => {
    const at = archive.days.indexOf(archive.cutoverDay!);
    const regionsOn = (index: number) => archive.tiers.reduce((sum, tier) => sum + archive.coverage[tier][index], 0);
    const rise = Math.round((archive.totalTwh30d[at] / archive.totalTwh30d[at - 1] - 1) * 100);
    expect(page).toContain(`the line rises by ${rise}% on ${archive.cutoverDay}. Curtailment did not.`);
    expect(page).toContain(`The archive went from ${regionsOn(at - 1)} regions to ${regionsOn(at)} that day`);
    expect(page).toContain(`Coverage grew from ${regionsOn(0)} regions on the first day to ${regionsOn(archive.days.length - 1)} on ${archive.days.at(-1)}.`);
  });

  it("states the overlapping-window problem in the reader's terms", () => {
    expect(page).toContain("29 of their 30 days");
  });

  it("states the constant-region-set defence against a coverage artefact", () => {
    expect(page).toContain(`the same ${backfill.regionCount} regions in every month`);
    expect(page).toContain("can rise because coverage grew");
  });

  it("has a legend for the tiers that the coverage chart draws", () => {
    const figure = page.slice(page.indexOf("<strong>Figure 6.</strong>"), page.indexOf('<svg class="hc-coverage"'));
    const drawn = archive.tiers.filter((tier) => archive.coverage[tier].some((regions) => regions > 0));
    expect([...figure.matchAll(/<\/span>([^<]+)<\/li>/g)].map((match) => match[1])).toEqual(
      drawn.map((tier) => (tier === "untiered" ? "no tier yet" : tier)),
    );
    expect(page.match(/<svg class="hc-coverage"[\s\S]*?<\/svg>/)![0].match(/<polygon/g)).toHaveLength(drawn.length);
  });

  it("labels the archive total explicitly as a counter-example", () => {
    expect(page).toContain("counter-example");
  });

  it("does not call the reconstruction measured", () => {
    // The repo's honesty rule: never label modelled data measured. Every value
    // here is generation x a calibration rate.
    expect(page).toContain("None of it is measured curtailment");
    expect(page).not.toMatch(/measured curtailment (?:rose|grew|totalled)/i);
  });

  it("draws every figure with fuel CSS variables, never a baked hex", () => {
    const svgs = page.match(/<svg[\s\S]*?<\/svg>/g) ?? [];
    expect(svgs).toHaveLength(4 + 6 + backfill.regionCount);
    for (const svg of svgs) expect(svg).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(page).toContain("var(--fuel-wind)");
    expect(page).toContain("var(--fuel-solar)");
    expect(page).toContain("var(--fuel-hydro)");
  });

  it("names real units on every axis", () => {
    expect(page).toContain("GWh per month");
    expect(page).toContain("TWh per year");
    expect(page).toContain("regions in the archive");
  });

  it("publishes the annual figures as a table, not only as a drawing", () => {
    for (const year of backfill.years) {
      expect(page).toContain(`<th scope="row">${year}</th>`);
    }
  });

  it("gives every region panel an accessible label", () => {
    expect(page.match(/class="hc-spark"/g)?.length).toBe(backfill.regionCount);
    expect(page.match(/<svg class="hc-spark"[^>]*aria-label=/g)?.length).toBe(
      backfill.regionCount,
    );
  });

  it("links only the archive regions that still have a record", () => {
    const links = page.match(/href="\.\/region\/[^"]+"/g) ?? [];
    const canonical = backfill.regions.filter((r) => r.canonical);
    expect(links).toHaveLength(canonical.length);
    for (const region of canonical) {
      expect(page).toContain(`href="./region/${region.id}"`);
    }
  });

  it("leaves no unresolved template expression in the output", () => {
    expect(page).not.toContain("${");
    expect(page).not.toContain("undefined");
    expect(page).not.toContain("NaN");
  });

  it("ships no repo-relative links, which would 404 from the site root", () => {
    expect(page).not.toMatch(/href="\.\.\//);
  });
});
