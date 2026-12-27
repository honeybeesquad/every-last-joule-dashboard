import { pathToFileURL } from "url";
import { fetchText } from "../lib/fetch.js";
import { withFallback } from "../lib/resilient.js";
import { buildChinaRegionFromAnchor } from "../lib/chinaParse.js";
import type { RegionData } from "../lib/types.js";

const REGION_ID = "china-jiangxi";
/** A name of its own: production's copy under the old one is the solar row alone. */
const CACHE_NAME = "china-jiangxi-wind-and-solar";
const SOURCE_URL = "https://ember-energy.org/";

async function run({ probe = true } = {}): Promise<{ wind: RegionData; solar: RegionData }> {
  try {
    if (probe) {
      await fetchText(SOURCE_URL, { timeoutMs: 15000, retries: 1, headers: { "user-agent": "Mozilla/5.0" } });
      throw new Error("NEA 2024 provincial RE monitoring bulletin is not an hourly machine-readable feed");
    }
    throw new Error("live probe skipped in tests");
  } catch (err) {
    const unanchored = `Typical-shape fallback, used only when data/china-anchors.json has no anchor for this region (see src/lib/regions.ts for the anchor's rate): ${(err as Error).message}`;
    const note = `${unanchored}; Jiangxi solar curtailment ~0.4 TWh/yr; NEA 2024 provincial RE monitoring bulletin (99.0% PV utilisation, 25+ GW distributed solar).`;
    // Anchor store keys are per-fuel (china-jiangxi-solar); the id of the solar row is china-jiangxi.
    const solar = buildChinaRegionFromAnchor("china-jiangxi-solar", "solar", 4, 0.4, note);
    return {
      wind: buildChinaRegionFromAnchor("china-jiangxi-wind", "wind", 4, 0.08, `${unanchored}; Jiangxi wind curtailment ~0.08 TWh/yr in the year to September 2026.`),
      solar: { ...solar, regionId: REGION_ID },
    };
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  withFallback<{ wind: RegionData; solar: RegionData }>(CACHE_NAME, () => run(), {
    regionTier: "estimated" as const,
    tagLive: r => r,
    tagCached: c => c as { wind: RegionData; solar: RegionData },
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => { console.error("china-jiangxi loader failed", err); process.exit(1); });
}

export const buildChinaJiangxiData = () => run({ probe: false });
