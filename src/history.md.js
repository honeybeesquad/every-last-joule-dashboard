/**
 * Page loader for `/history` — how much was lost in earlier years: first what
 * grid operators and regulators counted, then the archives of this site.
 *
 * Why `/history` and not `/trends`. "Trend" claims a fitted direction, and the
 * defensible claim here is narrower: this is the record of what the archives
 * hold. The repo already calls these files the historical archive and the
 * rolling history (`data/historical/`, `dataset/SCHEMA.md`), so `/history`
 * matches the vocabulary a reader arrives with.
 *
 * Like `src/regions.md.js` this runs under plain `node` via Framework's `.js`
 * interpreter, its stdout is the page, and diagnostics must go to stderr
 * (`npm run ci:loader-stdout-safety`). Non-parameterised page loaders are
 * discovered by filename, so unlike `/region/<id>` this needs no `dynamicPaths`
 * entry.
 *
 * The whole page is static markup. Charts are HTML or inline SVG coloured with
 * CSS variables, so they render correctly in both light and dark
 * with no script and no `themechange` listener. Nothing here fetches anything.
 *
 * ---------------------------------------------------------------------------
 * Only counts can say how curtailment changed, so they lead the page. They come
 * from `data/historical/counted-by-year.csv`, built by
 * `scripts/research/counted-by-year.ts`. The total is drawn for the grids that
 * have a count for every year, never for a set of grids that changes.
 *
 * For five of the operators there are counts by the hour too, in
 * `data/historical/counted-by-hour.parquet`; the page reads the summary beside
 * it, `counted-by-hour.json`, built by `scripts/build_counted_by_hour.py`.
 *
 * The two archives of this site say different things, and the rest of the
 * page's structure is that distinction:
 *
 *   `curtailment_backfill.parquet` is stamped with *observation* time and
 *   aggregates into disjoint calendar months. It is output times one rate for
 *   all years, so its trend is the trend of the output.
 *
 *   `curtailment_history.parquet` is stamped with *capture* time and its
 *   `total_twh_30d` is a trailing 30-day window restated every build, so
 *   consecutive daily rows overlap by 29 days. It cannot carry a trend, and
 *   this page does not draw one from it. What it draws is coverage — a
 *   property of the capture, which is exactly what a capture timestamp can
 *   speak to — plus the summed total shown explicitly as a counter-example.
 *
 * Both archives' figures come from `data/historical/history-trends.json`, built by
 * `scripts/build_history_trends.py`, which fails rather than emits if the
 * backfill's constant-rate or all-modelled premises stop holding.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { countedTotal, groupCountedSystems, readCountedSystems } from "./lib/counted-by-year.ts";
import { parseDelimitedRows } from "./lib/csv.ts";
import { escapeHtml } from "./lib/region-docs.ts";
import {
  FUEL_CSS_VAR,
  FUEL_LABEL,
  HISTORY_FUELS,
  TIER_FILL,
  annualBarChart,
  archiveTotalChart,
  coverageChart,
  gwLabel,
  hourPanel,
  hourSpan,
  monthlyStackChart,
  sparkArea,
  twhLabel,
  yearColumns,
} from "./lib/history-charts.ts";

const REPO_ROOT = fileURLToPath(new URL("../", import.meta.url));
const GITHUB_BLOB_BASE =
  "https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main";

const payload = JSON.parse(
  readFileSync(`${REPO_ROOT}data/historical/history-trends.json`, "utf8"),
);
const { backfill, archive } = payload;

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2026-04" → "April 2026". */
function monthName(period) {
  const [year, month] = period.split("-");
  return `${MONTH_NAMES[Number(month) - 1]} ${year}`;
}

function twh(gwh, digits = 1) {
  return (gwh / 1000).toFixed(digits);
}

function percentChange(from, to) {
  const change = Math.round((to / from - 1) * 100);
  return `${change >= 0 ? "+" : ""}${change}%`;
}

/** "rises by 37%", "falls by 4%". */
function movement(from, to) {
  return `${to >= from ? "rises" : "falls"} by ${Math.abs(Math.round((to / from - 1) * 100))}%`;
}

// ---------------------------------------------------------------------------
// What grid operators and regulators counted.

const counted = readCountedSystems(readFileSync(`${REPO_ROOT}data/historical/counted-by-year.csv`, "utf8"));
const { years: countedYears, everyYear, later, hydro } = groupCountedSystems(counted);
const since = countedYears[0];
const until = countedYears[countedYears.length - 1];
const countedTotals = countedYears.map((year) => countedTotal(everyYear, year));
const totalSince = countedTotals[0];
const totalUntil = countedTotals[countedTotals.length - 1];

const NUMBER_WORDS = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const gridCount = NUMBER_WORDS[everyYear.length];
const capitalised = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const listed = (names) => names.join(", ").replace(/, ([^,]*)$/, " and $1");

