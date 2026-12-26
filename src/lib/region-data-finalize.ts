import type { Region, RegionData } from "./types.js";
import { assertCanonicalRegionData } from "./region-data-integrity.js";
import { maskSolarNight, solarSleepsAtNight } from "./solar-mask.js";
import { applyUncertainty } from "./uncertainty.js";

function isUniformProfile(profile: readonly number[]): boolean {
  if (profile.length === 0) return false;
  const first = profile[0];
  return profile.every((value) => value === first);
}

/**
 * Shared region-data finalize pipeline, factored out of the duplicated tails of
 * `src/index.md` and `src/embed/globe.md`. The two copies had already drifted:
 * embed still called the integrity check *fatally* — the exact "stuck loading"
 * crash that #224 made non-fatal for index.md. Centralising here fixes that and
 * keeps the two pages from diverging again.
 *
 * Four passes over the assembled `regionData` (mutated in place, then returned):
 *
 *   0. Canonical-shape integrity check — **non-fatal** (logs, never throws).
 *      Loaders can still be resolving at page init, so a hard throw would halt
 *      the whole dashboard. Surface for monitoring, but always render. (#224.)
 *   1. Drop regions whose file did not load. `loadDataFiles()` hands the page
 *      an empty payload for such a file, so its regions arrive here undefined
 *      or as `{}`. Every consumer already handles a region that is absent;
 *      none handles one without a profile.
 *   2. Solar-night masking — zero out sub-horizon hours for `kind: "solar"`
 *      regions. Several grid feeds (CAISO, PJM, MISO, SPP, NYISO, ERCOT, BPA)
 *      report a non-zero "solar" floor at local night; curtailment outside
 *      daylight is physically impossible for a panel. The daylight hours get
 *      what the night held, so that the hours still add up to the total. A row
 *      with the operator's own count or with solar thermal plants keeps its
 *      hours as they are: see solarSleepsAtNight.
 *   3. Defensive uncertainty back-fill — for any region a loader left without a
 *      `confidenceTier`.
 *
 * Note: the old inline copies computed `profileKind` via
 * `region.tier === "static" ? … : undefined`, but `"static"` was retired as a
 * tier in PR #88 (so the branch was unreachable) and `applyUncertainty` derives
 * the tier solely from `regionTier` (`profileKind` is unused). The dead branch
 * is dropped here with no behavioural change.
 */
export function finalizeRegionData(
  regionData: Record<string, RegionData>,
  regions: readonly Region[],
): Record<string, RegionData> {
  // 0. Integrity check — non-fatal (see #224). Before step 1, so that a record
  // that is there and unreadable is reported as malformed, not as missing.
  try {
    assertCanonicalRegionData(regionData, regions);
  } catch (err) {
    console.error("[region-data-integrity]", (err && (err as Error).message) || err);
  }

  // 1. Drop regions whose file did not load.
  for (const id of Object.keys(regionData)) {
    if (!Array.isArray(regionData[id]?.profile)) delete regionData[id];
  }

  // 2. Solar-physics correction.
  //
  // This used to key on `kind === "solar"` alone, which missed every region
  // that is not a solar row but still has a solar SHARE — the mixed regions,
  // and the split zones whose rows carry a parent's combined share. Their
  // profiles kept running through local midnight, and the hotspot list and
  // the stacked timeline both multiply an hourly total by a fuel share, so
  // they published solar curtailment in the dark. Nine regions were doing
  // it. The mask is only safe to widen where solar is the WHOLE row: a
  // mixed region's profile also carries wind and hydro, which legitimately
  // run at night, so zeroing the combined series would delete real
  // curtailment. Those are handled by masking the attribution instead —
  // see solarShareAtHour in fuel.ts.
  for (const region of regions) {
    if (region.kind !== "solar") continue;
    const data = regionData[region.id];
    if (!data?.profile) continue;
    // A uniform profile is the loader saying it has energy and no hours.
    // Zeroing local night would invent a solar day. A peaked series still
    // loses its night floor.
    if (isUniformProfile(data.profile)) continue;
    if (!solarSleepsAtNight(region, data)) continue;
    data.profile = maskSolarNight(data.profile, region.lon);
    if (Array.isArray(data.latestProfile)) {
      data.latestProfile = maskSolarNight(data.latestProfile, region.lon);
    }
    data.peakGW = Math.max(...data.profile);
  }

  // 3. Defensive uncertainty back-fill.
  for (const region of regions) {
    const d = regionData[region.id];
    if (!d) continue;
    if (d.confidenceTier) continue; // preserve tier already set by loader
    console.warn(
      `[uncertainty] late-binding tier for ${region.id} (kind=${region.kind}); loader should set this upstream`,
    );
    regionData[region.id] = applyUncertainty(d, { regionTier: region.tier });
  }

  return regionData;
}
