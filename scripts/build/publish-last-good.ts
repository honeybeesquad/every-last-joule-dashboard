#!/usr/bin/env tsx
/**
 * Publish the fallback snapshots this build ended with at /_last-good/, so the
 * next refresh can start from them (scripts/lib/rolling-last-good.ts).
 *
 * Runs as part of `postbuild`, after `observable build`. By then the loader
 * prefetch has run every loader, and `withFallback` has rewritten the snapshot
 * of each one whose fetch succeeded. Copies data/snapshots/last-good/*.json to
 * dist/_last-good/ unchanged, with an index.json listing them.
 *
 * Never fails the build: a missing directory or a failed copy is logged and
 * the script exits 0. Without the files, the next refresh deploys the
 * committed snapshots, as before this existed.
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { INDEX_FILE, isSnapshotFileName, LAST_GOOD_PATH, type LastGoodIndex } from "../lib/rolling-last-good.js";

export function publishLastGood(root: string, now = new Date()): { published: number; note: string } {
  const source = join(root, "data", "snapshots", "last-good");
  const dist = join(root, "dist");
  if (!existsSync(dist)) return { published: 0, note: "no dist/ (did the build run?)" };
  if (!existsSync(source)) return { published: 0, note: `no ${source}` };
  const target = join(dist, LAST_GOOD_PATH);
  mkdirSync(target, { recursive: true });
  const files: string[] = [];
  for (const name of readdirSync(source).filter(isSnapshotFileName).sort()) {
    try {
      copyFileSync(join(source, name), join(target, name));
      files.push(name);
    } catch (err) {
      console.warn(`publish-last-good: skipped ${name}: ${(err as Error).message}`);
    }
  }
  const index: LastGoodIndex = { builtAt: now.toISOString(), files };
  writeFileSync(join(target, INDEX_FILE), JSON.stringify(index));
  return { published: files.length, note: `published ${files.length} snapshots to dist/${LAST_GOOD_PATH}/` };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(`publish-last-good: ${publishLastGood(process.cwd()).note}`);
  } catch (err) {
    console.warn(`publish-last-good: failed, the next refresh will use the committed snapshots: ${(err as Error).message}`);
  }
  process.exit(0);
}