const growth = (system) => system.gwh.get(until) - system.gwh.get(since);
const factor = (system) => system.gwh.get(until) / system.gwh.get(since);
const largestFirst = (measure) => everyYear.slice().sort((a, b) => measure(b) - measure(a));
const largest = largestFirst((system) => system.gwh.get(until)).slice(0, 4);
const largestShare = Math.round((countedTotal(largest, until) / totalUntil) * 100);
const [grewMost] = largestFirst(growth);
const [grewFastest] = largestFirst(factor);
const notHigher = everyYear.filter((system) => growth(system) <= 0);

const totalColumns = yearColumns({
  years: countedYears,
  values: countedTotals,
  max: Math.max(...countedTotals),
  label:
    `Column chart of the wind and solar lost on ${gridCount} grids together, in TWh a year: ` +
    `${countedYears.map((year, i) => `${year} ${twhLabel(countedTotals[i])}`).join(", ")}.`,
});

const panelMax = Math.max(...everyYear.flatMap((system) => [...system.gwh.values()]));
const countedPanels = everyYear
  .map((system) => {
    const values = countedYears.map((year) => system.gwh.get(year));
    return (
      `<li class="hc-card">` +
      `<div class="hc-card-head"><span class="hc-card-name">${escapeHtml(system.name)}</span>` +
      `<span class="hc-card-peak">× ${factor(system).toFixed(1)} since ${since}</span></div>` +
      yearColumns({
        years: countedYears,
        values,
        max: panelMax,
        labelled: [since, until],
        label: `${system.name}, TWh a year: ${countedYears.map((year, i) => `${year} ${twhLabel(values[i])}`).join(", ")}.`,
      }) +
      `</li>`
    );
  })
  .join("\n");

const countedCells = (values) => values.map((gwh) => `<td>${gwh === undefined ? "-" : twh(gwh, 2)}</td>`).join("");
const countedRow = (system) =>
  `<tr><th scope="row">${escapeHtml(system.name)}</th>${countedCells(countedYears.map((year) => system.gwh.get(year)))}</tr>`;
const countedGroup = (title, systems) =>
  `<tr class="hc-table-group"><th scope="rowgroup" colspan="${countedYears.length + 1}">${escapeHtml(title)}</th></tr>\n` +
  systems.map(countedRow).join("\n");

/** A link for every report, with the years that follow each other in it. */
function reportLinks({ sources }) {
  const reports = [];
  for (const { year, name, url } of sources) {
    const last = reports[reports.length - 1];
    if (last?.url === url && last.to === year - 1) last.to = year;
    else reports.push({ name, url, from: year, to: year });
  }
  return reports
    .map(
      ({ name, url, from, to }) =>
        `<a href="${escapeHtml(url)}" title="${escapeHtml(name)}">${from === to ? from : `${from} to ${to}`}</a>`,
    )
    .join(", ");
}
const countedSources = [...everyYear, ...later, ...hydro]
  .map(
    (system) =>
      `<div><dt>${escapeHtml(system.name)}</dt>` +
      `<dd>${escapeHtml(system.counts)} Counted by ${escapeHtml(system.countedBy)}: ${reportLinks(system)}.</dd></div>`,
  )
  .join("\n");

const china = counted.find((system) => system.id === "china");
const chinaFirst = china.sources[0];
const chinaByShare = parseDelimitedRows(readFileSync(`${REPO_ROOT}data/source-verified-floor/${until}-outside.csv`, "utf8")).filter(
  (row) => row.place === "China",
);
const chinaByShareTwh = chinaByShare.reduce((sum, row) => sum + Number(row.twh), 0);

/** TWh over all years, in the reconstruction's series and in the count of the same grid. */
function bothTotals(regionId, systemId) {
  const series = backfill.regions.find(({ id }) => id === regionId).yearlyGwh.reduce((sum, value) => sum + value, 0);
  const count = [...counted.find(({ id }) => id === systemId).gwh.values()].reduce((sum, value) => sum + value, 0);
  return { reconstructed: twh(series), counted: twh(count) };
}
const germany = bothTotals("germany", "germany");
const california = bothTotals("caiso", "california");
// The archive's id is older than its split: the source of this series is the Spanish zone alone.
const spain = bothTotals("iberia", "spain");

// ---------------------------------------------------------------------------
// At which hours, for the grids of the table that are counted by the hour.

const hourly = JSON.parse(readFileSync(`${REPO_ROOT}data/historical/counted-by-hour.json`, "utf8")).systems.flatMap((system) => {
  const grid = counted.find(({ id }) => id === system.id);
  if (!grid) return [];
  const { energy, countedBy } = grid;
  // The table above has the dams under a heading of their own. Here nothing else says that they are dams.
  const name = energy === "hydro" ? `${grid.name.split(",")[0]}, hydro` : grid.name;
  return [{ ...system, name, energy, countedBy, day: system.averageDayGw.at(-1) }];
});
const operatorCount = NUMBER_WORDS[new Set(hourly.map(({ countedBy }) => countedBy)).size];
const latestHours = hourly[0].years.at(-1);

