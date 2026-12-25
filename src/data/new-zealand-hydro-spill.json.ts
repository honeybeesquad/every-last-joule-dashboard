/**
 * Water that went past the big South Island power stations, from Hydro Watch, a
 * weekly report by the consultancy Energy Link.
 *
 * For each river the report has the week's average spill in cumecs (cubic metres
 * a second) and the stations' average output in MW. What a cumec makes in a
 * station is published, so the spill is energy that was not made. Only the part
 * that the turbines had room for is counted: in a flood most of the water is more
 * than they can take, and the site leaves that out (methodology, "Spill"). The
 * record's note has both.
 *
 * Replaces the output at nodes with a price of $0 or less. That is not spill, and
 * it read zero while the lakes were spilling.
 */

import { pathToFileURL } from "node:url";
import { fetchBytes } from "../lib/fetch.js";
import { pdfToText } from "../lib/pdf-text.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { RegionData } from "../lib/types.js";
import { measuredWasteRegion } from "../lib/waste-status.js";
import { addDays, zonedDay, zonedDayStartMs } from "../lib/zoned-days.js";

const REPORTS_URL = "https://energylink-nz.s3.ap-southeast-2.amazonaws.com/public/Uploads/HydroWatch";
const NEW_ZEALAND = "Pacific/Auckland";
const HOUR_MS = 3_600_000;
/** Thirty days are in five reports of a week each. */
const REPORTS_NEEDED = 5;
/** A report comes out up to five days after its date, and the ones of Christmas 2025 took until 12 January. */
const WEEKS_TO_LOOK_BACK = 6;
/** The newest hour is up to twelve days old when the next report comes out in a normal week. */
const STALE_AFTER_DAYS = 14;

const AMOUNT = String.raw`([\d,]+(?:\.\d+)?)`;

interface Stations {
  capacityMW: number;
  mwPerCumec: number;
}

/** The stations that a river's spill misses. */
interface River extends Stations {
  name: string;
  /** Flow that the river must have past the stations. It is not spill. */
  requiredCumecs: number;
  spill: string;
  /** Stations that the spilled water does run through, and whose output is in the report's figure. */
  downstream?: Stations;
}

/**
 * Capacity in MW, and MW for every cumec, from tables 6 and 7 of the EMBER 2.0
 * Online Companion (Guan and Philpott, University of Auckland, 2018):
 * https://www.epoc.org.nz/papers/EMBEROnlineCompanion.pdf
 *
 * `spill` is the report's sentence, which comes straight after the one with the
 * river's output. It says so in words when nothing was spilled.
 */
const RIVERS: readonly River[] = [
  {
    name: "Takapō",
    capacityMW: 27 + 160,
    mwPerCumec: 0.2322 + 1.2847,
    requiredCumecs: 0,
    spill: `Lake Takapō (?:did not spill|spill was ${AMOUNT} cumecs)`,
  },
  {
    // The water only misses Ōhau A, B and C. It is back in the river for Benmore,
    // Aviemore and Waitaki, which the report's output has too.
    name: "Pūkaki",
    capacityMW: 264 + 212 + 212,
    mwPerCumec: 0.5004 + 0.4167 + 0.4167,
    downstream: { capacityMW: 540 + 220 + 105, mwPerCumec: 0.8176 + 0.31 + 0.1624 },
    requiredCumecs: 0,
    spill: `Lake Pūkaki (?:did not spill|spill was ${AMOUNT} cumecs)`,
  },
  {
    name: "Clutha",
    capacityMW: 432 + 320,
    mwPerCumec: 0.5181 + 0.4016,
    requiredCumecs: 0,
    spill: `(?:The(?:re)? was no estimated spill|Estimated? Spill is ${AMOUNT} cumecs)`,
  },
  {
    // The consent wants 12 to 16 cumecs in the lower Waiau, by season (Meridian's
    // compliance report for 2023). 16 is taken off all year.
    name: "Manapōuri",
    capacityMW: 800,
    mwPerCumec: 1.5314,
    requiredCumecs: 16,
    spill: `Estimated spill at the Māraroa Weir was ${AMOUNT} cumecs`,
  },
];

/** A week's averages on one river. */
export interface RiverWeek {
  spillCumecs: number;
  outputMW: number;
}

export interface Report {
  /** The Thursday on the report, YYYY-MM-DD. It covers the seven days before. */
  day: string;
  /** In the order of `RIVERS`. */
  rivers: RiverWeek[];
}

/** The four rivers in a report's text. A river without its sentence stops the loader: it is not one without spill. */
export function parseReport(text: string): RiverWeek[] {
  const words = text.normalize("NFC").replace(/\s+/g, " ");
  const number = (amount: string) => Number(amount.replaceAll(",", ""));
  return RIVERS.map(({ name, spill }) => {
    const found = new RegExp(`Generation - (?:(?!Generation - ).)*? ${AMOUNT} MW\\. Hydro Spill - ${spill}`).exec(words);
    if (!found) throw new Error(`Hydro Watch: no output and spill for ${name}`);
    const [, output, spillCumecs = "0"] = found;
    return { outputMW: number(output), spillCumecs: number(spillCumecs) };
  });
}

/**
 * What the river's spill would have made, in MW: all of it, and the part that the
 * idle turbines could have used.
 *
 * Stations downstream also get the spilled water, so they made their share of what
 * the river made and lost together, up to their capacity. The rest of the output is
 * from the stations that the water missed. Rivers that join downstream are left out:
 * with them, more of those stations would have stood idle.
 */
