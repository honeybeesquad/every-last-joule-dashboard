/**
 * Single source of truth for resolving every region in `src/lib/regions.ts`
 * to a `ConfidenceTier` and a presentational bucket.
 *
 * Used by:
 *   - `scripts/tally-tiers.ts`              — informational tally
 *   - `scripts/ci/check-tier-coherence.ts`  — snapshot↔canonical assertion
 *   - `scripts/ci/check-tally-golden.ts`    — golden-count assertion
 *   - `scripts/ci/check-docs-drift.ts`      — docs/validation/*.md ↔ canonical
 *
 * The resolution rules mirror `src/lib/uncertainty.ts::deriveTier` but are
 * lifted out so that tooling can resolve a tier without instantiating a
 * loader. The estimated-region `profileKind` table is curated here because
 * the canonical `REGIONS` table only carries `tier`, not the loader's profile
 * shape — when an estimated region's loader changes shape (e.g., solar →
 * mixed), the entry here must be updated. The `unresolved` list surfaces any
 * estimated region that has been added to REGIONS without a profileKind so
 * the gap is loud, not silent.
 */

import { PROVINCE_RIVERS } from "../../src/data/china-hydro.json.js";
import { regionIdFor } from "../../src/lib/chinaParse.js";
import { REGIONS } from "../../src/lib/regions.js";
import { TSO_GRID_MARKERS } from "../../src/lib/tso-grid-markers.js";
import type { Region } from "../../src/lib/types.js";
import {
  deriveTier,
  type ConfidenceTier,
  type TierInputs,
} from "../../src/lib/uncertainty.js";

export type ProfileKind = NonNullable<TierInputs["profileKind"]>;

/** Presentational bucket for Figure 4. */
export type Bucket = "T1a" | "T1b" | "T1c" | "T2" | "T3";

/**
 * Per-region profileKind. For estimated (and anchored non-live) regions only;
 * live regions don't need this. Mirrors the buildTypicalXxx call inside each
 * loader, plus the per-spec kind in `src/data/statics.json.ts`.
 */
