import { pathToFileURL } from "url";
import { fetchText } from "../lib/fetch.js";
import { withFallback } from "../lib/resilient.js";
import { buildChinaRegionFromAnchor } from "../lib/chinaParse.js";
import type { RegionData } from "../lib/types.js";

const REGION_ID = "china-hainan";
/** A name of its own: production's copy under the old one is the solar row alone. */
const CACHE_NAME = "china-hainan-wind-and-solar";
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
    // Anchor store keys are per-fuel (china-hainan-solar); the id of the solar row is china-hainan.
    const solar = buildChinaRegionFromAnchor(
      "china-hainan-solar", "solar", 4, 0.01,
      `${unanchored}; Hainan solar curtailment ~0.01 TWh/yr; NEA 2024 provincial RE monitoring bulletin (99.8% PV utilisation; near-zero).`,
    );
    return {
      wind: buildChinaRegionFromAnchor("china-hainan-wind", "wind", 4, 0.35, `${unanchored}; Hainan wind curtailment ~0.35 TWh/yr in the year to September 2026.`),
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
    .catch((err) => { console.error("china-hainan loader failed", err); process.exit(1); });
}

export const buildChinaHainanData = () => run({ probe: false });