function lostMW({ requiredCumecs, capacityMW, mwPerCumec, downstream }: River, { spillCumecs, outputMW }: RiverWeek) {
  const all = Math.max(0, spillCumecs - requiredCumecs) * mwPerCumec;
  const madeDownstream = downstream
    ? Math.min(downstream.capacityMW, ((outputMW + all) * downstream.mwPerCumec) / (mwPerCumec + downstream.mwPerCumec))
    : 0;
  const idle = capacityMW - Math.max(0, outputMW - madeDownstream);
  return { all, usable: Math.min(all, Math.max(0, idle)) };
}

/** The 30 days up to the newest report. A week's average holds for each of its hours. */
export function buildNewZealandHydro(reports: readonly Report[], now: Date): RegionData {
  const hours = [...reports]
    .sort((a, b) => a.day.localeCompare(b.day))
    .flatMap(({ day, rivers }) => {
      const lost = rivers.map((week, i) => lostMW(RIVERS[i], week));
      const week = {
        usable: lost.map(({ usable }) => usable),
        all: lost.reduce((sum, { all }) => sum + all, 0),
        output: rivers.reduce((sum, { outputMW }) => sum + outputMW, 0),
      };
      const start = zonedDayStartMs(addDays(day, -7), NEW_ZEALAND);
      const count = (zonedDayStartMs(day, NEW_ZEALAND) - start) / HOUR_MS;
      return Array.from({ length: count }, (_, hour) => ({
        utcTimestamp: new Date(start + hour * HOUR_MS).toISOString(),
        ...week,
      }));
    });
  const window = thirtyDayWindow(hours, "Hydro Watch");
  const gwh = (of: (hour: (typeof window)[number]) => number) => Math.round(window.reduce((sum, hour) => sum + of(hour), 0) / 1000);
  const byRiver = RIVERS.map(({ name }, i) => ({ name, lost: gwh(({ usable }) => usable[i]) }))
    .filter(({ lost }) => lost > 0)
    .sort((a, b) => b.lost - a.lost)
    .map(({ name, lost }) => `${name} ${lost} GWh`)
    .join(", ");
  const last = zonedDay(Date.parse(window.at(-1)!.utcTimestamp), NEW_ZEALAND);

  const region = measuredWasteRegion(
    "new-zealand-hydro",
    window.map(({ utcTimestamp, usable }) => ({ utcTimestamp, mw: usable.reduce((sum, mw) => sum + mw, 0) })),
    `Hydro Watch, Energy Link's weekly report: water spilled past the big South Island stations in the 30 days to ${last}, ` +
      `as far as the turbines had room for it${byRiver && ` (${byRiver})`}. ` +
      `All the water spilled would have made ${gwh(({ all }) => all).toLocaleString("en")} GWh. ` +
      "The report has weekly averages, so the hours within a week are all the same. It has no spill for the North Island.",
    {
      now,
      staleAfterDays: STALE_AFTER_DAYS,
      generation: window.map(({ utcTimestamp, output }) => ({ utcTimestamp, mw: output })),
    },
  );
  return {
    ...region,
    // The report has no figures for a day.
    latestProfile: null,
    // In a flood the loss is the capacity less this output, so a share of it would not be a measurement.
    generationBasis: "derived-from-generation",
  };
}

/** The latest Thursday up to a day, YYYY-MM-DD. */
export function thursdayUpTo(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 3) % 7));
}

/**
 * One week's report, or null when it is not out: the bucket answers 403 for a file
 * that it does not have. Any other failure stops the loader. The report could be out
 * then, and the week before it would take the place of a newer copy.
 */
async function readReport(day: string): Promise<Report | null> {
  let pdf: Uint8Array;
  try {
    pdf = await fetchBytes(`${REPORTS_URL}/${day}_HydroWatch_Weekly.pdf`);
  } catch (err) {
    if (!(err as Error).message.startsWith("HTTP 403")) throw err;
    console.warn(`Hydro Watch: no report of ${day}`);
    return null;
  }
  return { day, rivers: parseReport(await pdfToText(pdf)) };
}

/** The newest report that is out, and the four before it. */
export async function loadNewZealandHydro(now = new Date()): Promise<RegionData> {
  const thursday = thursdayUpTo(zonedDay(now.getTime(), NEW_ZEALAND));
  for (let weeks = 0; weeks < WEEKS_TO_LOOK_BACK; weeks++) {
    const newest = await readReport(addDays(thursday, -7 * weeks));
    if (!newest) continue;
    const earlier = Array.from({ length: REPORTS_NEEDED - 1 }, (_, i) => readReport(addDays(newest.day, -7 * (i + 1))));
    const reports = [newest, ...(await Promise.all(earlier))].filter((report) => report !== null);
    if (reports.length < REPORTS_NEEDED) {
      throw new Error(`Hydro Watch: only ${reports.length} of the ${REPORTS_NEEDED} reports up to ${newest.day}`);
    }
    return buildNewZealandHydro(reports, now);
  }
  throw new Error(`Hydro Watch: none of the reports of the last ${WEEKS_TO_LOOK_BACK} weeks could be read`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Not "new-zealand-hydro": the live site's copy of that name is the old zero, and a failed fetch would bring it back.
  withFallback("new-zealand-hydro-spill", () => loadNewZealandHydro(), { regionTier: "anchored" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("new-zealand-hydro-spill loader failed", err);
      process.exit(1);
    });
}
