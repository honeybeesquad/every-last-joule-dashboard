import { pathToFileURL } from "url";
import { markerOutput } from "../lib/national-generation.js";
import { REGIONS } from "../lib/regions.js";
import { withFallback } from "../lib/resilient.js";
import { applyUncertainty } from "../lib/uncertainty.js";
import type { RegionData } from "../lib/types.js";
import { unpublishedEmptyRegion } from "../lib/waste-status.js";
import { TSO_GRID_MARKERS } from "../lib/tso-grid-markers.js";

export { TSO_GRID_MARKERS };

function run(): Record<string, RegionData> {
  const out: Record<string, RegionData> = {};
  const regions = new Map(REGIONS.map((r) => [r.id, r]));
  for (const marker of TSO_GRID_MARKERS) {
    const region = regions.get(marker.id);
    if (!region) throw new Error(`${marker.id} is not in REGIONS`);
    const annualGeneration = markerOutput(marker, region);
    out[marker.id] = applyUncertainty(
      { ...unpublishedEmptyRegion(marker.id, marker.note ?? region.source), ...(annualGeneration && { annualGeneration }) },
      { regionTier: "estimated", profileKind: marker.profileKind },
    );
  }
  return out;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback<Record<string, RegionData>>("tso-grid-markers", async () => run(), {
    regionTier: "estimated" as const,
    tagLive: (r) => r,
    tagCached: (c) => c as Record<string, RegionData>,
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("tso-grid-markers loader failed", err);
      process.exit(1);
    });
}

export const buildTsoGridMarkers = run;