export const STATIC_PROFILE_KIND: Record<string, ProfileKind> = {
  // statics.json.ts hand-curated specs
  sichuan: "hydro-seasonal",
  "xinjiang-wind": "wind",
  "xinjiang-solar": "solar",
  // W2 China provinces — typical-shape loaders (NEA 2024 provincial RE bulletin)
  "china-shandong-wind": "wind",
  "china-shandong-solar": "solar",
  "china-guangdong": "mixed",
  "china-jiangsu-wind": "wind",
  "china-jiangsu-solar": "solar",
  "china-anhui-wind": "wind",
  "china-anhui-solar": "solar",
  "china-hunan-wind": "wind",
  "china-hunan-solar": "solar",
  "china-liaoning-wind": "wind",
  "china-liaoning-solar": "solar",
  "china-hubei-wind": "wind",
  "china-hubei-solar": "solar",
  "china-shanxi-wind": "wind",
  "china-shanxi-solar": "solar",
  "china-shaanxi-wind": "wind",
  "china-shaanxi-solar": "solar",
  "china-zhejiang": "mixed",
  "china-henan-wind": "wind",
  "china-henan-solar": "solar",
  "china-fujian": "mixed",
  "china-jiangxi": "solar",
  "china-beijing": "solar",
  "china-guizhou-solar": "solar",
  "china-chongqing-solar": "solar",
  "china-tianjin": "mixed",
  "china-hainan": "solar",
  "china-shanghai": "solar",
  // China W3 (Phase-2.7, 2026-05-03): northeast wind-corridor provinces.
  "china-hebei-wind": "wind",
  "china-hebei-solar": "solar",
  "china-heilongjiang-wind": "wind",
  "china-heilongjiang-solar": "solar",
  "china-jilin-wind": "wind",
  "china-jilin-solar": "solar",
  iceland: "hydro-seasonal",
  "hawaii-oahu": "solar",
  "hawaii-maui": "solar",
  "hawaii-island": "solar",
  // typical-shape loaders
  argentina: "wind",
  bangladesh: "solar",
  "atacama-hydro": "mixed",
  colombia: "hydro-seasonal",
  "gansu-wind": "wind",
  "gansu-solar": "solar",
  // China provincial RE curtailment splits (NEA 2024 provincial RE bulletin),
  // 6 provinces × wind+solar typical-shape loaders.
  "inner-mongolia-wind": "wind",
  "inner-mongolia-solar": "solar",
  "qinghai-wind": "wind",
  "qinghai-solar": "solar",
  "yunnan-wind": "wind",
  "yunnan-solar": "solar",
  "tibet-wind": "wind",
  "tibet-solar": "solar",
  "sichuan-wind": "wind",
  "sichuan-solar": "solar",
  "guangxi-wind": "wind",
  "guangxi-solar": "solar",
  honduras: "solar",
  "india-east": "solar",
  // India W1/W2/W3 state-SLDC loaders: declared `tier: "live"` from
  // 2026-05-02 in anticipation of an India-egress relay, but the live
  // sources are geoblocked / unparsed from the build environment so each
  // loader currently emits T3-modelled typical-shape data. Reverted to
  // `tier: "estimated"` on 2026-05-03 to make tier honesty match emitted data
  // (Sci-Data integrity); flip back to `tier: "live"` plus remove these
  // entries once each loader's live path is actually wired up.
  "india-rajasthan": "flat",  // T2 measured RRVPNL PDF event energy; not a 24h series, so not a solar archetype
  "india-gujarat": "flat",    // T2 measured NLDC REMC daily MU; daily energy only, no intraday shape claimed
  "india-karnataka": "solar",
  "india-andhra-pradesh": "solar",
  "india-tamil-nadu": "wind",
  "india-maharashtra": "flat",   // T2 measured MSLDC monthly totals; daily energy only, no intraday shape claimed
  "new-zealand-hydro": "flat",   // T2 weekly averages; no shape within a week claimed
  "india-madhya-pradesh": "solar",
  "india-telangana": "mixed",
  "india-uttar-pradesh": "solar",
  "india-punjab": "solar",
  "india-odisha": "solar",
  "india-chhattisgarh": "solar",
  "india-kerala": "mixed",
  "india-haryana": "solar",
  "india-assam": "solar",
  "india-himachal-pradesh": "solar",
  "india-uttarakhand": "solar",
  "india-rest": "solar",
  // ireland-republic / northern-ireland: live as of 82b5496 (Phase 2.6).
  // The entries below are kept as a fallback profileKind in case the
  // EirGrid/SONI DD-HH workbook wind data split ROI 58% / NI 42% per
  // the SONI/EirGrid 2024 annual constraint+curtailment anchor.
  "ireland-republic-wind":   "wind",
  "ireland-republic-solar":  "solar",
  "northern-ireland-wind":   "wind",
  "northern-ireland-solar":  "solar",
  israel: "solar",
  // All 10 Japan area loaders are live (T1a) reading direct eria_jukyu area
  // CSVs as of Phase 2 (2026-06-07). No STATIC_PROFILE_KIND entries needed.
  jordan: "solar",
  kenya: "overnight",
  "kenya-wind": "flat",
  "alberta-wind": "flat",
  "alberta-solar": "solar",
  "ontario-hydro": "flat",
  jeju: "flat",
  "south-korea-solar": "solar",
  "south-korea-wind": "flat",
  "pakistan-wind": "flat",
  "italy-hydro": "mixed",
  malaysia: "solar",
  "mexico-solar": "solar",
  "mexico-wind": "wind",
  nepal: "hydro-seasonal",
  "ningxia-wind": "wind",
  "ningxia-solar": "solar",
  "philippines-solar": "solar",
  "philippines-wind": "wind",
  quebec: "hydro-seasonal",
  "quebec-wind": "wind",
  vietnam: "solar",
  // Phase-2.7 Pattern-D Latin-America bulk-add (2026-04-27).
  // Sixteen new T3-modelled statics from
  // `data/coverage-audit/2026-04-26-latin-america.csv`. profileKind values
  // mirror the StaticSpec.kind values declared in `src/data/statics.json.ts`
  // for the same ids. All sixteen route to T3-modelled per
  // `applyUncertainty` (`solar`, `wind`, `mixed`, `hydro-seasonal` profile
  // kinds all map to T3 via deriveTier in src/lib/uncertainty.ts).
  guatemala: "solar",
  "el-salvador": "solar",
  nicaragua: "solar",
  "dominican-republic": "mixed",
  "dominican-republic-wind": "wind",
  bolivia: "solar",
  "french-guiana": "mixed",
  // buildStaticRegion turns "hydro" into "mixed": both give an even day.
  zimbabwe: "mixed",
  // Lithuania/Latvia/Malta reverted live→estimated 2026-05-11: ENTSO-E A75 produces
  // no usable curtailment rate for any of them. Production data flows via the
  // IRENA 2024 anchor in statics.json.ts, so register their profileKind here.
  malta: "solar",
  // norway-no5 reverted live→estimated 2026-06-07: Statnett not reporting to
  // ENTSO-E A75 for this bidding zone. Uses hydro-seasonal Iceland-proxy shape.
  "norway-no5": "hydro-seasonal",
  albania: "solar",
  georgia: "hydro-seasonal",
  // Peru: COES's output of the country and of twelve plants, waste unpublished.
  "peru-hydro": "hydro-seasonal",
  "peru-solar": "solar",
  "peru-wind": "wind",
  "solar-sunny": "solar",
  "solar-san-martin": "solar",
  "solar-rubi": "solar",
  "solar-clemesi": "solar",
  "solar-intipampa": "solar",
  "solar-matarani": "solar",
  "solar-majes": "solar",
  "wind-punta-lomitas": "wind",
  "wind-wayra": "wind",
  "wind-san-juan": "wind",
  "wind-tres-hermanas": "wind",
  "wind-cupisnique": "wind",
  // Grid-completeness 2026-09-20 — TSO-collected unpublished + missing-grid markers.
  "lithuania-wind": "wind",
  "lithuania-solar": "solar",
  "latvia-wind": "wind",
  "latvia-solar": "solar",
  "greece-wind": "wind",
  "greece-solar": "solar",
  "denmark-west-wind": "wind",
  "denmark-west-solar": "solar",
  "denmark-east-wind": "wind",
  "denmark-east-solar": "solar",
  "turkey-wind": "wind",
  "turkey-solar": "solar",
  "bulgaria-wind": "wind",
  "bulgaria-solar": "solar",
  "czech-republic-wind": "wind",
  "czech-republic-solar": "solar",
  "estonia-wind": "wind",
  "estonia-solar": "solar",
  "hungary-wind": "wind",
  "luxembourg-wind": "wind",
  "luxembourg-solar": "solar",
  "moldova-wind": "wind",
  "moldova-solar": "solar",
  "north-macedonia-wind": "wind",
  "serbia-wind": "wind",
  "slovakia-wind": "wind",
  "slovakia-solar": "solar",
  "slovenia-wind": "wind",
  "slovenia-solar": "solar",
  "tva-wind": "wind",
  "tva-solar": "solar",
  "fpl-wind": "wind",
  "fpl-solar": "solar",
  "fpc-wind": "wind",
  "fpc-solar": "solar",
  "tec-wind": "wind",
  "tec-solar": "solar",
  "nevp-wind": "wind",
  "nevp-solar": "solar",
  "walc-wind": "wind",
  "walc-solar": "solar",
  "swpw-wind": "wind",
  "swpw-solar": "solar",
  "duk-wind": "wind",
  "duk-solar": "solar",
  "cple-wind": "wind",
  "cple-solar": "solar",
  "cplw-wind": "wind",
  "cplw-solar": "solar",
  "lgee-wind": "wind",
  "lgee-solar": "solar",
  "iid-wind": "wind",
  "iid-solar": "solar",
  "banc-wind": "wind",
  "banc-solar": "solar",
  "ldwp-wind": "wind",
  "ldwp-solar": "solar",
  "pnm-wind": "wind",
  "pnm-solar": "solar",
  "epe-wind": "wind",
  "epe-solar": "solar",
  "aeci-wind": "wind",
  "aeci-solar": "solar",
  "sceg-wind": "wind",
  "sceg-solar": "solar",
  "pjm-wind": "wind",
  "pjm-solar": "solar",
  "bpa-wind": "wind",
  "bpa-solar": "solar",
  "pace-wind": "wind",
  "pace-solar": "solar",
  "pacw-wind": "wind",
  "pacw-solar": "solar",
  "psco-wind": "wind",
  "psco-solar": "solar",
  "azps-wind": "wind",
  "azps-solar": "solar",
  "srp-wind": "wind",
  "srp-solar": "solar",
  "ipco-wind": "wind",
  "ipco-solar": "solar",
  "tepc-wind": "wind",
  "tepc-solar": "solar",
  "soco-wind": "wind",
  "soco-solar": "solar",
  "new-zealand-wind": "wind",
  "new-zealand-solar": "solar",
  "new-zealand-geo": "flat",
  "sweden-se1-wind": "wind",
  "sweden-se1-solar": "solar",
  "sweden-se2-wind": "wind",
  "sweden-se2-solar": "solar",
  "bosnia-wind": "wind",
  "bosnia-solar": "solar",
  "montenegro-wind": "wind",
  "montenegro-solar": "solar",
  "kosovo-wind": "wind",
  "kosovo-solar": "solar",
  "puerto-rico-wind": "wind",
  "puerto-rico-solar": "solar",
  // NESO solar generation; waste unpublished (gb-solar.json.ts).
  "gb-scotland-solar": "solar",
  "gb-england-wales-solar": "solar",
  // REE REData daily generation; waste estimated for the Canaries, unpublished for
  // the Balearics (spanish-islands.json.ts).
  "canary-islands-wind": "wind",
  "canary-islands-solar": "solar",
  "balearic-islands-solar": "solar",
  yukon: "hydro-seasonal",
  reunion: "mixed",
  martinique: "mixed",
  guadeloupe: "mixed",
  corsica: "mixed",
  "india-grid-india": "solar",
  // Salto Grande's spill, half each (statics.json.ts).
  "uruguay-hydro": "mixed",
  "argentina-hydro": "mixed",
  // China's hydro by province (china-hydro.json.ts). The rows without a river of the
  // NEA's table have output only.
  ...Object.fromEntries(
    Object.entries(PROVINCE_RIVERS).map(([province, rivers]): [string, ProfileKind] => [
      regionIdFor(province, "hydro"),
      rivers.length > 0 ? "hydro-seasonal" : "flat",
    ]),
  ),
  // Grids without a waste figure.
  ...Object.fromEntries(TSO_GRID_MARKERS.map((marker) => [marker.id, marker.profileKind])),
};

