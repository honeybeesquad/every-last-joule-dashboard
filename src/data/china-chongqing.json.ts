import { pathToFileURL } from "url";
import { fetchText } from "../lib/fetch.js";
import { withFallback } from "../lib/resilient.js";
import { buildChinaRegionFromAnchor } from "../lib/chinaParse.js";
import type { RegionData } from "../lib/types.js";

const REGION_ID = "china-chongqing";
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
    const note = `${unanchored}; Chongqing mixed hydro+solar curtailment ~0.22 TWh/yr; NEA 2024 provincial RE monitoring bulletin (Yangtze basin).`;
    return {
      wind: buildChinaRegionFromAnchor("china-chongqing-wind", "wind", 5, 0.003, `${unanchored}; Chongqing wind curtailment ~0.003 TWh/yr in the year to September 2026.`),
      solar: buildChinaRegionFromAnchor("china-chongqing-solar", "solar", 5, 0.22 * 0.4, note + " — solar share (40%)"),
    };
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  withFallback<{ wind: RegionData; solar: RegionData }>(REGION_ID, () => run(), {
    regionTier: "estimated" as const,
    tagLive: r => r,
    tagCached: c => c as { wind: RegionData; solar: RegionData },
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => { console.error("china-chongqing loader failed", err); process.exit(1); });
}

export const buildChinaChongqingData = () => run({ probe: false });
