import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  FUEL_CSS_VAR,
  HISTORY_FUELS,
  annualBarChart,
  archiveTotalChart,
  coverageChart,
  esc,
  gwLabel,
  hourPanel,
  hourSpan,
  monthlyStackChart,
  niceMax,
  sparkArea,
  tickFormatter,
  ticks,
  twhLabel,
  yearColumns,
} from "../src/lib/history-charts.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const MONTHS = ["2020-01", "2020-02", "2020-03", "2021-01"];
const SERIES = {
  wind: [100, 120, 90, 140],
  solar: [10, 20, 30, 40],
  hydro: [5, 5, 5, 5],
};

describe("axis helpers", () => {
  it("rounds an axis maximum up to a readable step", () => {
    expect(niceMax(0.9)).toBe(1);
    expect(niceMax(1.4)).toBe(2);
    expect(niceMax(2.4)).toBe(2.5);
    expect(niceMax(4.9)).toBe(5);
    expect(niceMax(6100)).toBe(10000);
    expect(niceMax(0.27, [1, 1.5, 2, 3])).toBeCloseTo(0.3, 9);
    expect(niceMax(3.1, [1, 1.5, 2, 3])).toBe(10);
  });

  it("never returns a maximum below the value it is given", () => {
    for (const value of [1, 7, 42, 999, 5538.3, 57902]) {
      expect(niceMax(value)).toBeGreaterThanOrEqual(value);
    }
  });

  it("degrades to 1 rather than producing an unusable scale", () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(-3)).toBe(1);
  });

  it("spans zero to the maximum inclusive", () => {
    expect(ticks(100, 4)).toEqual([0, 25, 50, 75, 100]);
  });

  it("escapes markup-significant characters", () => {
    expect(esc(`a & b < c > d "e"`)).toBe("a &amp; b &lt; c &gt; d &quot;e&quot;");
  });
});

describe("tickFormatter", () => {
  // Each label must read back as its gridline's value. Distinct labels are not
  // enough: stopping at the first precision whose labels differed printed the
  // /history archive-total axis (0 / 12.5 / 25 / 37.5 / 50) as "0, 13, 25, 38, 50".
  const labels = (values: number[], scale = 1) => values.map(tickFormatter(values, scale));

  it("prints half-steps at one decimal across the whole axis, not rounded", () => {
    expect(labels([0, 12.5, 25, 37.5, 50])).toEqual(["0.0", "12.5", "25.0", "37.5", "50.0"]);
  });

  it("keeps whole numbers on an axis they already state exactly", () => {
    // Figures 1-3 on /history: GWh per month, TWh per year (from GWh), regions.
    expect(labels([0, 2500, 5000, 7500, 10000])).toEqual(["0", "2500", "5000", "7500", "10000"]);
    expect(labels([0, 25000, 50000, 75000, 100000], 1000)).toEqual(["0", "25", "50", "75", "100"]);
    expect(labels([0, 125, 250, 375, 500])).toEqual(["0", "125", "250", "375", "500"]);
  });

  it("chooses the precision after converting units", () => {
    // 0 / 625 / 1250 / 1875 / 2500 GWh in TWh. Distinctness alone stopped at
    // "0.0, 0.6, 1.3, 1.9, 2.5", three gridlines misstated.
    expect(labels([0, 625, 1250, 1875, 2500], 1000)).toEqual(["0.000", "0.625", "1.250", "1.875", "2.500"]);
  });

  it("states every gridline exactly on any niceMax axis that tops out at 1 or more", () => {
    for (const scale of [1, 1000]) {
      for (let exponent = 0; exponent <= 7; exponent++) {
        for (const mantissa of [1, 1.3, 2, 2.2, 2.5, 3.1, 5, 6.1, 9.9]) {
          const max = niceMax(mantissa * 10 ** exponent * scale);
          const values = ticks(max);
          labels(values, scale).forEach((label, i) => {
            expect(Math.abs(Number(label) - values[i] / scale)).toBeLessThanOrEqual((1e-9 * max) / scale);
          });
        }
      }
    }
  });

  it("does not mistake float noise in a tick value for a rounded label", () => {
    // Without a tolerance no precision would count as exact, and the
    // distinctness fallback would print this axis as "0.00, 0.07, 0.15, 0.22, 0.30".
    expect(ticks(0.3)[3]).toBe(0.22499999999999998);
    expect(labels(ticks(0.3))).toEqual(["0.000", "0.075", "0.150", "0.225", "0.300"]);
  });

  it("falls back to the fewest distinct decimals when no precision up to 3 is exact", () => {
    // 0.25 in steps of 0.0625 needs four decimals.
    expect(labels(ticks(0.25))).toEqual(["0.00", "0.06", "0.13", "0.19", "0.25"]);
  });
});