export interface ResolvedRegion {
  id: string;
  name: string;
  region: Region;
  tier: ConfidenceTier;
  bucket: Bucket;
}

export interface ResolutionResult {
  resolved: ResolvedRegion[];
  unresolved: { id: string; reason: string }[];
}

/**
 * Resolve a single region to its canonical confidence tier + presentational
 * bucket.
 */
export function resolveRegion(r: Region): ResolvedRegion | { unresolvedReason: string } {
  const inputs: TierInputs = { regionTier: r.tier };

  if (r.tier === "estimated") {
    const kind = STATIC_PROFILE_KIND[r.id];
    if (!kind) {
      return {
        unresolvedReason:
          "estimated region missing entry in STATIC_PROFILE_KIND — add a row in scripts/lib/tier-resolution.ts",
      };
    }
    inputs.profileKind = kind;
  }

  const tier = deriveTier(inputs);
  let bucket: Bucket;
  if (tier === "T1a-live-tso" || tier === "T1-live-TSO") bucket = "T1a";
  else if (tier === "T1b-live-domestic-anchored") bucket = "T1b";
  else if (tier === "T1c-live-neighbour-anchored") bucket = "T1c";
  else if (tier === "T3-modelled") bucket = "T3";
  else bucket = "T2";
  return { id: r.id, name: r.name, region: r, tier, bucket };
}

/**
 * Resolve every region in REGIONS. The returned `unresolved` list is
 * loud-by-default — callers should treat any non-empty list as a hard
 * failure for golden / coherence purposes.
 */
export function resolveAll(): ResolutionResult {
  const resolved: ResolvedRegion[] = [];
  const unresolved: { id: string; reason: string }[] = [];
  for (const r of REGIONS) {
    const out = resolveRegion(r);
    if ("unresolvedReason" in out) {
      unresolved.push({ id: r.id, reason: out.unresolvedReason });
    } else {
      resolved.push(out);
    }
  }
  return { resolved, unresolved };
}

/**
 * Bucket counts. Stable key order so JSON-serialised output is comparable.
 */
export function countByBucket(resolved: ResolvedRegion[]): Record<Bucket, number> {
  const counts: Record<Bucket, number> = {
    T1a: 0,
    T1b: 0,
    T1c: 0,
    T2: 0,
    T3: 0,
  };
  for (const r of resolved) counts[r.bucket]++;
  return counts;
}
