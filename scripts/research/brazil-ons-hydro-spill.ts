#!/usr/bin/env tsx
/**
 * Brazil's usable hydro spill (ONS "energia vertida turbinável") by month and
 * dashboard region. The files start in 2015.
 *
 * Reads the ONS files with the dashboard loader's own parser, so the
 * definition and the basin grouping are the same. Months and years are in
 * Brasília time, as the files are. Itaipu is the whole plant here; the
 * dashboard gives half to `brazil-itaipu-hydro` and half to `paraguay`.
 *
 * Writes one CSV row per region and month, and prints yearly tables in
 * Markdown for the note beside it. `plant_hours` counts the rows behind the
 * sums, one for each plant and hour. `plant_hours_missing` counts the hours
 * without a row, of plants that have rows before and after, and
 * `missed_spill_twh` is what they would hold at each plant's own average.
 *
 * Usage: npx tsx scripts/research/brazil-ons-hydro-spill.ts 2018 2026
 * Env:   ONS_OUT_DIR overrides the output directory (default docs/research).
 *        ONS_STAMP overrides the date in the file name.
 *        ONS_UNTIL (YYYY-MM-DD) is the last day to count, to make an older table again.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { parseOnsHydroCsv } from "../../src/data/brazil-hydro.json.js";

const BASE_URL =
  "https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/energia_vertida_turbinavel_ho/ENERGIA_VERTIDA_TURBINAVEL_";
const OUT_DIR = process.env.ONS_OUT_DIR ?? join(process.cwd(), "docs/research");
const STAMP = process.env.ONS_STAMP ?? "2026-12-24";
const UNTIL = process.env.ONS_UNTIL ?? "9999-12-31";
const LINES_PER_PARSE = 100_000;

const HOUR_MS = 3_600_000;

interface MonthTotal {
  spillMwh: number;
  generationMwh: number;
  plantHours: number;
}

interface PlantHours {
  region: string;
  first: number;
  last: number;
  hours: number;
  spillMwh: number;
  /** "YYYY-MM" → hours with a row. */
  months: Map<string, number>;
}

/** region → "YYYY-MM" → total. */
const totals = new Map<string, Map<string, MonthTotal>>();
/** By ONS's code. */
const plants = new Map<string, PlantHours>();

function addLines(header: string, lines: string[]): void {
  if (!lines.length) return;
  for (const [region, rows] of Object.entries(parseOnsHydroCsv([header, ...lines].join("\n")))) {
    let months = totals.get(region);
    if (!months) totals.set(region, (months = new Map()));
    for (const row of rows) {
      // Brasília's clock, as if it were UTC.
      const local = Date.parse(row.utcTimestamp) - 3 * HOUR_MS;
      const day = new Date(local).toISOString().slice(0, 10);
      if (day > UNTIL) continue;
      const month = day.slice(0, 7);
      let total = months.get(month);
      if (!total) months.set(month, (total = { spillMwh: 0, generationMwh: 0, plantHours: 0 }));
      total.spillMwh += row.spillMw;
      total.generationMwh += row.generationMw;
      total.plantHours += 1;

      let plant = plants.get(row.code);
      if (!plant) plants.set(row.code, (plant = { region, first: local, last: local, hours: 0, spillMwh: 0, months: new Map() }));
      plant.first = Math.min(plant.first, local);
      plant.last = Math.max(plant.last, local);
      plant.hours += 1;
      plant.spillMwh += row.spillMw;
      plant.months.set(month, (plant.months.get(month) ?? 0) + 1);
    }
  }
}