describe("yearColumns", () => {
  const columns = (labelled?: number[]) =>
    yearColumns({ years: [2020, 2021, 2022], values: [62.7, 1000, 2500], max: 5000, label: `Grid "A" & B`, labelled });
  const texts = (html: string, tag: RegExp) => [...html.matchAll(tag)].map((match) => match[1]);

  it("draws each year as its share of the maximum, so that panels can share a scale", () => {
    expect(texts(columns(), /height: ([\d.]+)%/g).map(Number)).toEqual([1.3, 20, 50]);
  });

  it("prints a value over every column and a year under it", () => {
    expect(texts(columns(), /class="hc-col-value">([^<]*)</g)).toEqual(["0.06", "1.0", "2.5"]);
    expect(texts(columns(), /<span>(\d{4})<\/span>/g)).toEqual(["2020", "2021", "2022"]);
    expect(columns()).not.toContain("hc-cols-years--ends");
  });

  it("prints only the first and the last where a panel is narrow, and keeps every value as a tooltip", () => {
    const html = columns([2020, 2022]);
    expect(texts(html, /class="hc-col-value">([^<]*)</g)).toEqual(["0.06", "", "2.5"]);
    expect(texts(html, /<span>(\d{4})<\/span>/g)).toEqual(["2020", "2022"]);
    expect(html).toContain("hc-cols-years--ends");
    expect(texts(html, /title="([^"]*)"/g)).toEqual(["2020: 0.06 TWh", "2021: 1.0 TWh", "2022: 2.5 TWh"]);
  });

  it("is one image with a label, for a reader who cannot see it", () => {
    expect(columns()).toMatch(/^<div class="hc-cols" role="img" aria-label="Grid &quot;A&quot; &amp; B">/);
  });

  it("keeps two decimals below 1 TWh, where one would leave a single digit or none", () => {
    expect([62.7, 802, 999.9, 1000, 10225.8].map(twhLabel)).toEqual(["0.06", "0.80", "1.00", "1.0", "10.2"]);
  });
});

