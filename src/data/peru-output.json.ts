/**
 * Output of Peru's hydro, wind and solar plants: three rows for the country and twelve
 * for single plants. How much of it is lost is not published, so they carry output and
 * no waste.
 *
 * Replaces output × 2%, a rate worked out from "about 0.8 TWh a year" without a document
 * (December 2026). The grid operator COES decides on claims for single events only. Two
 * are known: 71.63 MWh at Repartición (February 2026) and 3.904 at Majes (November 2025).
 *
 * COES gives each company's output of a day by fuel, and the country's hydro and wind by
 * half hour, without a key. It has no output by plant here. So a plant is its company's
 * output of that fuel, or a fixed part of it where the company has several plants. Its
 * hours follow the country's wind, or the sun.
 */
import { pathToFileURL } from "node:url";
import { mapWithConcurrency } from "../lib/concurrency.js";
import { fetchJSON } from "../lib/fetch.js";
import { keepLastGood, readLastGood } from "../lib/last-good.js";
import { completeLocalDays } from "../lib/local-days.js";
import { thirtyDayWindow } from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { unpublishedGenerationRegion } from "../lib/waste-status.js";

const CACHE_NAME = "peru-output";
const API = "https://www.coes.org.pe/Portal/portalinformacion/Generacion";
const UTC_OFFSET_HOURS = -5;
const HALF_HOUR_MS = 1_800_000;

type PlantFuel = "solar" | "wind";

/** Rubí and Clemesí have 260 MW (energiminas.com/2024/10/01). Wayra Solar, which has no row, has 94.2 (energiminas.com/2026/12/01). */
const RUBI_AND_CLEMESI = 260 / (260 + 94.2);

/**
 * The plants with a row of their own, each with the name that COES gives its company.
 * `part` is below 1 where the company has more plants of the fuel. When one of them opens
 * a new plant, its part has to go down: the log of each build lists the companies' output.
 */
export const PLANTS: Record<string, { fuel: PlantFuel; company: string; part: number }> = {
  "solar-sunny": { fuel: "solar", company: "KALLPA GENERACION S.A.", part: 1 },
  "solar-san-martin": { fuel: "solar", company: "JOYA SOLAR S.A.C.", part: 1 },
  // Rubí made 39,513 MWh and Clemesí 29,718 from 24 June to 31 July 2026.
  "solar-rubi": { fuel: "solar", company: "ORYGEN PERU S.A.A.", part: RUBI_AND_CLEMESI * 0.571 },
  "solar-clemesi": { fuel: "solar", company: "ORYGEN PERU S.A.A.", part: RUBI_AND_CLEMESI * 0.429 },
  "solar-intipampa": { fuel: "solar", company: "ENGIE ENERGIA PERU S.A.A.", part: 1 },
  "solar-matarani": { fuel: "solar", company: "GR CORTARRAMA SOCIEDAD ANONIMA CERRADA", part: 1 },
  "solar-majes": { fuel: "solar", company: "MAJES ARCUS S.A.C.", part: 1 },
  "wind-punta-lomitas": { fuel: "wind", company: "ENGIE ENERGIA PERU S.A.A.", part: 1 },
  "wind-wayra": { fuel: "wind", company: "ORYGEN PERU S.A.A.", part: 1 },
  "wind-san-juan": { fuel: "wind", company: "ENERGIA RENOVABLE DEL SUR S.A.", part: 1 },
  "wind-tres-hermanas": { fuel: "wind", company: "PARQUE EOLICO TRES HERMANAS S.A.C.", part: 1 },
  // Cupisnique has 83.2 MW, and Talara, which has no row, 30.9 (contourglobal.com/location/peru).
  "wind-cupisnique": { fuel: "wind", company: "ENERGÍA EÓLICA S.A.", part: 83.2 / (83.2 + 30.9) },
};

/**
 * How a day of solar output falls over the hours in UTC: the metered output of the seven
 * plants above from 24 June to 31 July 2026. A day in December is a little longer.
 */
