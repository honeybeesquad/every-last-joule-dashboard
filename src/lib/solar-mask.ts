/**
 * Solar-physics mask: zero out profile hours where the sun is below the
 * horizon for the region's longitude.
 *
 * Why this exists: several grid-operator solar feeds (CAISO, PJM, MISO,
 * SPP, NYISO, ERCOT, BPA) report non-trivial "solar" values at local
 * midnight. The most likely cause is utility-scale battery discharge
 * accounted under SUN in the EIA fuel-type breakdown. Whatever the
 * cause, solar curtailment outside daylight hours is physically zero —
 * a panel cannot be curtailed when it isn't generating.
 *
 * Approach: derive an approximate local hour from the region's longitude
 * (offsetHours = lon / 15, no DST), and clip to a fixed 06:00–19:00
 * local daylight window. This is good enough for the ±45° latitude band
 * where every labeled solar region in the dataset sits; high-latitude
 * winter would need a seasonal sunrise/sunset model.
 *
 * What the mask takes from the night goes to the daylight hours, because the
 * row's total counts it. The hours of a row must add up to its total.
 *
 * Applied as a post-processing step in src/index.md after regionData
 * is built — does not modify the source data loaders, so live and
 * snapshot fallback paths both inherit the correction automatically.
 */
import { D2R, solarDeclination } from "./globe-camera.js";
import type { Region, RegionData } from "./types.js";

/** Local hour at a longitude for a given UTC hour. Longitude/15 rather than
 *  a tz database: curtailment profiles are UTC-hour buckets, and a region's
 *  solar window tracks solar time, not civil time. */
export function localSolarHour(utcHour: number, lon: number): number {
  return (((utcHour + lon / 15) % 24) + 24) % 24;
}

/** True when the sun is down at this longitude and UTC hour.
 *
 *  Single source of truth for the daylight window. It is consumed both by
 *  maskSolarNight (which zeroes a solar region's own profile) and by
 *  solarShareAtHour in fuel.ts (which zeroes the solar SLICE of a mixed
 *  region's combined profile). Those two have to agree exactly — if they
 *  drift, a region can be lit by one rule and dark by the other, and the
 *  hotspot list will disagree with the globe about the same hour. */
export function isSolarNight(utcHour: number, lon: number): boolean {
  const localHour = localSolarHour(utcHour, lon);
  return localHour < 6 || localHour >= 19;
}

/** Rows with solar thermal plants, which run after dark from stored heat, next to panels. */
const WITH_SOLAR_THERMAL = new Set(["south-africa-solar"]);

/**
 * Whether the night rule holds for a region's solar. Not where solar thermal
 * plants are in it. Not where the operator counts what it cuts either, because
 * its hours are then the real ones: in December the sun is up before 05:00 solar
 * time in New South Wales, and Spain has solar thermal plants too.
 */
export function solarSleepsAtNight(region: Region, data?: RegionData): boolean {
  if (region.kind !== "solar") return true;
  return region.tier !== "live" && data?.wasteStatus !== "measured" && !WITH_SOLAR_THERMAL.has(region.id);
}

/** Sun altitude counted as dark. Far enough below the horizon (16 minutes or
 *  more) to absorb the equation of time, which solarAltitude ignores. */
const DARK_ALTITUDE_DEG = -4;

function solarAltitude(date: Date, lat: number, lon: number): number {
  const solarHour = date.getUTCHours() + date.getUTCMinutes() / 60 + lon / 15;
  const hourAngle = (solarHour - 12) * 15 * D2R;
  const dec = solarDeclination(date) * D2R;
  const sin =
    Math.sin(lat * D2R) * Math.sin(dec) +
    Math.cos(lat * D2R) * Math.cos(dec) * Math.cos(hourAngle);
  return Math.asin(sin) / D2R;
}

/**
 * True when the sun is down at each of these points on a given date, for a
 * loader that has the date of its rows. Give it the corners of the country, so
 * that it holds for all of it.
 */
export function sunIsDown(date: Date, points: ReadonlyArray<{ lat: number; lon: number }>): boolean {
  return points.every(({ lat, lon }) => solarAltitude(date, lat, lon) < DARK_ALTITUDE_DEG);
}

/**
 * How much sun falls on level ground at a point, from 0 (down) to 1 (overhead).
 * For a loader that knows how much solar output was lost between two times, and
 * not when in between.
 */
export function sunStrength(date: Date, { lat, lon }: { lat: number; lon: number }): number {
  return Math.max(0, Math.sin(solarAltitude(date, lat, lon) * D2R));
}

/**
 * A day with nothing at night. What the night held is shared among the daylight
 * hours in proportion, so that the day keeps its sum. A day with no daylight
 * hour of its own to share it among becomes all zeros.
 */
export function maskSolarNight(profile: readonly number[], lon: number): number[] {
  const sum = (hours: readonly number[]) => hours.reduce((total, value) => total + value, 0);
  const lit = profile.map((value, utcHour) => (isSolarNight(utcHour, lon) ? 0 : value));
  const factor = sum(profile) / sum(lit);
  return Number.isFinite(factor) ? lit.map((value) => value * factor) : lit;
}
