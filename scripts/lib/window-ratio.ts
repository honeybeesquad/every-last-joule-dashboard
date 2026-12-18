/**
 * Window ratio: how many days of data a record's 30-day total represents.
 *
 * Every loader publishes `profile`, a 24-point time-of-day average in GW, and
 * `totalTWh`, its trailing-window total. A day of the average profile is
 * `sum(profile)` GWh, so `totalTWh / (sum(profile) / 1000)` is the number of
 * days the total covers. For a 30-day window it is about 30; a calendar month
 * gives 28 to 31.
 *
 * A ratio outside that band means the total and the profile disagree: a total
 * built from fewer days than it claims (Turkey: 1, Belgium: 7), half-hours
 * counted as hours (GB: about 56), or a profile averaged over a different set
 * of rows than the total sums (Ireland: 120, AEMO, Brazil). The 2026-12-16
 * review found each of these by this ratio (STATUS.md, "Window-ratio gate",
 * 2026-12-18).
 */

/** Lower bound, in days. 27.5 lets February through with a few missing hours. */
export const WINDOW_DAYS_MIN = 27.5;
/** Upper bound, in days: a 31-day month plus a few hours. */
export const WINDOW_DAYS_MAX = 31.5;

export type WindowCheck =
  | { status: "skip"; reason: string }
  | { status: "ok"; days: number }
  | { status: "out"; days: number }
  | { status: "no-shape"; totalTWh: number };

interface ProfileRecord {
  profile?: unknown;
  totalTWh?: unknown;
  [key: string]: unknown;
}

/**
 * Check one record. `skip` when there is nothing to compare: no 24-point
 * profile, no numeric total, or a total and profile that are both zero.
 * `no-shape` when the total is above rounding but the profile is all zero.
 */
export function checkWindow(record: ProfileRecord): WindowCheck {
  const { profile, totalTWh } = record;
  if (!Array.isArray(profile) || profile.length !== 24) return { status: "skip", reason: "no 24-point profile" };
  if (typeof totalTWh !== "number" || !Number.isFinite(totalTWh)) return { status: "skip", reason: "no numeric totalTWh" };
  if (!profile.every((v) => typeof v === "number" && Number.isFinite(v))) {
    return { status: "skip", reason: "profile has a non-numeric point" };
  }
  const dailyTWh = (profile as number[]).reduce((sum, gw) => sum + gw, 0) / 1000;
  if (dailyTWh <= 0) {
    return totalTWh === 0 ? { status: "skip", reason: "total and profile both zero" } : { status: "no-shape", totalTWh };
  }
  // No allowance for rounding: loaders publish unrounded totals, and an
  // allowance would pass every small region whatever its window.
  const days = totalTWh / dailyTWh;
  if (days < WINDOW_DAYS_MIN || days > WINDOW_DAYS_MAX) return { status: "out", days };
  return { status: "ok", days };
}

/** Region records in a parsed snapshot or payload: one record, a map of records, or an array. */
export function extractRegionRecords(parsed: unknown): Array<Record<string, unknown> & { regionId: string }> {
  const isRecord = (v: unknown): v is Record<string, unknown> & { regionId: string } =>
    typeof v === "object" && v !== null && typeof (v as { regionId?: unknown }).regionId === "string";
  if (isRecord(parsed)) return [parsed];
  if (Array.isArray(parsed)) return parsed.filter(isRecord);
  if (typeof parsed === "object" && parsed !== null) return Object.values(parsed).filter(isRecord);
  return [];
}
