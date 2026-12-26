#!/usr/bin/env tsx
/**
 * Evening capture of CNDC Nicaragua's current-day hourly solar generation.
 *
 * CNDC's endpoint serves only the current Nicaragua-time day, so
 * `.github/workflows/nicaragua-capture.yml` runs this between sunset and local
 * midnight, and may do so several times. The first run that finds every
 * daylight hour saves the day; the ones after it, and any run before 18:00
 * there, do nothing. It merges the day's SOLAR rows into
 * data/historical/nicaragua-cndc-solar-hourly.csv (a later capture of the same
 * hour replaces an earlier one) and writes the file only when something changed.
 *
 * Usage: nicaragua-cndc.ts [extra.csv ...]
 *   Each extra CSV (e.g. the copy on an automation branch whose PR has not
 *   merged yet) is merged in too, so a pending night is never dropped.
 *
 * Exit 1 on a fetch or parse failure. A response with no SOLAR rows (a run
 * that is answered just after local midnight) is a warning, not a failure.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { fetchJSON } from "../../src/lib/fetch.js";
import {
  type CapturedHour,
  CNDC_URL,
  completeDays,
  CSV_PATH,
  mergeCaptures,
  NI_OFFSET_HOURS,
  parseCndcSolar,
  parseCsv,
  toCsv,
} from "../../src/data/nicaragua.json.js";

/** The reading at 18:00 is the last with daylight, so from then on the day's solar can be read whole. */
const EVENING_FROM_HOUR = 18;

/** Whether today still has to be saved: it is evening in Nicaragua, and `kept` lacks one of the day's daylight hours. */
export function captureDue(now: Date, kept: CapturedHour[]): boolean {
  const local = new Date(now.getTime() + NI_OFFSET_HOURS * 3_600_000).toISOString();
  const today = local.slice(0, 10);
  return Number(local.slice(11, 13)) >= EVENING_FROM_HOUR && !completeDays(kept).days.includes(today);
}

/** Merge one CNDC response and any number of CSV texts; return the new CSV text and what was captured. */
export function captureCsv(payload: unknown, csvTexts: string[], capturedAt: string): { csv: string; day: string | null; hours: number[]; rows: number } {
  const incoming = parseCndcSolar(payload, capturedAt);
  const existing = csvTexts.filter((t) => t.trim() !== "").flatMap((t) => parseCsv(t));
  const merged = mergeCaptures(existing, incoming);
  return {
    csv: toCsv(merged),
    day: incoming[0]?.dateLocal ?? null,
    hours: incoming.map((r) => r.hourLocal),
    rows: merged.length,
  };
}

async function main(extraPaths: string[]): Promise<void> {
  const path = join(process.cwd(), CSV_PATH);
  const before = existsSync(path) ? readFileSync(path, "utf-8") : "";
  const extras = extraPaths.filter((p) => existsSync(p)).map((p) => readFileSync(p, "utf-8"));
  if (!captureDue(new Date(), [before, ...extras].flatMap((text) => parseCsv(text)))) {
    console.warn("nicaragua capture: nothing to do, because it is before 18:00 in Nicaragua or today is saved already");
    return;
  }
  const payload = await fetchJSON<unknown>(CNDC_URL, { timeoutMs: 30000, retries: 3 });
  const { csv, day, hours, rows } = captureCsv(payload, [before, ...extras], new Date().toISOString());
  if (day === null) {
    console.warn("nicaragua capture: no SOLAR rows (just after local midnight?); merging pending copies only");
  } else {
    console.warn(`nicaragua capture: ${day} hours ${Math.min(...hours)}–${Math.max(...hours)} (${hours.length} rows); file ${rows} rows`);
  }
  if (csv !== before) writeFileSync(path, csv);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main(process.argv.slice(2)).catch((err) => {
    console.error("nicaragua capture failed:", err);
    process.exit(1);
  });
}