const highestAt = (values) => values.indexOf(Math.max(...values));
const lowestAt = (values) => values.indexOf(Math.min(...values));
const sumOf = (values) => values.reduce((sum, value) => sum + value, 0);

/** "Busiest hour, 12:00 to 13:00: 0.30 GW in 2020, 2.5 GW in 2025". The hour is that of the latest year. */
function busiestHour({ years, averageDayGw, day }) {
  const peak = highestAt(day);
  const ends = [...new Set([0, years.length - 1])].map((i) => `${gwLabel(averageDayGw[i][peak])} GW in ${years[i]}`);
  return `Busiest hour, ${hourSpan(peak)}: ${ends.join(", ")}`;
}
const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
/** The month of the latest year in which the most energy was turned away. */
const peakMonth = ({ latestYearByMonthGw }) =>
  MONTH_NAMES[highestAt(latestYearByMonthGw.map((day, i) => sumOf(day) * daysInMonth(latestHours, i + 1)))];

const hourPanels = hourly
  .map((grid) => {
    const { name, energy, years, averageDayGw, latestYearByMonthGw, day } = grid;
    return (
      `<li class="hc-card">` +
      `<div class="hc-card-head"><span class="hc-card-name">${escapeHtml(name)}</span>` +
      `<span class="hc-card-peak">${name.endsWith(energy) ? "" : `${escapeHtml(capitalised(energy))}. `}${escapeHtml(busiestHour(grid))}</span></div>` +
      hourPanel({
        years,
        averageDay: averageDayGw,
        months: latestYearByMonthGw,
        label:
          `${name}: power turned away by hour of the day. ${busiestHour(grid)}. Quietest hour, ${hourSpan(lowestAt(day))}: ` +
          `${gwLabel(Math.min(...day))} GW in ${latestHours}. The month with the largest loss in ${latestHours}: ${peakMonth(grid)}.`,
      }) +
      `</li>`
    );
  })
  .join("\n");

const hourRows = Array.from(
  { length: 24 },
  (_, hour) => `<tr><th scope="row">${hourSpan(hour)}</th>${hourly.map(({ day }) => `<td>${day[hour].toFixed(2)}</td>`).join("")}</tr>`,
).join("\n");

/** The share of the latest year's loss that falls in the six hours around noon. */
const aroundNoon = ({ day }) => sumOf(day.slice(10, 16)) / sumOf(day);
const mostAroundNoon = hourly.filter((grid) => aroundNoon(grid) > 0.5).sort((a, b) => aroundNoon(b) - aroundNoon(a));
const britain = hourly.find(({ id }) => id === "great-britain");
const spanishHours = hourly.find(({ id }) => id === "spain");
const dams = hourly.find(({ id }) => id === "brazil-hydro");
/** How many times as much Brazil's dams spilled from 12:00 to 13:00 as from 18:00 to 19:00. */
const noonToEvening = (year) => {
  const day = dams.averageDayGw[dams.years.indexOf(year)];
  return (day[12] / day[18]).toFixed(1);
};

// ---------------------------------------------------------------------------
// The hourly reconstruction.

const firstYear = backfill.years[0];
const lastYear = backfill.years[backfill.years.length - 1];
const yearTotal = (index) =>
  HISTORY_FUELS.reduce((sum, fuel) => sum + backfill.yearlyGwh[fuel][index], 0);
const firstTotal = yearTotal(0);
const lastTotal = yearTotal(backfill.years.length - 1);

const bandPercent = `${Math.round(backfill.tierFraction * 100)}%`;

// ---------------------------------------------------------------------------
// Figure 4 — monthly, by fuel.

const monthlySvg = monthlyStackChart({
  months: backfill.months,
  series: backfill.monthlyGwh,
  tierFraction: backfill.tierFraction,
  title: `Monthly reconstructed curtailment by fuel, ${backfill.months[0]} to ${backfill.months[backfill.months.length - 1]}`,
  desc:
    `Stacked area chart. Across a fixed set of ${backfill.regionCount} regions, monthly curtailment rises from ` +
    `about ${Math.round(HISTORY_FUELS.reduce((s, f) => s + backfill.monthlyGwh[f][0], 0))} GWh in ` +
    `${monthName(backfill.months[0])} to a series of peaks above ` +
    `${Math.round(Math.max(...backfill.months.map((_, i) => HISTORY_FUELS.reduce((s, f) => s + backfill.monthlyGwh[f][i], 0))) / 100) * 100} GWh. ` +
    `Wind is the largest band throughout; the solar band grows the fastest. A shaded envelope shows the ±${bandPercent} tier uncertainty on the total. ` +
    `The same figures are in the annual table below.`,
});

