/**
 * Calendar days and months in a fixed-offset local time zone.
 *
 * For operators that publish one file or query per local day or month and run
 * on a flat UTC offset with no daylight saving (AMM Guatemala UTC−6, UT El
 * Salvador UTC−6, CNDC Bolivia UTC−4, ONS Brazil UTC−3). Not for zones with
 * daylight saving.
 */

const DAY_MS = 86_400_000;

/**
 * The `days` complete local calendar days that end yesterday, oldest first,
 * as YYYY-MM-DD. "Today" is the local date at `now` in a zone `utcOffsetHours`
 * from UTC (negative west of Greenwich), so today, still in progress, is never
 * included.
 */
export function completeLocalDays(now: Date, utcOffsetHours: number, days: number): string[] {
  if (!Number.isInteger(days) || days < 1) throw new Error(`completeLocalDays: days must be a positive integer, got ${days}`);
  if (!Number.isFinite(utcOffsetHours) || Math.abs(utcOffsetHours) > 14) {
    throw new Error(`completeLocalDays: utcOffsetHours must be within ±14, got ${utcOffsetHours}`);
  }
  const local = new Date(now.getTime() + utcOffsetHours * 3_600_000);
  const today = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return Array.from({ length: days }, (_, i) => new Date(today - (days - i) * DAY_MS).toISOString().slice(0, 10));
}

/**
 * The local calendar months that hold any of the `days` days up to `now`,
 * oldest first, as YYYY-MM.
 *
 * Do not step back with `setUTCMonth(month - 1)` on today's date. On the 31st
 * that can ask for a day the month before does not have: "31 November" is
 * 1 December, so December is read twice and its total doubles.
 */
export function localMonthsInWindow(now: Date, utcOffsetHours: number, days: number): string[] {
  const end = new Date(now.getTime() + utcOffsetHours * 3_600_000);
  const start = new Date(end.getTime() - days * DAY_MS);
  const months: string[] = [];
  for (let i = 0; ; i++) {
    const month = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    if (month > end) return months;
    months.push(month.toISOString().slice(0, 7));
  }
}
