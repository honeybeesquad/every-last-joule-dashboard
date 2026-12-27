import { pathToFileURL } from "url";
import { fetchText } from "../lib/fetch.js";
import { withFallback } from "../lib/resilient.js";
import { buildChinaRegionFromAnchor } from "../lib/chinaParse.js";
import type { RegionData } from "../lib/types.js";

const REGION_ID = "china-shanghai";
/** A name of its own: production's copy under the old one is the solar row alone. */
const CACHE_NAME = "china-shanghai-wind-and-solar";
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
    // Anchor store keys are per-fuel (china-shanghai-solar); the id of the solar row is china-shanghai.
    const solar = buildChinaRegionFromAnchor(
      "china-shanghai-solar", "solar", 4, 0.01,
      `${unanchored}; Shanghai solar curtailment ~0.01 TWh/yr; NEA 2024 provincial RE monitoring bulletin (100% PV utilisation; effectively zero, placeholder).`,
    );
    return {
      wind: buildChinaRegionFromAnchor("china-shanghai-wind", "wind", 4, 0.002, `${unanchored}; Shanghai wind curtailment ~0.002 TWh/yr in the year to September 2026.`),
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
    .catch((err) => { console.error("china-shanghai loader failed", err); process.exit(1); });
}

export const buildChinaShanghaiData = () => run({ probe: false });