const SOLAR_DAY = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.0013, 0.0453, 0.102, 0.1098, 0.1106, 0.1111, 0.1119, 0.1127, 0.1115, 0.1064, 0.0695, 0.0079, 0];

/** A company that is missing for so many days in a row has probably changed its name. */
const DAYS_UNTIL_GONE = 3;

interface CoesSeries {
  Name: string;
  Data: { Nombre: string; Valor: number | null }[] | null;
}

export interface CoesResponse {
  /** MWh of the day, by company and then by fuel. */
  GraficoPorEmpresa?: { SeriesAdicional?: CoesSeries[] };
  /** MW of the country, by fuel and then by half hour. */
  GraficoTipoCombustible?: { Series?: CoesSeries[] };
}

export interface PeruDay {
  day: string;
  hydro: CurtailmentPoint[];
  wind: CurtailmentPoint[];
  /** MWh by company. */
  mwh: Record<PlantFuel, Map<string, number>>;
}

const sum = (values: Iterable<number>) => [...values].reduce((total, value) => total + value, 0);

export function parseCoesDay(raw: CoesResponse, day: string): PeruDay {
  const halfHours = (fuel: RegExp): CurtailmentPoint[] =>
    (raw.GraficoTipoCombustible?.Series ?? [])
      .filter(({ Name }) => fuel.test(Name.trim()))
      .flatMap(({ Data }) => Data ?? [])
      .flatMap(({ Nombre, Valor }) => {
        // Named by its end in Lima: "2026/03/23 00:30:00".
        const end = Date.parse(`${Nombre.replaceAll("/", "-").replace(" ", "T")}-05:00`);
        if (!Number.isFinite(end) || Valor == null) return [];
        return [{ utcTimestamp: new Date(end - HALF_HOUR_MS).toISOString(), mw: Math.max(0, Valor), intervalHours: 0.5 }];
      });
  const byCompany = (fuel: RegExp): Map<string, number> => {
    const mwh = new Map<string, number>();
    for (const { Name, Data } of raw.GraficoPorEmpresa?.SeriesAdicional ?? []) {
      const company = Name.trim();
      const output = sum((Data ?? []).filter(({ Nombre }) => fuel.test(Nombre.trim())).map(({ Valor }) => Math.max(0, Valor ?? 0)));
      if (output > 0) mwh.set(company, (mwh.get(company) ?? 0) + output);
    }
    return mwh;
  };
  return {
    day,
    hydro: halfHours(/^H[ÍI]DRICO$/i),
    wind: halfHours(/^E[ÓO]LICA$/i),
    mwh: { solar: byCompany(/^SOLAR$/i), wind: byCompany(/^E[ÓO]LICA$/i) },
  };
}

/** What a row stands for on one day, in MWh: a plant, or what the plants with rows of their own leave of the country. */
function rowMwh(id: string, fuel: PlantFuel, byCompany: ReadonlyMap<string, number>): number {
  const plantMwh = ({ company, part }: { company: string; part: number }) => part * (byCompany.get(company) ?? 0);
  if (PLANTS[id]) return plantMwh(PLANTS[id]);
  return sum(byCompany.values()) - sum(Object.values(PLANTS).filter((plant) => plant.fuel === fuel).map(plantMwh));
}

/** The hours of a row on one day. A day without the companies' output is a gap. */
function rowPoints(id: string, fuel: PlantFuel, { day, wind, mwh }: PeruDay): CurtailmentPoint[] {
  const national = sum(mwh[fuel].values());
  if (national === 0) return [];
  const row = rowMwh(id, fuel, mwh[fuel]);
  if (fuel === "wind") return wind.map((point) => ({ ...point, mw: (point.mw * row) / national }));
  return SOLAR_DAY.map((part, hour) => ({ utcTimestamp: `${day}T${String(hour).padStart(2, "0")}:00:00.000Z`, mw: row * part }));
}

