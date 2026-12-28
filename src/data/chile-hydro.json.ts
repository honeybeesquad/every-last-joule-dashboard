import { pathToFileURL } from "node:url";
import { fetchLatestWorkbook, parseCoordinadorHydroXlsx } from "./chile-cen-reductions.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { measuredWasteRegion } from "../lib/waste-status.js";
import { zonedDay } from "../lib/zoned-days.js";

/**
 * What Chile's hydro plants could have made and were told not to, counted by the
 * grid operator CEN for every plant and hour. River plants always count. A
 * reservoir counts only while it spills, because the operator shares out cuts
 * among plants with a variable cost of zero, and only then is a reservoir one.
 *
 * The daily summaries that date Chile's wind and solar leave hydro out, so this
 * row has the latest month of the monthly workbook.
 */

const REGION_ID = "atacama-hydro";

/** A workbook has come out up to two months after its month, and the next one is another month away. */
const STALE_AFTER_DAYS = 95;

/** The twelve months to November 2026, 743.6 GWh, from the yearly sheets of the workbooks for December 2025 and November 2026. */
const LATEST_YEAR_TWH = 0.7436;

export function buildChileHydroRegion(points: CurtailmentPoint[], url: string, now: Date): RegionData {
  const window = thirtyDayWindow(points, REGION_ID);
  return {
    ...measuredWasteRegion(
      REGION_ID,
      window,
      `Coordinador Eléctrico Nacional, monthly workbook of reductions (${url}): river plants, and reservoirs while they spill, ` +
        `told to make less than they could. The 30 days up to ${zonedDay(Date.parse(window.at(-1)!.utcTimestamp), "America/Santiago")}, the newest the operator has published.`,
      { now, staleAfterDays: STALE_AFTER_DAYS },
    ),
    annualWasteTWh: LATEST_YEAR_TWH,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<RegionData>("chile-hydro", async () => {
    const { url, bytes } = await fetchLatestWorkbook();
    return buildChileHydroRegion(parseCoordinadorHydroXlsx(bytes), url, new Date());
  }, { regionTier: "live" as const })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("chile-hydro loader failed", err);
      process.exit(1);
    });
}
