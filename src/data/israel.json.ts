/**
 * Israel — the grid operator (Noga) shows its output in a chart that is closed to
 * programs, and no figure for the lost output was found. The row shows the country's
 * yearly output (yearly-output.ts).
 */

import { pathToFileURL } from "url";
import { withFallback } from "../lib/resilient.js";
import { rowSource, stampRegionSourceProvenance } from "../lib/source-provenance.js";
import { applyUncertainty } from "../lib/uncertainty.js";
import type { RegionData } from "../lib/types.js";
import { unpublishedEmptyRegion } from "../lib/waste-status.js";

const REGION_ID = "israel";

function build(): RegionData {
  return stampRegionSourceProvenance(
    applyUncertainty(
      unpublishedEmptyRegion(REGION_ID, rowSource(REGION_ID)),
      { regionTier: "estimated", profileKind: "solar" },
    ),
  );
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  withFallback(REGION_ID, () => Promise.resolve(build()))
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => { console.error("israel loader failed", err); process.exit(1); });
}

export const buildIsraelData = () => Promise.resolve(build());
