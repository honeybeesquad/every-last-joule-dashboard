#!/usr/bin/env tsx
/**
 * Draw the picture that a shared link shows (og:image), with this build's figure.
 *
 * Runs as part of `postbuild`, on the data files that the pages of this build
 * read, and takes the place of src/og-image.png in dist. That copy has no
 * figure, so a build that has old or missing data, or cannot draw at all, shows
 * nothing wrong. Never fails the build.
 *
 * `npm run brand:share-picture` draws src/og-image.png anew from the last local
 * build. Run it after a change of the picture's design.
 */

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { REGIONS } from "../../src/lib/regions.js";
import type { CBECIData, Region, RegionData } from "../../src/lib/types.js";
import { builtData } from "../lib/built-data.js";
import { recordsById, siteData } from "../lib/regions-table.js";
import { averageDayPct, drawSharePicture, staleShare } from "../lib/share-picture.js";

const FILE = "og-image.png";

/** More of the lost energy than this from feeds that have stopped is not "the last 30 days". Usually it is about 1%. */
const MAX_STALE_SHARE = 0.1;

const isNetwork = (payload: unknown): payload is CBECIData =>
  typeof (payload as Partial<CBECIData> | null)?.hashrateEHps === "number";

/** What would make the figure wrong. Feeds keep the picture for days, without the notices that the site has. */
function flawIn(regions: readonly Region[], regionData: Record<string, RegionData>, network?: CBECIData): string | null {
  const missing = regions.filter(({ id }) => !regionData[id]).map(({ id }) => id);
  if (missing.length > 0) return `no data for ${missing.join(", ")}`;
  if (!network || !(network.hashrateEHps > 0) || network.sourceStatus === "degraded") return "no current hashrate";
  const stale = staleShare(regionData);
  if (!(stale <= MAX_STALE_SHARE)) return `${(stale * 100).toFixed(0)}% of the lost energy is from feeds that have stopped`;
  return null;
}

export async function publishSharePicture(
  root: string,
  { withFigure = true, regions = REGIONS, now = new Date() }: { withFigure?: boolean; regions?: readonly Region[]; now?: Date } = {},
): Promise<string> {
  const payloads = builtData(root);
  if (!payloads) return `no data files in ${join(root, "dist")} (did the build run?)`;
  const regionData = siteData(recordsById(payloads), regions);
  const network = payloads.find(isNetwork);
  const flaw = withFigure ? flawIn(regions, regionData, network) : null;
  if (flaw) return `kept the picture without a figure: ${flaw}`;
  const pct = withFigure ? averageDayPct(regionData, network!) : null;
  const canvas = await drawSharePicture({ pct, date: now, regions, regionData });
  const target = join(withFigure ? "dist" : "src", FILE);
  writeFileSync(join(root, target), canvas.toBuffer("image/png"));
  return pct === null ? `drew ${target}, without a figure` : `drew ${target} with ${pct.toFixed(0)}%`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const withFigure = !process.argv.includes("--without-figure");
    console.log(`publish-share-picture: ${await publishSharePicture(process.cwd(), { withFigure })}`);
  } catch (err) {
    console.warn(`publish-share-picture: failed, shared links show the picture without a figure: ${(err as Error).message}`);
  }
  process.exit(0);
}
