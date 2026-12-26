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
 * Markdown for the note beside it. `hours` counts the hours of the month for
 * which the file has any row of the region. A plant can still be missing from
 * them: a table names the plants that lack a day or more, by year. A plant with
 * no row in a year is in it if it has rows in an earlier one.
 *
 * Usage: npx tsx scripts/research/brazil-ons-hydro-spill.ts 2018 2026
 * Env:   ONS_OUT_DIR overrides the output directory (default docs/research).
 *        ONS_STAMP overrides the date in the file name.
 *        ONS_UNTIL (YYYY-MM-DD) is the last day to count, to make an older table again.
 *        OPERATOR_FILES_DIR keeps the downloads, some 190 MB for a year.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import { parseOnsHydroCsv } from "../../src/data/brazil-hydro.json.js";
import { openKept } from "../lib/kept-files.mjs";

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
  hours: Set<number>;
}

/** region → "YYYY-MM" → total. */
const totals = new Map<string, Map<string, MonthTotal>>();
/** ONS's code → the plant, and its rows by year. */
const plants = new Map<string, { region: string; name: string; rows: Map<number, number> }>();

/** The hour and the day on Brasília's clock, by ISO hour. */
const clock = new Map<string, { hour: number; day: string }>();
function brasilia(utcTimestamp: string): { hour: number; day: string } {
  let at = clock.get(utcTimestamp);
  if (!at) {
    const local = Date.parse(utcTimestamp) - 3 * HOUR_MS;
    clock.set(utcTimestamp, (at = { hour: local / HOUR_MS, day: new Date(local).toISOString().slice(0, 10) }));
  }
  return at;
}

type HydroRows = ReturnType<typeof parseOnsHydroCsv>;

function addRows(byRegion: HydroRows): void {
  for (const [region, rows] of Object.entries(byRegion)) {
    let months = totals.get(region);
    if (!months) totals.set(region, (months = new Map()));
    for (const row of rows) {
      const { hour, day } = brasilia(row.utcTimestamp);
      if (day > UNTIL) continue;
      const month = day.slice(0, 7);
      let total = months.get(month);
      if (!total) months.set(month, (total = { spillMwh: 0, generationMwh: 0, hours: new Set() }));
      total.spillMwh += row.spillMw;
      total.generationMwh += row.generationMw;
      total.hours.add(hour);

      let plant = plants.get(row.code);
      if (!plant) plants.set(row.code, (plant = { region, name: row.plant, rows: new Map() }));
      const year = Number(month.slice(0, 4));
      plant.rows.set(year, (plant.rows.get(year) ?? 0) + 1);
    }
  }
}

/** Reads one file in slices, because a year is about 190 MB. False when ONS has no such file. */
async function readFile(name: string, onRows: (rows: HydroRows) => void): Promise<boolean> {
  const body = await openKept(`${BASE_URL}${name}.csv`);
  if (!body) return false;
  let header = "";
  let lines: string[] = [];
  const parse = () => lines.length > 0 && onRows(parseOnsHydroCsv([header, ...lines].join("\n")));
  for await (const line of createInterface({ input: Readable.fromWeb(body as never), crlfDelay: Infinity })) {
    if (!header) {
      header = line;
      continue;
    }
    lines.push(line);
    if (lines.length >= LINES_PER_PARSE) {
      parse();
      lines = [];
    }
  }
  parse();
  console.error(`${name} read`);
  return true;
}

/** The yearly file, or the monthly ones where ONS has not published it. */
export async function readYear(year: number, onRows: (rows: HydroRows) => void): Promise<void> {
  if (await readFile(String(year), onRows)) return;
  for (let month = 1; month <= 12; month++) {
    if (!(await readFile(`${year}_${String(month).padStart(2, "0")}`, onRows))) return;
  }
}

async function main(): Promise<void> {
  const [from, to] = [Number(process.argv[2] ?? 2018), Number(process.argv[3] ?? 2026)];
  const years = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  // Three at a time. With more, a download waits so long for the parser that the server closes it.
  const queue = [...years];
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let year = queue.shift(); year !== undefined; year = queue.shift()) await readYear(year, addRows);
    }),
  );

  const regions = [...totals.keys()];
  const sum = (region: string, year: number, of: (t: MonthTotal) => number): number =>
    [...(totals.get(region) ?? [])].reduce((s, [month, t]) => s + (month.startsWith(`${year}-`) ? of(t) : 0), 0) / 1e6;

  const rows = regions.flatMap((region) =>
    [...totals.get(region)!].sort(([a], [b]) => a.localeCompare(b)).map(([month, t]) =>
      [region, month, (t.spillMwh / 1e6).toFixed(6), (t.generationMwh / 1e6).toFixed(6), t.hours.size].join(","),
    ),
  );
  mkdirSync(OUT_DIR, { recursive: true });
  const path = join(OUT_DIR, `${STAMP}-brazil-ons-usable-hydro-spill.csv`);
  writeFileSync(path, ["region,month,usable_spill_twh,generation_twh,hours", ...rows].join("\n") + "\n");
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
  console.log("\n| Year | Region | Plant | Days without a row |\n|---|---|---|---:|");
  for (const year of years) {
    const end = Math.min(Date.UTC(year + 1, 0, 1), Date.parse(`${UNTIL}T00:00:00Z`) + 24 * HOUR_MS);
    for (const { region, name, rows } of plants.values()) {
      const days = ((end - Date.UTC(year, 0, 1)) / HOUR_MS - (rows.get(year) ?? 0)) / 24;
      const known = [...rows.keys()].some((y) => y <= year);
      if (known && days >= 1) console.log(`| ${year} | \`${region}\` | ${name} | ${Math.round(days)} |`);
    }
  }
  console.log("\n| Region | Months at zero | Highest month |\n|---|---:|---|");
  for (const region of regions) {
    const months = [...totals.get(region)!];
    const [month, top] = months.reduce((best, entry) => (entry[1].spillMwh > best[1].spillMwh ? entry : best));
    console.log(`| \`${region}\` | ${months.filter(([, t]) => t.spillMwh === 0).length} of ${months.length} | ${(top.spillMwh / 1e6).toFixed(2)} TWh, ${month} |`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
