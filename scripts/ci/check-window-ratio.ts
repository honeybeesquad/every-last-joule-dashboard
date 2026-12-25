#!/usr/bin/env tsx
/**
 * CI gate: a live region's 30-day total must cover 27.5 to 31.5 days of its
 * own profile. See scripts/lib/window-ratio.ts for the ratio and why it
 * catches the defects it does.
 *
 * Known failures are listed in scripts/ci/golden/window-ratio-exceptions.json,
 * each with the plan item that fixes it and where it fails: `snapshot` (the
 * committed last-good file) and/or `payload` (what production serves). The
 * gate fails when
 *   - a live record fails and is not listed for that source,
 *   - a listed record passes in that source (the fix must remove the entry,
 *     so a fix proves itself and the list cannot go stale), or
 *   - in the snapshot check, a region listed for it has no checked record.
 *
 * Modes:
 *   (none)          check data/snapshots/last-good/*.json  (source "snapshot")
 *   <file.json>...  check loader output or production payloads (source
 *                   "payload"): one record, a map of records or an array.
 *                   Entries for regions absent from these files are not
 *                   checked, so a single loader's output can be checked alone:
 *                     npx tsx src/data/ireland.json.ts > /tmp/t.json
 *                     npx tsx scripts/ci/check-window-ratio.ts /tmp/t.json
 *
 * Scope is the live tiers, as in check-magnitude-golden.ts: there the total
 * and the profile come from one measured series. Modelled tiers derive both
 * from an anchor and are not checked.
 *
 * Exits 0 clean, 1 on a failure, 2 on a structural problem.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { checkWindow, extractRegionRecords, WINDOW_DAYS_MAX, WINDOW_DAYS_MIN } from "../lib/window-ratio.js";

export type Source = "snapshot" | "payload";

export interface WindowException {
  in: Source[];
  planItem: string;
  reason: string;
  daysSeen?: Record<string, number | string>;
}

// Mirrors LIVE_TIERS in check-magnitude-golden.ts and validate-snapshots.ts.
export const LIVE_TIERS = new Set([
  "T1-live-TSO",
  "T1a-live-tso",
  "T1b-live-domestic-anchored",
  "T1c-live-neighbour-anchored",
]);

const EXCEPTIONS_PATH = join(process.cwd(), "scripts", "ci", "golden", "window-ratio-exceptions.json");
const SNAP_DIR = join(process.cwd(), "data", "snapshots", "last-good");

/**
 * Compare checked records with the exception list for one source. Returns the
 * failure messages; empty means clean. A region present more than once (some
 * ride in two files) fails if any copy fails.
 */
export function evaluate(
  records: ReadonlyArray<Record<string, unknown> & { regionId: string }>,
  exceptions: Record<string, WindowException>,
  source: Source,
  { complete = source === "snapshot" }: { complete?: boolean } = {},
): string[] {
  const failing = new Map<string, string>();
  const seen = new Set<string>();
  for (const rec of records) {
    if (typeof rec.confidenceTier !== "string" || !LIVE_TIERS.has(rec.confidenceTier)) continue;
    const result = checkWindow(rec);
    if (result.status === "skip") continue;
    seen.add(rec.regionId);
    if (result.status === "out") failing.set(rec.regionId, `covers ${result.days.toFixed(2)} days`);
    if (result.status === "no-shape") failing.set(rec.regionId, `totalTWh ${result.totalTWh} with an all-zero profile`);
  }

  const failures: string[] = [];
  for (const [id, why] of failing) {
    const exception = exceptions[id];
    if (!exception?.in.includes(source)) {
      failures.push(
        `${id}: ${why} (band ${WINDOW_DAYS_MIN}–${WINDOW_DAYS_MAX}) in the ${source}, and is not a listed exception for it`,
      );
    }
  }
  for (const [id, exception] of Object.entries(exceptions)) {
    if (!exception.in.includes(source) || failing.has(id)) continue;
    if (seen.has(id)) {
      failures.push(
        `${id}: now passes in the ${source}; remove "${source}" from its exception (plan ${exception.planItem}) in this PR`,
      );
    } else if (complete) {
      // The committed snapshots are the whole set: a listed region with no
      // checked record there is gone, renamed or mistyped.
      failures.push(`${id}: listed for the ${source} but has no checked record there; remove or correct the entry`);
    }
  }
  return failures;
}

export function loadExceptions(path = EXCEPTIONS_PATH): Record<string, WindowException> {
  const parsed = JSON.parse(readFileSync(path, "utf-8")) as { exceptions?: Record<string, WindowException> };
  const exceptions = parsed.exceptions ?? {};
  for (const [id, e] of Object.entries(exceptions)) {
    const sources = Array.isArray(e.in) ? e.in : [];
    if (sources.length === 0 || !sources.every((s) => s === "snapshot" || s === "payload")) {
      throw new Error(`${id}: "in" must list "snapshot" and/or "payload"`);
    }
    if (typeof e.planItem !== "string" || typeof e.reason !== "string" || !e.reason) {
      throw new Error(`${id}: needs a planItem and a reason`);
    }
  }
  return exceptions;
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf-8"));
}

function main(argv: string[]): number {
  if (!existsSync(EXCEPTIONS_PATH)) {
    console.error(`exception list not found: ${EXCEPTIONS_PATH}`);
    return 2;
  }
  let exceptions: Record<string, WindowException>;
  try {
    exceptions = loadExceptions();
  } catch (err) {
    console.error(`window-ratio exceptions: ${(err as Error).message}`);
    return 2;
  }

  const flags = argv.filter((a) => a.startsWith("-"));
  if (flags.length > 0) {
    console.error(`unknown option(s): ${flags.join(" ")}. Pass JSON files, or nothing to check the snapshots.`);
    return 2;
  }
  const files = argv;
  const source: Source = files.length > 0 ? "payload" : "snapshot";
  const records: Array<Record<string, unknown> & { regionId: string }> = [];
  if (source === "payload") {
    for (const f of files) {
      try {
        records.push(...extractRegionRecords(readJson(f)));
      } catch (err) {
        console.error(`${f}: ${(err as Error).message}`);
        return 2;
      }
    }
  } else {
    if (!existsSync(SNAP_DIR)) {
      console.error(`snapshot directory not found: ${SNAP_DIR}`);
      return 2;
    }
    for (const f of readdirSync(SNAP_DIR).filter((n) => n.endsWith(".json")).sort()) {
      try {
        records.push(...extractRegionRecords(readJson(join(SNAP_DIR, f))));
      } catch {
        // Malformed JSON is validate-snapshots' failure to report.
      }
    }
  }

  const failures = evaluate(records, exceptions, source);
  const listed = Object.values(exceptions).filter((e) => e.in.includes(source)).length;
  if (failures.length === 0) {
    console.log(`Window ratio (${source}): clean. ${listed} listed exceptions still fail as recorded.`);
    return 0;
  }
  console.error(`Window ratio (${source}): ${failures.length} problem(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  console.error(`See scripts/lib/window-ratio.ts and scripts/ci/golden/window-ratio-exceptions.json.`);
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.argv.slice(2)));
}
