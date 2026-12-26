import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { RegionData } from "../../src/lib/types";

const LAST_GOOD = join(__dirname, "../../data/snapshots/last-good");

/** The records in the committed snapshots. A file holds one region, or several by key. */
export function snapshotRecords(): RegionData[] {
  return readdirSync(LAST_GOOD).flatMap((file) => {
    const content = JSON.parse(readFileSync(join(LAST_GOOD, file), "utf8"));
    return "regionId" in content ? [content] : Object.values<RegionData>(content);
  });
}