// ---------------------------------------------------------------------------
// Figure 5 — annual, complete years only.

const annualSvg = annualBarChart({
  years: backfill.years,
  series: backfill.yearlyGwh,
  tierFraction: backfill.tierFraction,
  title: `Annual reconstructed curtailment by fuel, ${firstYear} to ${lastYear}`,
  desc:
    `Stacked bar chart of complete calendar years. The total rises from ${twh(firstTotal)} TWh in ${firstYear} ` +
    `to ${twh(lastTotal)} TWh in ${lastYear}. Whiskers show the ±${bandPercent} tier envelope. Values are tabulated below.`,
});

const annualRows = backfill.years
  .map((year, i) => {
    const cells = HISTORY_FUELS.map(
      (fuel) => `<td>${escapeHtml(twh(backfill.yearlyGwh[fuel][i], 2))}</td>`,
    ).join("");
    return `<tr><th scope="row">${year}</th>${cells}<td><strong>${escapeHtml(twh(yearTotal(i), 2))}</strong></td></tr>`;
  })
  .join("\n");

const changeRow = HISTORY_FUELS.map((fuel) => {
  const series = backfill.yearlyGwh[fuel];
  return `<td>${escapeHtml(percentChange(series[0], series[series.length - 1]))}</td>`;
}).join("");

// ---------------------------------------------------------------------------
// One small multiple per archive region.

const regionCards = backfill.regions
  .slice()
  .sort((a, b) => {
    const peak = (r) => Math.max(...r.monthlyGwh);
    return peak(b) - peak(a);
  })
  .map((region) => {
    const total = region.yearlyGwh.reduce((sum, v) => sum + v, 0);
    const first = region.yearlyGwh[0];
    const last = region.yearlyGwh[region.yearlyGwh.length - 1];
    const change = first > 0 ? percentChange(first, last) : "n/a";
    const fuels = region.fuels.map((f) => escapeHtml(FUEL_LABEL[f] ?? f)).join(" + ");
    const link = region.canonical
      ? ` <a class="hc-card-link" href="./region/${escapeHtml(region.id)}">record</a>`
      : "";
    return (
      `<li class="hc-card">` +
      `<div class="hc-card-head"><span class="hc-card-name">${escapeHtml(region.name)}</span>` +
      `<span class="hc-card-peak">${escapeHtml(Math.round(Math.max(...region.monthlyGwh)).toString())} GWh peak month</span></div>` +
      sparkArea({
        values: region.monthlyGwh,
        label: `${region.name}: monthly curtailment ${backfill.months[0]} to ${backfill.months[backfill.months.length - 1]}, peaking at ${Math.round(Math.max(...region.monthlyGwh))} GWh`,
      }) +
      `<div class="hc-card-foot"><span>${fuels}</span>` +
      `<span>${escapeHtml(twh(total, 1))} TWh total · ${escapeHtml(change)} ${firstYear}–${lastYear}</span>${link}</div>` +
      `</li>`
    );
  })
  .join("\n");

// ---------------------------------------------------------------------------
// Figures 6 and 7 — the snapshot archive.

const coverageSvg = coverageChart({
  days: archive.days,
  coverage: archive.coverage,
  cutoverDay: archive.cutoverDay,
  title: "Regions held in the rolling snapshot archive, by confidence tier",
  desc:
    `Stacked area chart over ${archive.days.length} days. Coverage rises from ` +
    `${Object.values(archive.coverage).reduce((s, v) => s + v[0], 0)} regions on ${archive.days[0]} to ` +
    `${Object.values(archive.coverage).reduce((s, v) => s + v[v.length - 1], 0)} on ${archive.days[archive.days.length - 1]}, ` +
    `with a step at ${archive.cutoverDay} where the appender changed what it was reading.`,
});

const archiveSvg = archiveTotalChart({
  days: archive.days,
  totals: archive.totalTwh30d,
  cutoverDay: archive.cutoverDay,
  title: "Summed trailing-30-day total across the snapshot archive — shown as a counter-example",
  desc:
    "Line chart with long flat runs, a large step at the capture change and smaller steps after it. They come from " +
    "how the rows were written, from new regions and from changed methods, and not from changes on any grid, which " +
    "is why this series is not presented as a trend.",
});

const eraRows = archive.eras
  .map(
    (era) =>
      `<tr><th scope="row"><code>${escapeHtml(era.captureSource)}</code></th>` +
      `<td>${escapeHtml(era.firstBuild.slice(0, 10))} – ${escapeHtml(era.lastBuild.slice(0, 10))}</td>` +
      `<td>${era.builds.toLocaleString("en-NZ")}</td>` +
      `<td>${era.distinctTotals.toLocaleString("en-NZ")}</td>` +
      `<td>${era.regionsPerBuild}</td></tr>`,
  )
  .join("\n");

