#!/usr/bin/env tsx
/**
 * Before a production deploy, replace committed fallback snapshots with the
 * newer ones the live build published at /_last-good/
 * (scripts/lib/rolling-last-good.ts, scripts/build/publish-last-good.ts).
 *
 *   npx tsx scripts/ci/pull-last-good.ts [--base URL] [--summary FILE]
 *
 * --base defaults to $ELJ_DASHBOARD_URL or https://everylastjoule.com.
 * Writes only into data/snapshots/last-good/, only files `decide` accepts, and
 * each one whole (temp file, then rename). Any failure leaves the committed
 * file in place. Exits 0 unless the arguments are wrong: the refresh must
 * deploy either way, and data-refresh.yml runs this with continue-on-error.
 */

import { appendFileSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import {
  committedOnlyRows,
  decide,
  INDEX_FILE,
  isSnapshotFileName,
  LAST_GOOD_PATH,
  MAX_SNAPSHOT_BYTES,
  parseIndex,
} from "../lib/rolling-last-good.js";

const REQUEST_TIMEOUT_MS = 20_000;
const CONCURRENCY = 8;
/**
 * Stop starting downloads after this, well inside the step's 5-minute limit,
 * so the summary is always written. Files not reached stay as committed.
 */
const DEADLINE_MS = 3 * 60_000;

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), headers: { "cache-control": "no-cache" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** The body as text, refused when too large, and its parse. */
async function download(get: (url: string) => Promise<string>, url: string): Promise<{ text: string; parsed: unknown }> {
  const text = await get(url);
  if (text.length > MAX_SNAPSHOT_BYTES) throw new Error(`larger than ${MAX_SNAPSHOT_BYTES} bytes`);
  return { text, parsed: JSON.parse(text) };
}

function readLocal(path: string): unknown | undefined {
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, "utf-8"));
  } catch {
    // An unreadable local file is no reason to keep it; compare as if absent.
    return undefined;
  }
}

export interface PullResult {
  taken: string[];
  /** Taken files that also got rows only the committed copy had. */
  completed: Array<{ name: string; rows: number }>;
  kept: Array<{ name: string; reason: string }>;
  note: string;
}

export async function pullLastGood(opts: {
  root: string;
  base: string;
  now?: Date;
  get?: (url: string) => Promise<string>;
  deadlineMs?: number;
}): Promise<PullResult> {
  const { root, base } = opts;
  const now = opts.now ?? new Date();
  const get = opts.get ?? fetchText;
  const dir = join(root, "data", "snapshots", "last-good");
  const loaders = new Set(
    existsSync(join(root, "src", "data"))
      ? readdirSync(join(root, "src", "data"))
          .filter((n) => n.endsWith(".json.ts"))
          .map((n) => n.slice(0, -".ts".length))
      : [],
  );
  const committed = new Set(existsSync(dir) ? readdirSync(dir).filter(isSnapshotFileName) : []);

  let index;
  try {
    index = parseIndex((await download(get, `${base}/${LAST_GOOD_PATH}/${INDEX_FILE}`)).parsed);
  } catch (err) {
    return { taken: [], completed: [], kept: [], note: `no published snapshots (${(err as Error).message}); deploying the committed ones` };
  }
  if (!index) return { taken: [], completed: [], kept: [], note: "the published index is malformed; deploying the committed ones" };

  const taken: string[] = [];
  const completed: PullResult["completed"] = [];
  const kept: Array<{ name: string; reason: string }> = [];
  const queue = [...index.files];
  const stopAt = Date.now() + (opts.deadlineMs ?? DEADLINE_MS);
  const work = async () => {
    for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
      if (Date.now() > stopAt) {
        kept.push({ name, reason: "not reached before the deadline" });
        continue;
      }
      const path = join(dir, name);
      let remote: { text: string; parsed: unknown };
      try {
        remote = await download(get, `${base}/${LAST_GOOD_PATH}/${name}`);
      } catch (err) {
        kept.push({ name, reason: `download failed: ${(err as Error).message}` });
        continue;
      }
      const local = readLocal(path);
      const decision = decide({
        name,
        remote: remote.parsed,
        local,
        knownName: committed.has(name) || loaders.has(name),
        now,
      });
      if (!decision.take) {
        kept.push({ name, reason: decision.reason });
        continue;
      }
      const rows = committedOnlyRows({ remote: remote.parsed, local, now });
      const added = Object.keys(rows).length;
      const tmp = `${path}.${process.pid}.tmp`;
      try {
        // The published bytes, unchanged, unless rows are added: what withFallback wrote in that build.
        writeFileSync(tmp, added > 0 ? JSON.stringify({ ...(remote.parsed as object), ...rows }) : remote.text);
        renameSync(tmp, path);
        taken.push(name);
        if (added > 0) completed.push({ name, rows: added });
      } catch (err) {
        rmSync(tmp, { force: true });
        kept.push({ name, reason: `write failed: ${(err as Error).message}` });
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, work));
  taken.sort();
  completed.sort((a, b) => a.name.localeCompare(b.name));
  kept.sort((a, b) => a.name.localeCompare(b.name));
  return {
    taken,
    completed,
    kept,
    note: `took ${taken.length} of ${index.files.length} snapshots published by the build of ${index.builtAt}`,
  };
}

function render(result: PullResult): string {
  const reasons = new Map<string, string[]>();
  for (const k of result.kept) reasons.set(k.reason, [...(reasons.get(k.reason) ?? []), k.name]);
  const lines = [`### Rolling last-good`, ``, result.note + "."];
  if (result.taken.length > 0) lines.push(``, `Newer than committed: ${result.taken.join(", ")}`);
  if (result.completed.length > 0) {
    const files = result.completed.map((c) => `${c.name} (${c.rows})`).join(", ");
    lines.push(``, `With rows added that only the committed copy has: ${files}`);
  }
  for (const [reason, names] of reasons) lines.push(``, `Kept committed (${reason}): ${names.join(", ")}`);
  return lines.join("\n") + "\n";
}

async function main(argv: string[]): Promise<number> {
  const opts: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i];
    const value = argv[i + 1];
    if ((key !== "--base" && key !== "--summary") || value === undefined) {
      console.error("usage: pull-last-good.ts [--base URL] [--summary FILE]");
      return 2;
    }
    opts[key.slice(2)] = value;
  }
  const base = (opts.base ?? process.env.ELJ_DASHBOARD_URL ?? "https://everylastjoule.com").replace(/\/+$/, "");
  const result = await pullLastGood({ root: process.cwd(), base });
  const text = render(result);
  console.log(text);
  if (opts.summary) appendFileSync(opts.summary, text);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err: Error) => {
      console.log(`::warning::pull-last-good: ${err.message}; deploying the committed snapshots`);
      process.exit(0);
    },
  );
}
