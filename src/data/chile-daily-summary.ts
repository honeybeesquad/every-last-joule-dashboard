import { chileUtcOffsetHours, fetchBytes, parseCenNumber } from "./chile-cen-reductions.js";
import { pdfToText } from "../lib/pdf-text.js";
import type { CurtailmentPoint } from "../lib/types.js";

/**
 * Chile's daily operation summaries, CEN's "Resumen Ejecutivo de Operación"
 * PDFs. Each gives the day's wind and solar reductions in MWh, one to four days
 * later. The monthly workbooks (chile-cen-reductions.ts) give the hours.
 */

/** A series that ends longer ago comes from the monthly workbook, or from summaries that have stopped. */
export const STALE_AFTER_DAYS = 10;
const LOOKBACK_DAYS = 45;
const TARGET_DAYS = 30;
/** Fewer days than this do not make a 30-day total (MIN_WINDOW_HOURS in src/lib/profile.ts is 27.5 days). */
const MIN_DAYS = 28;
const FETCH_BATCH_SIZE = 6;

export type Technology = "solar" | "wind";
const ROW_NAMES: Record<Technology, string> = { solar: "Solar", wind: "E[oó]lica" };

export interface DailyReduction {
  date: string;
  reductionMwh: number;
  url: string;
}

export function parseDailyReductionText(text: string, technology: Technology, date: string, url = ""): DailyReduction {
  const section = /Reducci[oó]n Energ[ií]a[\s\S]*?(?:Generaci[oó]n Real y Programada|Generaci[oó]n por Fuente Total)/i.exec(text)?.[0] ?? text;
  const row = new RegExp(
    `^.*\\b${ROW_NAMES[technology]}\\s+([\\d.,]+)\\s+([\\d.,]+)\\s+[-\\d.,]+\\s*%\\s+([\\d.,]+)\\s+[\\d.,]+\\s*%`,
    "im",
  ).exec(section);
  if (!row) throw new Error(`Chile daily summary ${date} missing ${technology} reduction row`);

  const reductionMwh = parseCenNumber(row[3]);
  if (!Number.isFinite(reductionMwh) || reductionMwh < 0) {
    throw new Error(`Chile daily summary ${date} contained invalid ${technology} reduction ${row[3]}`);
  }

  return { date, reductionMwh, url };
}

function dailySummaryUrls(date: Date): string[] {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return [
    `https://www.coordinador.cl/wp-content/uploads/${year}/${month}/Resumen-Ejecutivo-de-Operacion-${day}-${month}-${year}-V1.pdf`,
    `https://www.coordinador.cl/wp-content/uploads/${year}/${month}/Resumen-Ejecutivo-de-Operacion-${day}-${month}-${year}-V1-1.pdf`,
  ];
}

async function fetchDailyReduction(technology: Technology, date: Date): Promise<DailyReduction | null> {
  const dateKey = date.toISOString().slice(0, 10);
  for (const url of dailySummaryUrls(date)) {
    const res = await fetchBytes(url, { headers: { "user-agent": "Mozilla/5.0" } });
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`Chile daily summary HTTP ${res.status} for ${url}`);
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("pdf")) continue;
    return parseDailyReductionText(await pdfToText(new Uint8Array(await res.arrayBuffer())), technology, dateKey, url);
  }
  return null;
}

/**
 * The newest 30 daily reductions that can be read, oldest first. Where a summary
 * is missing they reach back a day further, so their sum is still 30 days.
 */
export async function fetchRecentDailyReductions(technology: Technology, now = new Date()): Promise<DailyReduction[]> {
  const reductions: DailyReduction[] = [];
  const errors: string[] = [];
  for (
    let startAge = 1;
    startAge <= LOOKBACK_DAYS && reductions.length < TARGET_DAYS;
    startAge += FETCH_BATCH_SIZE
  ) {
    const dates = Array.from({ length: FETCH_BATCH_SIZE }, (_, i) =>
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - startAge - i)),
    ).filter((date) => {
      const age = Math.round((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - date.getTime()) / 86_400_000);
      return age <= LOOKBACK_DAYS;
    });
    const batch = await Promise.all(
      dates.map((date) =>
        fetchDailyReduction(technology, date).catch((err: Error) => {
          errors.push(`${date.toISOString().slice(0, 10)}: ${err.message}`);
          return null;
        }),
      ),
    );
    reductions.push(...batch.filter((day): day is DailyReduction => day !== null));
  }
  reductions.sort((a, b) => a.date.localeCompare(b.date));
  const latest = reductions.slice(-TARGET_DAYS);
  if (latest.length < MIN_DAYS) {
    throw new Error(
      `Chile daily summaries yielded only ${latest.length} parseable days` +
        (errors.length ? ` (${errors.length} failed; first: ${errors[0]})` : ""),
    );
  }
  return latest;
}

/** The share of the workbook's reductions that falls in each UTC hour of the day. */
function hourlyShapeFractions(points: CurtailmentPoint[]): number[] {
  const sums = new Array(24).fill(0);
  for (const point of points) {
    const hour = new Date(point.utcTimestamp).getUTCHours();
    sums[hour] += Math.max(0, point.mw);
  }
  const total = sums.reduce((sum, value) => sum + value, 0);
  if (total <= 0) throw new Error("Chile monthly XLSX contained no positive reduction shape");
  return sums.map((value) => value / total);
}

/** Spreads each day's MWh over the 24 hours of that day in Chile, in the workbook's proportions. */
export function dailyReductionsToHourlyPoints(
  reductions: DailyReduction[],
  monthlyShapePoints: CurtailmentPoint[],
): CurtailmentPoint[] {
  const fractions = hourlyShapeFractions(monthlyShapePoints);
  return reductions.flatMap(({ date, reductionMwh }) => {
    const [year, month, day] = date.split("-").map(Number);
    return fractions.map((_, localHour) => {
      const time = new Date(Date.UTC(year, month - 1, day, localHour + chileUtcOffsetHours(month)));
      return { utcTimestamp: time.toISOString(), mw: reductionMwh * fractions[time.getUTCHours()] };
    });
  });
}