const fuelLegend = HISTORY_FUELS.slice()
  .reverse()
  .map(
    (fuel) =>
      `<li class="legend-item"><span class="hc-swatch" style="background: var(${FUEL_CSS_VAR[fuel]})"></span>${escapeHtml(FUEL_LABEL[fuel])}</li>`,
  )
  .join("");

const tierLegend = archive.tiers
  .filter((tier) => archive.coverage[tier].some((regions) => regions > 0))
  .map(
    (tier) =>
      `<li class="legend-item"><span class="hc-swatch" style="background: ${TIER_FILL[tier]}"></span>${tier === "untiered" ? "no tier yet" : escapeHtml(tier)}</li>`,
  )
  .join("");

const committed = archive.eras.find((e) => e.captureSource === "committed-snapshot");
const regionsOn = (index) => Object.values(archive.coverage).reduce((sum, tier) => sum + tier[index], 0);
const cutover = archive.days.indexOf(archive.cutoverDay);

const out = `---
title: Historical record
toc: false
pager: false
---

<nav class="page-back-nav"><a href="./">← Dashboard</a> <span class="page-back-sep">·</span> <a href="./regions">All regions</a> <span class="page-back-sep">·</span> <a href="./methodology">Methodology</a></nav>

<div class="methodology-doc history-doc">

<header class="methodology-header">

<div class="methodology-eyebrow">Every Last Joule · Historical record</div>

# Lost wind and solar, year by year

<p class="methodology-deck">${capitalised(gridCount)} grids have a count of the wind and solar they turned away for every year since ${since}. Together it went from <strong>${twhLabel(totalSince)} TWh in ${since}</strong> to <strong>${twhLabel(totalUntil)} TWh in ${until}</strong>, ${(totalUntil / totalSince).toFixed(1)} times as much. Each figure is the grid operator's or the regulator's own, with its source below.</p>

</header>

<div class="methodology-callout">

**Compare a grid with itself, not with another.** Each count follows the rule of the body that made it. Germany counts what was turned down for limits in its grids. Eastern Australia, California and New York also count what the market turned down by price. The hours in which owners stop their own plants at negative prices are in none of the five European counts.

</div>

## What ${gridCount} grids counted

<figure class="hc-figure hc-figure--total">
<figcaption class="hc-figcaption"><strong>Figure 1.</strong> Wind and solar lost on ${gridCount} grids together, TWh a year.</figcaption>
${totalColumns}
</figure>

${listed(largest.map(({ name }) => name))} make up ${largestShare}% of the total for ${until}. ${grewMost.name}'s count grew by the most, ${twhLabel(growth(grewMost))} TWh. ${grewFastest.name}'s grew fastest, from ${twhLabel(grewFastest.gwh.get(since))} to ${twhLabel(grewFastest.gwh.get(until))} TWh.${notHigher.length > 0 ? ` Only ${listed(notHigher.map(({ name }) => `${name}'s`))} is no higher than in ${since}.` : ""}

<p class="hc-figcaption"><strong>Figure 2.</strong> The same ${gridCount}, each with its own count in TWh a year, all on one scale.</p>

<ol class="hc-cards hc-cards--years">
${countedPanels}
</ol>

<div class="hc-scroll">
<table class="hc-table hc-table--years">
<caption>Energy counted as lost, TWh per calendar year</caption>
<thead><tr><th scope="col">Grid</th>${countedYears.map((year) => `<th scope="col">${year}</th>`).join("")}</tr></thead>
<tbody>
${countedGroup(`Wind and solar, every year since ${since}`, everyYear)}
<tr class="hc-table-change"><th scope="row"><strong>${capitalised(gridCount)} grids together</strong></th>${countedTotals.map((gwh) => `<td><strong>${twh(gwh, 2)}</strong></td>`).join("")}</tr>
${countedGroup("Wind and solar, counted from a later year", later)}
${countedGroup("Hydro: water spilled while turbines stood idle", hydro)}
</tbody>
</table>
</div>

<p class="hc-figcaption">A dash means that no count for the whole year was found. The <a href="${GITHUB_BLOB_BASE}/data/historical/counted-by-year.csv">data file</a> has every figure with its source and page.</p>

### What is not in it

Most grids publish no amount, so this is a part of the world's loss. The largest gap is China. Its energy regulator counted <a href="${escapeHtml(chinaFirst.url)}">${twhLabel(china.gwh.get(since))} TWh of lost wind and solar in ${since}</a>, more than the ${gridCount} grids together. For ${until} it published only the share that was used. With the official output, <a href="${escapeHtml(chinaByShare[0].source_url)}">that share</a> comes to about ${Math.round(chinaByShareTwh / 10) * 10} TWh.

A count can also grow because the counting got better. In Brazil the operator's reference covers more plants each year, and its files have solar for whole years only since 2025, so solar is not in the table. What was left out for ${until}, and why, is listed with <a href="${GITHUB_BLOB_BASE}/docs/validation/annual-floor-${until}.md">the count for ${until}</a>.

### Where each count comes from

<dl class="hc-sources">
${countedSources}
</dl>

## At which hours

The files of ${operatorCount} operators are added up here by the hour, to show when power is turned away. Germany's, California's and Chile's operators publish hours too, and theirs are not added up yet.

<p class="hc-figcaption"><strong>Figure 3.</strong> Power turned away by hour of the day, in GW. Above, the average day of each year. Below, ${latestHours} month by month. Each panel has its own scale, so compare the shapes.</p>

<ul class="legend hc-legend"><li class="legend-item"><span class="hc-swatch hc-swatch--line hc-swatch--latest"></span>${latestHours}</li><li class="legend-item"><span class="hc-swatch hc-swatch--line"></span>earlier years, the older the fainter</li><li class="legend-item"><span class="hc-swatch hc-swatch--heat"></span>by month, from nothing to the most</li></ul>

<ol class="hc-cards hc-cards--hours">
${hourPanels}
</ol>

In ${listed(mostAroundNoon.map(({ name }) => (name.startsWith("Eastern") ? `e${name.slice(1)}` : name)))}, the six hours from 10:00 to 16:00, a quarter of the day, had ${listed(mostAroundNoon.map((grid) => `${Math.round(aroundNoon(grid) * 100)}%`))} of the loss in ${latestHours}. Great Britain's is all wind, and it goes on day and night: the quietest hour had ${Math.round((Math.min(...britain.day) / Math.max(...britain.day)) * 100)}% of what the busiest had. Brazil's dams have turned from one pattern to the other: from ${hourSpan(12)} they spilled ${noonToEvening(dams.years[0])} times as much as from ${hourSpan(18)} in ${dams.years[0]}, and ${noonToEvening(latestHours)} times as much in ${latestHours}.

<details class="hc-details">
<summary>The average day of ${latestHours}, hour by hour</summary>
<div class="hc-scroll">
<table class="hc-table hc-table--years">
<caption>GW turned away, average of all days in ${latestHours}</caption>
<thead><tr><th scope="col">Hour</th>${hourly.map(({ name }) => `<th scope="col">${escapeHtml(name)}</th>`).join("")}</tr></thead>
<tbody>
${hourRows}
</tbody>
</table>
</div>
</details>

<p class="hc-figcaption">Hours are on the operator's clock: market time in eastern Australia, Brasília time in Brazil. Poland's table begins in September 2024, so it has one whole year. Brazil's hydro has all of Itaipu. The <a href="${GITHUB_BLOB_BASE}/data/historical/counted-by-hour.parquet">data file</a> has every hour by region, with Brazil's solar too, and <a href="${GITHUB_BLOB_BASE}/docs/methodology/counted-by-hour.md">this page</a> says how it was made.</p>

## The hourly reconstruction: output times one rate

The dataset also has two archives of its own. The first is an hourly series too, for ${backfill.regionCount} regions since ${monthName(backfill.months[0])}, but not a count. It is each region's measured output times one rate, the same for all years. So it shows how the output of these regions changed over the months and years, and not how much more of it was lost: from ${firstYear} to ${lastYear} it ${movement(firstTotal, lastTotal)}, while the total of the counts above became ${(totalUntil / totalSince).toFixed(1)} times as large.

Its level can be close or far off. Over the ${NUMBER_WORDS[backfill.years.length]} years it has ${germany.reconstructed} TWh for Germany, where the regulator counted ${germany.counted}, and ${california.reconstructed} for California, where the grid operator counted ${california.counted}. For Spain it has ${spain.reconstructed}, where the grid operator counted ${spain.counted} as cut for the grid.

<div class="methodology-callout">

**Read the x-axis before the shape.** The two archives answer different questions, and mixing them would produce a number that looks like a finding and is not one.

The charts of this section are stamped with **observation time** - when the energy was produced - and bucket into calendar months, which do not overlap. The snapshot archive further down is stamped with **capture time**, and its headline figure is a *trailing 30-day window restated on every build*, so consecutive daily rows share 29 of their 30 days. Plotting those rows as if they were independent daily observations would be wrong, so this page does not. It uses that archive for coverage, which is a genuine property of the capture, and shows its summed total only to demonstrate why the total is not a trend.

</div>

Every value below covers **the same ${backfill.regionCount} regions in every month**, from ${monthName(backfill.months[0])} to ${monthName(backfill.months[backfill.months.length - 1])}. The live dashboard's region set has moved repeatedly - regions added, per-fuel splits, 37 flare-gas regions removed - so a global total drawn from it can rise because coverage grew. Holding the region set constant is what makes the slope below mean something.

<figure class="hc-figure">
<figcaption class="hc-figcaption"><strong>Figure 4.</strong> Monthly reconstructed curtailment by fuel, ${monthName(backfill.months[0])} – ${monthName(backfill.months[backfill.months.length - 1])}. Fixed set of ${backfill.regionCount} regions. The shaded envelope is the ±${bandPercent} published uncertainty band for tier <code>${escapeHtml(backfill.confidenceTier)}</code>.</figcaption>
<ul class="legend hc-legend">${fuelLegend}<li class="legend-item"><span class="hc-swatch hc-swatch--band"></span>±${bandPercent} tier envelope</li></ul>
<div class="hc-scroll">${monthlySvg}</div>
</figure>

The sawtooth is the season of the output, and the reason this is drawn monthly rather than daily: in the northern hemisphere wind makes the most in winter and solar in summer, and the two partly cancel in the annual total. The loss can have another season. In ${latestHours} the counts of Figure 3 have Spain's most in ${peakMonth(spanishHours)} and Great Britain's in ${peakMonth(britain)}.

<figure class="hc-figure">
<figcaption class="hc-figcaption"><strong>Figure 5.</strong> Annual totals by fuel, complete calendar years only. Whiskers are the ±${bandPercent} tier envelope on each year's total.</figcaption>
<ul class="legend hc-legend">${fuelLegend}</ul>
<div class="hc-scroll">${annualSvg}</div>
</figure>

<table class="hc-table">
<caption>Reconstructed curtailment by fuel, TWh per year. ${backfill.partialYearExcluded} is omitted: the archive stops at ${escapeHtml(backfill.lastObservation)}, so it is a part-year and not comparable.</caption>
<thead><tr><th scope="col">Year</th>${HISTORY_FUELS.map((f) => `<th scope="col">${escapeHtml(FUEL_LABEL[f])}</th>`).join("")}<th scope="col">Total</th></tr></thead>
<tbody>
${annualRows}
<tr class="hc-table-change"><th scope="row">${firstYear}–${lastYear}</th>${changeRow}<td><strong>${escapeHtml(percentChange(firstTotal, lastTotal))}</strong></td></tr>
</tbody>
</table>

### What this series is

Three constraints on every number:

**None of it is measured curtailment.** All ${backfill.hourlyRows.toLocaleString("en-NZ")} hourly rows are measured *generation* from ENTSO-E and EIA multiplied by a curtailment rate. Not every rate has a published source: the live site dropped the ones of PJM and Bonneville in December 2026 for want of one. The rate is a single constant per region and fuel across all seven years - checked at build time, not assumed. So the hourly *shape* is measured and the *level* is inferred, and month-to-month movement in these charts is movement in generation under a fixed rate, not evidence that grids became more or less willing to curtail. A doubling of the solar band means solar generation roughly doubled, with curtailment assumed to track it proportionally.

**The uncertainty band is the tier's published envelope, not an observed spread.** Output times a published rate is <code>${escapeHtml(backfill.confidenceTier)}</code> on this site, whose envelope is ±${bandPercent} of the value (<a href="${GITHUB_BLOB_BASE}/docs/methodology/uncertainty.md">methodology</a>). For the rates without a source it does not cover how far off they can be. The archive's own files still have the label of the time, <code>T1a-live-tso</code> with ±15%. The regions share one calibration method, so their errors are correlated rather than independent, and summing the bands rather than adding them in quadrature is the conservative reading. A single line here would imply a precision the reconstruction does not have.

**The region names are the archive's own vocabulary, and mostly predate the current dataset.** ${backfill.regions.length - backfill.regions.filter((r) => r.canonical).length} of the ${backfill.regionCount} ids below no longer exist as regions on the dashboard: <code>germany</code> here is the single pre-split bidding zone, where the live dataset now carries four German TSO zones split per fuel. Only the ${backfill.regions.filter((r) => r.canonical).length} that still resolve carry a link to their record.

### Per region

Each panel is scaled to its own peak, which is the only way ${backfill.regionCount} regions spanning four orders of magnitude are legible together - and is also why the panels must not be compared by eye. Each prints its own peak month for that reason. Sorted by peak.

<ol class="hc-cards">
${regionCards}
</ol>

## The snapshot archive: coverage, not curtailment

The second archive is the rolling one - ${archive.totalRows.toLocaleString("en-NZ")} rows across ${archive.totalBuilds.toLocaleString("en-NZ")} builds, one row per region per build, appended since ${archive.days[0]}. It is a record of the dashboard, not of the grid, and its most interesting content is its own growth.

<figure class="hc-figure">
<figcaption class="hc-figcaption"><strong>Figure 6.</strong> Regions held in the rolling archive on each day, by <a href="./methodology">confidence tier</a>. Capture timestamps, which is what a capture timestamp can honestly measure. Until 25 December 2026, T1a also had live output times a rate.</figcaption>
<ul class="legend hc-legend">${tierLegend}</ul>
<div class="hc-scroll">${coverageSvg}</div>
</figure>

Coverage grew from ${regionsOn(0)} regions on the first day to ${regionsOn(archive.days.length - 1)} on ${archive.days[archive.days.length - 1]}. The step at ${archive.cutoverDay} is not the dataset suddenly finding regions: it is the day the appender stopped re-reading the repository's committed fallback corpus and started reading the deployed dashboard (<a href="https://github.com/honeybeesquad/every-last-joule-dashboard/pull/787">PR #787</a>).

That change also disqualifies the archive's headline number as a time series:

<table class="hc-table">
<caption>Capture regimes in <code>curtailment_history.parquet</code>, from its own <code>capture_source</code> column.</caption>
<thead><tr><th scope="col">Capture source</th><th scope="col">Span</th><th scope="col">Builds</th><th scope="col">Distinct global totals</th><th scope="col">Regions per build (median)</th></tr></thead>
<tbody>
${eraRows}
</tbody>
</table>

${committed ? `${committed.builds.toLocaleString("en-NZ")} builds in the first era produced ${committed.distinctTotals} distinct global totals, because each append re-stamped an unchanged committed snapshot with a fresh timestamp. ` : ""}Drawn as a line, that archive looks like this:

<figure class="hc-figure">
<figcaption class="hc-figcaption"><strong>Figure 7.</strong> Summed <code>total_twh_30d</code> across the archive, by capture day. <strong>Shown as a counter-example.</strong> The flat runs are re-stamped snapshots. The large steps are new regions, changed methods, and feeds that stopped or came back. None of them is an event on a grid.</figcaption>
<div class="hc-scroll">${archiveSvg}</div>
</figure>

Read left to right the line ${movement(archive.totalTwh30d[cutover - 1], archive.totalTwh30d[cutover])} on ${archive.cutoverDay}. Curtailment did not. The archive went from ${regionsOn(cutover - 1)} regions to ${regionsOn(cutover)} that day, and the new ones brought their curtailment with them. This is the coverage artefact the constant-region-set discipline in Figure 4 exists to avoid.

## Sources and reproduction

Figures 1 and 2 and the table beside them are drawn from <a href="${GITHUB_BLOB_BASE}/data/historical/counted-by-year.csv">\`counted-by-year.csv\`</a>. <a href="${GITHUB_BLOB_BASE}/docs/methodology/counted-by-year.md">\`docs/methodology/counted-by-year.md\`</a> has the rule for what counts, and how to add it up again. Figure 3 is drawn from <a href="${GITHUB_BLOB_BASE}/data/historical/counted-by-hour.json">\`counted-by-hour.json\`</a>, a summary of the hours in <a href="${GITHUB_BLOB_BASE}/data/historical/counted-by-hour.parquet">\`counted-by-hour.parquet\`</a>.

Both archives ship with the dataset and carry a DOI - see <a href="./about">About</a>.

- <a href="${GITHUB_BLOB_BASE}/dataset/SCHEMA.md">\`dataset/SCHEMA.md\`</a> - full column definitions for both files, including the <code>capture_source</code> discontinuity.
- <a href="${GITHUB_BLOB_BASE}/docs/methodology/historical-backfill.md">\`docs/methodology/historical-backfill.md\`</a> - how the seven-year hourly reconstruction was built, per zone.
- <a href="${GITHUB_BLOB_BASE}/docs/methodology/uncertainty.md">\`docs/methodology/uncertainty.md\`</a> - the tier envelope applied above.
- <a href="${GITHUB_BLOB_BASE}/scripts/build_history_trends.py">\`scripts/build_history_trends.py\`</a> - the aggregation behind the figures on both archives. It re-checks the constant-rate and all-modelled premises on each run and fails rather than emitting a payload those claims no longer describe.

Figures 4 and 5 aggregate <code>curtailment_backfill.parquet</code> (${backfill.hourlyRows.toLocaleString("en-NZ")} hourly rows) by calendar month and year. Summing the annual totals of Figure 5 reproduces <code>per_region_annual.parquet</code>, the rollup behind the paper's Figures 2 and 5, to six decimal places.

</div>

\`\`\`js
// The site header's mode switch and menu (src/lib/site-header.ts draws it).
import { mountSiteChrome } from "./components/site-chrome.js";
const unmountSiteChrome = mountSiteChrome();
\`\`\`
`;

process.stdout.write(out);
