/**
 * Calendar days in a time zone with daylight saving, for operators that number
 * the intervals of a local day (NESO settlement periods, the quarter-hours of
 * REE's I3DIA files) or publish one file per local day. Such a day has 23, 24
 * or 25 hours. For a flat UTC offset use local-days.ts.
 */

const DAY_MS = 86_400_000;
const offsetFormats = new Map<string, Intl.DateTimeFormat>();

/** How far a zone's clock is ahead of UTC at an instant, in ms (negative west of Greenwich). */
function zoneOffsetMs(utcMs: number, timeZone: string): number {
  let format = offsetFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" });
    offsetFormats.set(timeZone, format);
  }
  const name = format.formatToParts(utcMs).find((part) => part.type === "timeZoneName")?.value ?? "";
  const match = /^GMT(?:([+-])(\d{2}):(\d{2}))?$/.exec(name);
  if (!match) throw new Error(`no UTC offset for ${timeZone} (${name})`);
  if (!match[1]) return 0;
  return (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) * 60_000;
}

/**
 * The UTC instant at which a calendar day (YYYY-MM-DD) starts in a zone. Right
 * on the days the clocks change too, as long as they do not change at midnight
 * (they do not in the EU or the UK).
 */
export function zonedDayStartMs(day: string, timeZone: string): number {
  const asIfUtc = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(asIfUtc)) throw new Error(`not a calendar day: ${day}`);
  const guess = asIfUtc - zoneOffsetMs(asIfUtc, timeZone);
  return asIfUtc - zoneOffsetMs(guess, timeZone);
}

/** The calendar day (YYYY-MM-DD) in a zone at an instant. */
export function zonedDay(utcMs: number, timeZone: string): string {
  return new Date(utcMs + zoneOffsetMs(utcMs, timeZone)).toISOString().slice(0, 10);
}

/** The calendar day `days` after `day` (before it, when negative). */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}
