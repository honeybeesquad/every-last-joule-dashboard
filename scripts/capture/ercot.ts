#!/usr/bin/env tsx
/**
 * Keep what ERCOT's wind and solar farms made each hour, and what they could have made.
 *
 * ERCOT publishes both every hour, and each file goes away after a week
 * (src/lib/ercot-hours.ts). So `.github/workflows/ercot-capture.yml` runs this
 * every day. It merges the files into data/historical/ercot-hsl/<YYYY-MM>.csv: one
 * line per UTC hour, with the output (`gen`) and the high sustained limit (`hsl`,
 * what the plants could give) in MW as published.
 *
 * Each file has the last 48 hours, so one file per day has every hour twice. The
 * later file wins. A value that no file has stays blank, which is not zero.
 *
 * src/data/ercot.json.ts reads the table for the four rows of Texas.
 *
 * Usage: ercot.ts [folder ...]
 *   Each folder holds captures from elsewhere, such as those on an automation
 *   branch whose PR has not merged yet, so that none of them is dropped.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { ERCOT_DIR, fetchErcotHours, mergeHours, parseCsv, readFolder, toCsv, type Hours } from "../../src/lib/ercot-hours.js";

/** Merges the hours into the month files of `dir` and returns the names of those that changed. */
export function saveHours(hours: Hours, dir: string, pendingDirs: string[] = []): string[] {
  const saved = readFolder(dir);
  const pending = pendingDirs.map(readFolder);
  const names = new Set([...[...hours.keys()].map((hour) => `${hour.slice(0, 7)}.csv`), ...pending.flatMap((files) => [...files.keys()])]);
  const changed: string[] = [];
  for (const name of [...names].sort()) {
    const before = saved.get(name);
    const captures = [...pending.map((files) => files.get(name)), before].map((text) => (text ? parseCsv(text) : new Map()));
    const after = toCsv(mergeHours(...captures, new Map([...hours].filter(([hour]) => `${hour.slice(0, 7)}.csv` === name))));
    if (after === before) continue;
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), after);
    changed.push(name);
  }
  return changed;
}

async function main(pendingDirs: string[]): Promise<void> {
  const hours = await fetchErcotHours({ timeoutMs: 60_000, retries: 3 });
  const changed = saveHours(hours, ERCOT_DIR, pendingDirs);
  const all = [...hours.keys()];
  console.log(`ercot capture: ${all.length} hours from ${all[0]} to ${all.at(-1)}; changed: ${changed.join(", ") || "nothing"}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((err) => {
    console.error("ercot capture failed:", err);
    process.exit(1);
  });
}