/** Reads one file in slices, because a year is about 190 MB. False when ONS has no such file. */
async function readFile(name: string): Promise<boolean> {
  const res = await fetch(`${BASE_URL}${name}.csv`);
  if (res.status === 404) return false;
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} for ${name}`);
  let header = "";
  let lines: string[] = [];
  for await (const line of createInterface({ input: Readable.fromWeb(res.body as never), crlfDelay: Infinity })) {
    if (!header) {
      header = line;
      continue;
    }
    lines.push(line);
    if (lines.length >= LINES_PER_PARSE) {
      addLines(header, lines);
      lines = [];
    }
  }
  addLines(header, lines);
  console.error(`${name} read`);
  return true;
}

/** The hours of a month without a row, between each plant's first row and its last, and the spill they may hide. */
function missingIn(region: string, month: string): { hours: number; spillMwh: number } {
  const start = Date.parse(`${month}-01T00:00:00Z`);
  const end = Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1);
  const missing = { hours: 0, spillMwh: 0 };
  for (const plant of plants.values()) {
    if (plant.region !== region) continue;
    const inMonth = (Math.min(end, plant.last + HOUR_MS) - Math.max(start, plant.first)) / HOUR_MS;
    const hours = Math.max(0, inMonth - (plant.months.get(month) ?? 0));
    missing.hours += hours;
    missing.spillMwh += (hours * plant.spillMwh) / plant.hours;
  }
  return missing;
}

/** The yearly file, or the monthly ones where ONS has not published it. */
async function readYear(year: number): Promise<void> {
  if (await readFile(String(year))) return;
  for (let month = 1; month <= 12; month++) {
    if (!(await readFile(`${year}_${String(month).padStart(2, "0")}`))) return;
  }
}

async function main(): Promise<void> {
  const [from, to] = [Number(process.argv[2] ?? 2018), Number(process.argv[3] ?? 2026)];
  const years = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  await Promise.all(years.map(readYear));

  const regions = [...totals.keys()];
  const sum = (region: string, year: number, of: (t: MonthTotal) => number): number =>
    [...(totals.get(region) ?? [])].reduce((s, [month, t]) => s + (month.startsWith(`${year}-`) ? of(t) : 0), 0) / 1e6;

  const twh = (mwh: number) => (mwh / 1e6).toFixed(6);
  const rows = regions.flatMap((region) =>
    [...totals.get(region)!].sort(([a], [b]) => a.localeCompare(b)).map(([month, t]) => {
      const missing = missingIn(region, month);
      return [region, month, twh(t.spillMwh), twh(t.generationMwh), t.plantHours, missing.hours, twh(missing.spillMwh)].join(",");
    }),
  );
  mkdirSync(OUT_DIR, { recursive: true });
  const path = join(OUT_DIR, `${STAMP}-brazil-ons-usable-hydro-spill.csv`);
  writeFileSync(path, ["region,month,usable_spill_twh,generation_twh,plant_hours,plant_hours_missing,missed_spill_twh", ...rows].join("\n") + "\n");
  console.error(`wrote ${rows.length} rows to ${path}`);

  for (const [title, of] of [
    ["Usable spill, TWh", (t: MonthTotal) => t.spillMwh],
    ["Generation, TWh", (t: MonthTotal) => t.generationMwh],
  ] as const) {
    console.log(`\n| ${title} | ${years.join(" | ")} |\n|---|${years.map(() => "---:").join("|")}|`);
    for (const region of regions) {
      console.log(`| \`${region}\` | ${years.map((y) => sum(region, y, of).toFixed(2)).join(" | ")} |`);
    }
    console.log(`| **Total** | ${years.map((y) => regions.reduce((s, r) => s + sum(r, y, of), 0).toFixed(2)).join(" | ")} |`);
  }
  console.log("\n| Region | Months at zero | Highest month |\n|---|---:|---|");
  for (const region of regions) {
    const months = [...totals.get(region)!];
    const [month, top] = months.reduce((best, entry) => (entry[1].spillMwh > best[1].spillMwh ? entry : best));
    console.log(`| \`${region}\` | ${months.filter(([, t]) => t.spillMwh === 0).length} of ${months.length} | ${(top.spillMwh / 1e6).toFixed(2)} TWh, ${month} |`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