describe("theme safety", () => {
  // The whole reason these charts are built as strings rather than drawn with
  // getFuelColor() is that the page loader runs under node, where that
  // function can only return its fallback hex. A hex literal reaching the
  // markup would freeze one palette into the page and silently break the
  // other mode.
  const charts = [
    monthlyStackChart({ months: MONTHS, series: SERIES, tierFraction: 0.15, title: "t", desc: "d" }),
    annualBarChart({ years: [2020, 2021], series: { wind: [1, 2], solar: [3, 4], hydro: [5, 6] }, tierFraction: 0.15, title: "t", desc: "d" }),
    coverageChart({ days: ["2026-04-23", "2026-05-01"], coverage: { T1a: [1, 2], T1b: [0, 1], T1c: [0, 0], T2: [0, 0], T3: [3, 4], untiered: [0, 0] }, cutoverDay: "2026-05-01", title: "t", desc: "d" }),
    archiveTotalChart({ days: ["2026-04-23", "2026-05-01"], totals: [29.1, 32.1], cutoverDay: "2026-05-01", title: "t", desc: "d" }),
    sparkArea({ values: [1, 2, 3], label: "x" }),
    yearColumns({ years: [2020, 2021], values: [1, 2], max: 2, label: "x" }),
  ];

  it("emits no hardcoded colour literals", () => {
    for (const svg of charts) {
      expect(svg).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(svg).not.toMatch(/\brgba?\(\s*\d/);
    }
  });

  it("references fuel colours through the same CSS variables as src/lib/fuel.ts", () => {
    // fuel.ts keeps FUEL_VAR module-private, so this reads it as text — the
    // same approach tests/globe-drift.test.ts uses for page sources. A rename
    // on either side fails here rather than painting a chart in the fallback
    // palette.
    const fuelSource = readFileSync(join(ROOT, "src", "lib", "fuel.ts"), "utf8");
    const block = fuelSource.match(/const FUEL_VAR[^{]*\{([^}]*)\}/);
    expect(block).not.toBeNull();
    for (const fuel of HISTORY_FUELS) {
      expect(block![1]).toContain(`"${FUEL_CSS_VAR[fuel]}"`);
      expect(block![1]).toMatch(new RegExp(`${fuel}\\s*:\\s*"${FUEL_CSS_VAR[fuel]}"`));
    }
  });
});

describe("y-axis unit label", () => {
  // The unit used to be end-anchored at the tick labels' right edge, x = 40.
  // Its left edge was then 40 minus its rendered width, and every unit here is
  // wider than that, so the viewBox clipped the front off each one: production
  // showed "MONTH" of "GWh per month" and "R YEAR" of "TWh per year". Only a
  // start anchor fixes the left edge at x whatever the font renders; the page
  // loader runs under node, which cannot measure the width.
  const cases: Array<[string, string, string]> = [
    ["monthlyStackChart", monthlyStackChart({ months: MONTHS, series: SERIES, tierFraction: 0.15, title: "t", desc: "d" }), "GWh per month"],
    ["annualBarChart", annualBarChart({ years: [2020, 2021], series: { wind: [1, 2], solar: [3, 4], hydro: [5, 6] }, tierFraction: 0.15, title: "t", desc: "d" }), "TWh per year"],
    ["coverageChart", coverageChart({ days: ["2026-04-23", "2026-05-01"], coverage: { T1a: [1, 2], T3: [3, 4] }, cutoverDay: "2026-05-01", title: "t", desc: "d" }), "regions in the archive"],
    ["archiveTotalChart", archiveTotalChart({ days: ["2026-04-23", "2026-05-01"], totals: [29.1, 32.1], cutoverDay: "2026-05-01", title: "t", desc: "d" }), "TWh / 30 d, summed"],
  ];

  it.each(cases)("%s: the unit label cannot start left of x=0", (_chart, svg, unit) => {
    const labels = [...svg.matchAll(/<text class="hc-axis-label"([^>]*)>([^<]*)<\/text>/g)];
    expect(labels).toHaveLength(1);
    const [, attrs, text] = labels[0];
    expect(text).toBe(unit);
    // No anchor attribute means SVG's default, start. End or middle puts the
    // left edge at x minus a width only the browser knows.
    expect(attrs.match(/\btext-anchor="([a-z]+)"/)?.[1] ?? "start").toBe("start");
    expect(Number(attrs.match(/\bx="(-?[\d.]+)"/)?.[1])).toBeGreaterThanOrEqual(0);
  });
});

describe("monthlyStackChart", () => {
  const svg = monthlyStackChart({
    months: MONTHS,
    series: SERIES,
    tierFraction: 0.15,
    title: "Monthly curtailment",
    desc: "A stacked area chart.",
  });

  it("is an accessible image with a title and description", () => {
    expect(svg).toContain('role="img"');
    expect(svg).toContain("<title id=\"hc-monthly-t\">Monthly curtailment</title>");
    expect(svg).toContain("A stacked area chart.");
    expect(svg).toContain('aria-labelledby="hc-monthly-t hc-monthly-d"');
  });

  it("draws one filled band per fuel", () => {
    for (const fuel of HISTORY_FUELS) {
      expect(svg).toContain(`hc-area--${fuel}`);
      expect(svg).toContain(`fill="var(${FUEL_CSS_VAR[fuel]})"`);
    }
  });

  it("draws the uncertainty envelope, so no single line implies false precision", () => {
    expect(svg).toContain('class="hc-band"');
  });

  it("labels the x-axis with years, taken from the January buckets", () => {
    expect(svg).toContain(">2020<");
    expect(svg).toContain(">2021<");
    // February and March must not each get their own year label.
    expect(svg.match(/>2020</g)?.length).toBe(1);
  });

  it("scales so the top of the envelope stays inside the plot area", () => {
    const ys = [...svg.matchAll(/,(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
  });

  it("keeps the stack in fuel order, wind on the axis", () => {
    const order = HISTORY_FUELS.map((fuel) => svg.indexOf(`hc-area--${fuel}`));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});

describe("annualBarChart", () => {
  const svg = annualBarChart({
    years: [2020, 2021, 2022],
    series: { wind: [1000, 1100, 1200], solar: [100, 200, 400], hydro: [50, 50, 50] },
    tierFraction: 0.15,
    title: "Annual",
    desc: "Bars.",
  });

  it("draws one labelled bar group per year", () => {
    expect(svg.match(/class="hc-bar hc-bar--wind"/g)?.length).toBe(3);
    expect(svg).toContain(">2020<");
    expect(svg).toContain(">2022<");
  });

  it("puts the tier envelope on every total as a whisker", () => {
    // Three per bar: the stem and two caps.
    expect(svg.match(/class="hc-whisker"/g)?.length).toBe(9);
  });

  it("prints each year's total in TWh above its bar", () => {
    expect(svg).toContain(">1.1<"); // 1000 + 100 + 50 GWh
    expect(svg).toContain(">1.6<"); // 1200 + 400 + 50 GWh
  });
});

describe("coverageChart", () => {
  const svg = coverageChart({
    days: ["2026-04-23", "2026-05-01", "2026-06-01"],
    coverage: {
      T1a: [10, 20, 30],
      T1b: [0, 0, 0],
      T1c: [0, 0, 0],
      T2: [0, 5, 5],
      T3: [100, 100, 200],
      untiered: [0, 0, 0],
    },
    cutoverDay: "2026-05-01",
    title: "Coverage",
    desc: "Coverage over time.",
  });

  it("marks the capture-regime change rather than smoothing over it", () => {
    expect(svg).toContain('class="hc-rule"');
    expect(svg).toContain("capture change");
  });

  it("omits tiers that are empty for the whole span", () => {
    // T1b and T1c are all-zero here; drawing them would put invisible,
    // clickable, screen-reader-visible polygons in the chart.
    const polygons = svg.match(/<polygon/g)?.length ?? 0;
    expect(polygons).toBe(3);
  });

  it("labels the x-axis by month", () => {
    expect(svg).toContain(">2026-05<");
    expect(svg).toContain(">2026-06<");
  });

  it("labels a month whose first day is missing under the first day it has, and no month twice", () => {
    // The archive has nothing for 1 to 4 September 2026.
    const days = ["2026-08-30", "2026-08-31", "2026-09-05", "2026-09-06", "2026-10-01"];
    const gap = coverageChart({ days, coverage: { T1a: [1, 1, 1, 1, 1] }, cutoverDay: null, title: "t", desc: "d" });
    const labels = [...gap.matchAll(/<text class="hc-tick" x="([\d.]+)"[^>]*>([^<]*)</g)].map(([, x, text]) => [Number(x), text]);
    expect(labels).toEqual([[397, "2026-09"], [748, "2026-10"]]);
  });
});

describe("archiveTotalChart", () => {
  it("draws the counter-example series with its capture-change rule", () => {
    const svg = archiveTotalChart({
      days: ["2026-08-18", "2026-08-19"],
      totals: [29.18, 32.14],
      cutoverDay: "2026-08-19",
      title: "Archive total",
      desc: "Counter-example.",
    });
    expect(svg).toContain("hc-total--archive");
    expect(svg).toContain('class="hc-rule"');
    expect(svg).toContain("Counter-example.");
  });

  it("labels the 12.5 and 37.5 gridlines as 12.5 and 37.5, not 13 and 38", () => {
    // /history's Figure 4 at 2026-09-23: the series peaks at 33.27 TWh, so the axis tops out at 50.
    const svg = archiveTotalChart({
      days: ["2026-08-18", "2026-08-19"],
      totals: [29.18, 33.27],
      cutoverDay: "2026-08-19",
      title: "t",
      desc: "d",
    });
    const yLabels = [...svg.matchAll(/<text class="hc-tick hc-tick--y"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    expect(yLabels).toEqual(["0.0", "12.5", "25.0", "37.5", "50.0"]);
  });

  it("tolerates a missing cutover without drawing a rule at index zero", () => {
    const svg = archiveTotalChart({
      days: ["2026-08-18", "2026-08-19"],
      totals: [29.18, 32.14],
      cutoverDay: null,
      title: "t",
      desc: "d",
    });
    expect(svg).not.toContain("hc-rule");
  });
});

describe("sparkArea", () => {
  it("carries its own accessible label, since the panel has its own y-scale", () => {
    const svg = sparkArea({ values: [1, 5, 2], label: "Germany: peak 5 GWh" });
    expect(svg).toContain('role="img"');
    expect(svg).toContain('aria-label="Germany: peak 5 GWh"');
  });

  it("does not divide by zero on an all-zero region", () => {
    const svg = sparkArea({ values: [0, 0, 0], label: "flat" });
    expect(svg).not.toContain("NaN");
    expect(svg).not.toContain("Infinity");
  });
});

describe("hourPanel", () => {
  /** Nothing at night, and `noon` GW from 12:00 to 13:00. */
  const day = (noon: number) => Array.from({ length: 24 }, (_, hour) => (hour === 12 ? noon : hour > 8 && hour < 17 ? noon / 4 : 0));
  const months = Array.from({ length: 12 }, (_, month) => day(month === 9 ? 4 : month === 5 ? 0 : 1));
  const svg = hourPanel({ years: [2023, 2024, 2025], averageDay: [day(0.5), day(1), day(1.4)], months, label: "Spain & co" });

  it("draws a line for each year, with the latest one apart and the older ones fainter", () => {
    const lines = [...svg.matchAll(/<polyline class="([^"]+)"(?: stroke-opacity="([\d.]+)")? points="([^"]+)"/g)];
    expect(lines.map(([, className]) => className)).toEqual(["hc-day", "hc-day", "hc-day hc-day--latest"]);
    expect(Number(lines[0][2])).toBeLessThan(Number(lines[1][2]));
    expect(lines[2][2]).toBeUndefined();
    for (const [, , , points] of lines) expect(points.split(" ")).toHaveLength(24);
  });

  it("puts the axis just above the highest year", () => {
    expect([...svg.matchAll(/<text class="hc-tick"[^>]*>([\d.]+)<\/text>/g)].map(([, text]) => text)).toEqual(["0.00", "0.75", "1.50"]);
  });

  it("colours the months by their share of the highest hour, and leaves zeros blank", () => {
    const paths = new Map([...svg.matchAll(/<path class="hc-heat" style="--step: ([\d.]+)%" d="([^"]+)"/g)].map(([, step, d]) => [Number(step), d]));
    expect([...paths.keys()]).toEqual([12.5, 25, 100]); // a quarter of 1 GW, then 1 GW, then 4 GW
    expect(paths.get(100)!.match(/M/g)).toHaveLength(1);
    // Ten months of 1 GW at noon and one of 1 GW on both sides of 4: each run of hours is one bar.
    expect(paths.get(25)!.match(/M/g)).toHaveLength(10 + 2);
    // June has nothing: its row is blank in every step.
    const rows = new Set([...paths.values()].flatMap((d) => [...d.matchAll(/M[\d.]+ ([\d.]+)h/g)].map(([, y]) => y)));
    expect(rows.size).toBe(11);
  });

  it("names the hours and months, and the values of each hour as a tooltip", () => {
    for (const text of ["0:00", "12:00", "24:00", "Jan", "Oct"]) expect(svg).toContain(`>${text}</text>`);
    expect(svg.match(/<rect class="hc-hit"/g)).toHaveLength(24);
    expect(svg).toContain("<title>12:00 to 13:00&#10;2025: 1.4 GW&#10;2024: 1.0 GW&#10;2023: 0.50 GW</title>");
    expect(svg).toContain('role="img" aria-label="Spain &amp; co"');
  });

  it("draws a grid with a single year too", () => {
    const single = hourPanel({ years: [2025], averageDay: [day(0.5)], months, label: "Poland" });
    expect(single.match(/<polyline/g)).toHaveLength(1);
    expect(single).not.toContain("NaN");
  });

  it("prints power with a second decimal below 1 GW", () => {
    expect([0.034, 0.5, 1, 6.14].map(gwLabel)).toEqual(["0.03", "0.50", "1.0", "6.1"]);
    expect(hourSpan(23)).toBe("23:00 to 24:00");
  });
});
