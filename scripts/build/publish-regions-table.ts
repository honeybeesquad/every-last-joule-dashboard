#!/usr/bin/env tsx
/**
 * Publish one table of all regions at /regions.csv.
 *
 * Runs as part of `postbuild`. By then `observable build` has put the pages'
 * data files into dist/_file/data/, so the table holds what the pages of this
 * build show. The columns are in scripts/lib/regions-table.ts and
 * dataset/SCHEMA.md.
 *
 * Never fails the build: the site works without the table. A region without a
 * record keeps its row, with blank figures, and is named in the log.
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { REGIONS } from "../../src/lib/regions.js";
import type { Region } from "../../src/lib/types.js";
import { recordsById, REGIONS_TABLE_PATH, regionsTable } from "../lib/regions-table.js";

export function publishRegionsTable(root: string, regions: readonly Region[] = REGIONS, now = new Date()): string {
  const dist = join(root, "dist");
  const dataDir = join(dist, "_file", "data");
  if (!existsSync(dataDir)) return `no ${dataDir} (did the build run?)`;
  const payloads = readdirSync(dataDir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => JSON.parse(readFileSync(join(dataDir, name), "utf8")) as unknown);
  const { csv, rows, missing } = regionsTable(recordsById(payloads), regions, now);
  writeFileSync(join(dist, REGIONS_TABLE_PATH), csv);
  const gaps = missing.length > 0 ? `; no data for ${missing.join(", ")}` : "";
  return `published ${rows} regions to dist/${REGIONS_TABLE_PATH}${gaps}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(`publish-regions-table: ${publishRegionsTable(process.cwd())}`);
  } catch (err) {
    console.warn(`publish-regions-table: failed, this build has no ${REGIONS_TABLE_PATH}: ${(err as Error).message}`);
  }
  process.exit(0);
}
