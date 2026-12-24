import { fetchText } from "./fetch.js";
import { localMonthsInWindow } from "./local-days.js";

/**
 * ONS's monthly open-data files, which hold Brazil's half-hourly wind and solar
 * cuts (brazil-ne.json.ts) and its hourly hydro spill (brazil-hydro.json.ts).
 */

/** ONS stamps and files by Brasília time, which has had no daylight saving since 2019. */
export const ONS_UTC_OFFSET_HOURS = -3;
/**
 * How late ONS may run before it counts as stalled. It adds each day at about
 * 22:00 UTC on the next, so the newest row is normally 20 to 44 hours old.
 * Within this lag a new month may have no file yet. Past it that file must
 * load, and a region whose newest row is older reads `degraded`.
 */
export const ONS_PUBLICATION_LAG_DAYS = 3;

/**
 * The monthly files that cover the window, oldest first. The window ends on
 * the newest day published, up to ONS_PUBLICATION_LAG_DAYS ago, so it starts
 * that much earlier too. A month that began within the lag may have no file
 * yet; every other one must load.
 */
export function onsMonthlyFiles(
  baseUrl: string,
  now: Date,
  windowDays = 30,
): Array<{ url: string; required: boolean }> {
  const lagged = new Date(now.getTime() - ONS_PUBLICATION_LAG_DAYS * 86_400_000);
  const required = new Set(localMonthsInWindow(lagged, ONS_UTC_OFFSET_HOURS, windowDays));
  return localMonthsInWindow(now, ONS_UTC_OFFSET_HOURS, windowDays + ONS_PUBLICATION_LAG_DAYS).map((month) => ({
    url: `${baseUrl}${month.replace("-", "_")}.csv`,
    required: required.has(month),
  }));
}

/** The text of each of those files in turn, so that only one is in memory. Throws if a required one fails. */
export async function* fetchOnsMonthlyFiles(baseUrl: string, now: Date): AsyncGenerator<string> {
  for (const { url, required } of onsMonthlyFiles(baseUrl, now)) {
    let csv: string;
    try {
      csv = await fetchText(url, required ? {} : { retries: 0 });
    } catch (err) {
      if (required) throw err;
      console.warn(`ONS: this month's file is not out yet: ${(err as Error).message}`);
      continue;
    }
    yield csv;
  }
}