/**
 * The 15 rows over the 30 days in `days`, oldest first. When COES lists no output for a
 * company on the newest three of them, its name has probably changed. Then its plants and
 * the country's row of that fuel keep their last good record. Otherwise the days since the
 * change would count as zeros, and the plant's output would go to the country's row.
 */
export function buildPeruOutput(
  days: readonly PeruDay[],
  lastGood: Readonly<Record<string, RegionData>>,
  now: Date,
): Record<string, RegionData> {
  const region = (id: string, kind: "hydro-seasonal" | PlantFuel, points: CurtailmentPoint[], what: string): RegionData => ({
    ...unpublishedGenerationRegion(
      id,
      kind,
      thirtyDayWindow(points, id),
      `COES: ${what}. Waste unpublished: the operator only decides on claims for single events.`,
    ),
    lastSuccessAt: now.toISOString(),
  });
  const plantRegion = (id: string, fuel: PlantFuel, companies: string[], what: string): RegionData => {
    const newest = days.filter(({ mwh }) => mwh[fuel].size > 0).slice(-DAYS_UNTIL_GONE);
    const gone = companies.filter((company) => !newest.some(({ mwh }) => mwh[fuel].has(company)));
    if (gone.length > 0) {
      return keepLastGood(CACHE_NAME, id, lastGood, `has had no output under the name ${gone.join(", ")} for ${DAYS_UNTIL_GONE} days`, now);
    }
    return region(id, fuel, days.flatMap((day) => rowPoints(id, fuel, day)), what);
  };
  const companiesOf = (fuel: PlantFuel) =>
    [...new Set(Object.values(PLANTS).filter((plant) => plant.fuel === fuel).map(({ company }) => company))];

  return {
    "peru-hydro": region("peru-hydro", "hydro-seasonal", days.flatMap(({ hydro }) => hydro), "the country's hydro output by half hour"),
    "peru-solar": plantRegion("peru-solar", "solar", companiesOf("solar"), "the solar output of a day, without the seven plants that have a row of their own"),
    "peru-wind": plantRegion("peru-wind", "wind", companiesOf("wind"), "the wind output by half hour, without the five plants that have a row of their own"),
    ...Object.fromEntries(Object.entries(PLANTS).map(([id, { fuel, company, part }]) => [
      id,
      plantRegion(id, fuel, [company], `${part < 1 ? `${Math.round(part * 100)}% of ` : ""}the ${fuel} output of ${company} by day`),
    ])),
  };
}

async function fetchDay(day: string): Promise<PeruDay | null> {
  const date = day.split("-").reverse().join("/");
  try {
    return parseCoesDay(await fetchJSON<CoesResponse>(API, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
      body: new URLSearchParams({ fechaInicial: date, fechaFinal: date, indicador: "0" }).toString(),
      timeoutMs: 25_000,
      retries: 0,
    }), day);
  } catch (err) {
    console.warn(`[${CACHE_NAME}] ${day}: ${(err as Error).message}`);
    return null;
  }
}

const run = async (): Promise<Record<string, RegionData>> => {
  const now = new Date();
  const days = (await mapWithConcurrency(completeLocalDays(now, UTC_OFFSET_HOURS, 30), 3, fetchDay)).filter((day) => day !== null);
  for (const fuel of ["solar", "wind"] as const) {
    const gwh = new Map<string, number>();
    for (const { mwh } of days) for (const [company, output] of mwh[fuel]) gwh.set(company, (gwh.get(company) ?? 0) + output / 1000);
    console.warn(`[${CACHE_NAME}] ${fuel}, GWh: ${[...gwh].sort(([, a], [, b]) => b - a).map(([company, output]) => `${company} ${output.toFixed(1)}`).join(", ")}`);
  }
  return buildPeruOutput(days, readLastGood(CACHE_NAME), now);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<Record<string, RegionData>>(CACHE_NAME, run, { regionTier: "estimated" })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error(`${CACHE_NAME} loader failed`, err);
      process.exit(1);
    });
}
