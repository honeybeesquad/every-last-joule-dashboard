#!/usr/bin/env tsx
/**
 * Evening capture of CNDC Nicaragua's current-day hourly solar generation.
 *
 * CNDC's endpoint serves only the current Nicaragua-time day, so
 * `.github/workflows/nicaragua-capture.yml` runs this between sunset and local
 * midnight, and may do so several times. The first run that finds every
 * daylight hour saves the day in data/historical/nicaragua-cndc-solar-hourly.csv.
 * The ones after it, and any run before 18:00 there, do nothing.
 *
 * Usage: nicaragua-cndc.ts [extra.csv ...]
 *   Each extra CSV (e.g. the copy on an automation branch whose PR has not
 *   merged yet) is merged in on every run, so a pending evening is never
 *   dropped, also when its PR could not be opened.
 *
 * Exit 1 when it is evening and the day cannot be saved whole. The hours that
 * CNDC gave are written all the same, because nobody can ask for them later.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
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

const MAX_TRIES = 6;
const RETRY_AFTER_MS = 10 * 60_000;

/** Whether today still has to be saved: it is evening in Nicaragua, and `kept` lacks one of the day's daylight hours. */
export function captureDue(now: Date, kept: CapturedHour[]): boolean {
  const local = new Date(now.getTime() + NI_OFFSET_HOURS * 3_600_000).toISOString();
  const today = local.slice(0, 10);
  return Number(local.slice(11, 13)) >= EVENING_FROM_HOUR && !completeDays(kept).days.includes(today);
}

/**
 * The CSV text with today's hours merged in and whether the day is `whole` with
 * them, or null when nothing is due. Asks again after ten minutes when CNDC is
 * down or lacks a daylight hour, without which the loader leaves the day out:
 * five times at most, or until midnight. Throws when no try gave any hour.
 */
export async function saveEvening(
  csvTexts: string[],
  ask: () => Promise<unknown>,
  { clock = () => new Date(), pause = sleep as (ms: number) => Promise<unknown> } = {},
): Promise<{ csv: string; whole: boolean } | null> {
  const kept = csvTexts.flatMap((text) => parseCsv(text));
  const now = clock();
  if (!captureDue(now, kept)) return null;
  let incoming: CapturedHour[] = [];
  for (let attempt = 1; ; attempt++) {
    let fault: unknown;
    try {
      incoming = mergeCaptures(incoming, parseCndcSolar(await ask(), now.toISOString()));
      const merged = mergeCaptures(kept, incoming);
      if (!captureDue(now, merged)) return { csv: toCsv(merged), whole: true };
      fault = `the day is not whole, CNDC gave the hours [${incoming.map((r) => r.hourLocal).join(", ")}]`;
    } catch (err) {
      fault = err;
    }
    const next = new Date(clock().getTime() + RETRY_AFTER_MS);
    if (attempt === MAX_TRIES || !captureDue(next, kept)) {
      if (incoming.length === 0) throw fault;
      console.error(`nicaragua capture: ${String(fault)}`);
      return { csv: toCsv(mergeCaptures(kept, incoming)), whole: false };
    }
    console.warn(`nicaragua capture: ${String(fault)}; trying again at ${next.toISOString()}`);
    await pause(RETRY_AFTER_MS);
  }
}

async function main(extraPaths: string[]): Promise<void> {
  const path = join(process.cwd(), CSV_PATH);
  const texts = [path, ...extraPaths].filter((p) => existsSync(p)).map((p) => readFileSync(p, "utf-8"));
  const saved = await saveEvening(texts, () => fetchJSON<unknown>(CNDC_URL, { timeoutMs: 30000, retries: 3 }));
  if (saved === null) {
    console.warn("nicaragua capture: not asked, because it is before 18:00 in Nicaragua or today is saved already");
  } else {
    console.warn(`nicaragua capture: saved ${saved.whole ? "the day" : "a part of the day"}`);
    if (!saved.whole) process.exitCode = 1;
  }
  writeFileSync(path, saved?.csv ?? toCsv(mergeCaptures(texts.flatMap((text) => parseCsv(text)), [])));
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main(process.argv.slice(2)).catch((err) => {
    console.error("nicaragua capture failed:", err);
    process.exit(1);
  });
}
