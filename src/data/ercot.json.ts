import { fetchFueltype, parseEiaIsoRegionPerFuel, type EIAResponse, type EiaIsoConfig } from "../lib/eia-iso.js";
import { withFallback } from "../lib/resilient.js";
import { splitRegion } from "../lib/split-region.js";
import type { RegionData } from "../lib/types.js";
import { pathToFileURL } from "url";

// The rates are the share of each fuel's output curtailed in 2025, from the
// ERCOT market monitor's State of the Market report: "roughly 4.7%" and "roughly 6%".
const ERCOT: EiaIsoConfig = {
  regionId: "ercot",
  respondent: "ERCO",
  displayName: "ERCOT",
  windRate: 0.047,
  solarRate: 0.06,
  rateSource: "2025 State of the Market report for ERCOT, Potomac Economics",
};
const ERCOT_WEST_SHARE = 0.66;
const ERCOT_EAST_SHARE = 0.34;

/**
 * Both halves of Texas from the EIA's hourly output. Throws when a fuel has no
 * rows, so that withFallback serves the last good copy: its loss would
 * otherwise read zero.
 */
export function parseErcotPerFuel(windRaw: EIAResponse, solarRaw: EIAResponse): ErcotPerFuel {
  for (const [fuel, raw] of [["wind", windRaw], ["solar", solarRaw]] as const) {
    if (raw.response.data.length === 0) throw new Error(`EIA ${ERCOT.respondent} returned no ${fuel} rows`);
  }
  const { wind, solar } = parseEiaIsoRegionPerFuel(ERCOT, windRaw, solarRaw);
  const west = "illustrative 66% West/Panhandle split";
  const east = "illustrative 34% East/Central split";
  return {
    "ercot-west-wind": splitRegion(wind, "ercot-west-wind", ERCOT_WEST_SHARE, west),
    "ercot-west-solar": splitRegion(solar, "ercot-west-solar", ERCOT_WEST_SHARE, west),
    "ercot-east-wind": splitRegion(wind, "ercot-east-wind", ERCOT_EAST_SHARE, east),
    "ercot-east-solar": splitRegion(solar, "ercot-east-solar", ERCOT_EAST_SHARE, east),
  };
}

export const run = async (): Promise<ErcotPerFuel> => {
  const apiKey = process.env.EIA_API_KEY;
  if (!apiKey) throw new Error("EIA_API_KEY not set");
  const [wind, solar] = await Promise.all([
    fetchFueltype(apiKey, ERCOT.respondent, "WND"),
    fetchFueltype(apiKey, ERCOT.respondent, "SUN"),
  ]);
  return parseErcotPerFuel(wind, solar);
};

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

/**
 * Stale-cache shape adapter for ERCOT. Pre-Phase-3b ercot.json has shape
 * {"ercot-east": RegionData, "ercot-west": RegionData} (per-zone aggregate).
 * Phase-3b consumers expect 4 per-fuel keys. Splits each zone's aggregate
 * profile by an assumed wind/solar share until cron-bot regenerates.
 */
type ErcotPerFuel = Record<
  "ercot-east-wind" | "ercot-east-solar" | "ercot-west-wind" | "ercot-west-solar",
  RegionData
>;
function adaptErcotCache(cached: unknown): ErcotPerFuel {
  if (
    cached &&
    typeof cached === "object" &&
    "ercot-east-wind" in cached
  ) {
    return cached as ErcotPerFuel;
  }
  const split = { wind: 0.7, solar: 0.3 };
  const note = " [stale-cache: aggregate split via fallback adapter]";
  const zones = cached as Record<"ercot-east" | "ercot-west", RegionData>;
  const splitZone = (
    base: RegionData,
    zoneId: "ercot-east" | "ercot-west",
  ) => {
    // Strip any aggregate fuelShare from the base when scaling to a per-fuel
    // slice — see eia-iso.ts adapter for the rationale.
    const { fuelShare: _baseFuelShare, ...baseStripped } = base;
    const make = (share: number, fuel: "wind" | "solar"): RegionData => ({
      ...baseStripped,
      regionId: `${zoneId}-${fuel}`,
      profile: base.profile.map((g) => g * share),
      latestProfile: base.latestProfile ? base.latestProfile.map((g) => g * share) : null,
      peakGW: (base.peakGW ?? 0) * share,
      totalTWh: (base.totalTWh ?? 0) * share,
      sourceNote: `${base.sourceNote ?? ""}${note}`,
    });
    return { wind: make(split.wind, "wind"), solar: make(split.solar, "solar") };
  };
  const east = splitZone(zones["ercot-east"], "ercot-east");
  const west = splitZone(zones["ercot-west"], "ercot-west");
  return {
    "ercot-east-wind": east.wind,
    "ercot-east-solar": east.solar,
    "ercot-west-wind": west.wind,
    "ercot-west-solar": west.solar,
  };
}

if (isMain) {
  withFallback<ErcotPerFuel>("ercot", run, {
    regionTier: "live-domestic-anchored" as const,
    tagLive: (r) => r,
    tagCached: adaptErcotCache,
  })
    .then((data) => {
      process.stdout.write(JSON.stringify(data));
    })
    .catch((err) => {
      console.error("ercot loader failed", err);
      process.exit(1);
    });
}