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

interface Plant {
  fuel: PlantFuel;
  /** What COES calls its company. After a change of name, add the new one and leave the old one in for 30 days. */
  names: string[];
  /** Below 1 where the company has more plants of the fuel. When it opens a new one, this has to go down: the log of each build lists the companies' output. */
  part: number;
}

/** The plants with a row of their own. */
export const PLANTS: Record<string, Plant> = {
  "solar-sunny": { fuel: "solar", names: ["KALLPA GENERACION S.A."], part: 1 },
  "solar-san-martin": { fuel: "solar", names: ["JOYA SOLAR S.A.C."], part: 1 },
  // Rubí made 39,513 MWh and Clemesí 29,718 from 24 June to 31 July 2026.
  "solar-rubi": { fuel: "solar", names: ["ORYGEN PERU S.A.A."], part: RUBI_AND_CLEMESI * 0.571 },
  "solar-clemesi": { fuel: "solar", names: ["ORYGEN PERU S.A.A."], part: RUBI_AND_CLEMESI * 0.429 },
  // 91.7 MW. Engie is building Hanaqpampa, 140.8 MW, for early 2028 (energiminas.com/2026/06/23).
  "solar-intipampa": { fuel: "solar", names: ["ENGIE ENERGIA PERU S.A.A."], part: 1 },
  "solar-matarani": { fuel: "solar", names: ["GR CORTARRAMA SOCIEDAD ANONIMA CERRADA"], part: 1 },
  "solar-majes": { fuel: "solar", names: ["MAJES ARCUS S.A.C."], part: 1 },
  "wind-punta-lomitas": { fuel: "wind", names: ["ENGIE ENERGIA PERU S.A.A."], part: 1 },
  "wind-wayra": { fuel: "wind", names: ["ORYGEN PERU S.A.A."], part: 1 },
  "wind-san-juan": { fuel: "wind", names: ["ENERGIA RENOVABLE DEL SUR S.A."], part: 1 },
  "wind-tres-hermanas": { fuel: "wind", names: ["PARQUE EOLICO TRES HERMANAS S.A.C."], part: 1 },
  // Cupisnique has 83.2 MW, and Talara, which has no row, 30.9 (contourglobal.com/location/peru).
  "wind-cupisnique": { fuel: "wind", names: ["ENERGÍA EÓLICA S.A."], part: 83.2 / (83.2 + 30.9) },
};

/**
 * How a day of solar output falls over the hours in UTC: the metered output of the seven
 * plants above from 24 June to 31 July 2026. A day in December is a little longer.
 */
const SOLAR_DAY = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.0013, 0.0453, 0.102, 0.1098, 0.1106, 0.1111, 0.1119, 0.1127, 0.1115, 0.1064, 0.0695, 0.0079, 0];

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

/** What a plant made on one day, in MWh. */
const plantMwh = ({ names, part }: Plant, byCompany: ReadonlyMap<string, number>): number =>
  part * sum(names.map((name) => byCompany.get(name) ?? 0));

/** `output` MWh of one day by the hour: wind as in the whole country, solar as in `SOLAR_DAY`. */
function pointsOfDay(fuel: PlantFuel, output: number, { day, wind }: PeruDay): CurtailmentPoint[] {
  if (fuel === "solar") {
    return SOLAR_DAY.map((part, hour) => ({ utcTimestamp: `${day}T${String(hour).padStart(2, "0")}:00:00.000Z`, mw: output * part }));
  }
  const national = sum(wind.map(({ mw }) => mw / 2));
  // A half hour without a reading takes its part of the output along. Otherwise the others would carry the whole day.
  const covered = (output * wind.length) / 48;
  return national === 0 ? [] : wind.map((point) => ({ ...point, mw: (point.mw * covered) / national }));
}

/**
 * The 15 rows over the 30 days in `days`, oldest first.
 *
 * COES leaves out a company that made nothing, so a day without it counts as zero. That is
 * not certain for the newest days: the company may have a new name, and its output would
 * then count as the rest of the country's. So a plant's row and the country's row of that
 * fuel end with the last day that has the company.
 *
 * A row with less than 27.5 days of data keeps its last good record. That is so after three
 * days without its company.
 */
export function buildPeruOutput(
  days: readonly PeruDay[],
  lastGood: Readonly<Record<string, RegionData>>,
  now: Date,
  plants: Readonly<Record<string, Plant>> = PLANTS,
): Record<string, RegionData> {
  const region = (id: string, kind: "hydro-seasonal" | PlantFuel, points: CurtailmentPoint[], what: string): RegionData => {
    let window: CurtailmentPoint[];
    try {
      window = thirtyDayWindow(points, what);
    } catch (err) {
      return keepLastGood(CACHE_NAME, id, lastGood, `is short of data (${(err as Error).message})`, now);
    }
    const note = `COES: ${what}. Waste unpublished: the operator only decides on claims for single events.`;
    return { ...unpublishedGenerationRegion(id, kind, window, note), lastSuccessAt: now.toISOString() };
  };
  /** A row that rests on the companies of `basis`. `mwhOf` is its output on one day. */
  const companyRegion = (
    id: string,
    fuel: PlantFuel,
    basis: Plant[],
    mwhOf: (byCompany: ReadonlyMap<string, number>) => number,
    what: string,
  ): RegionData => {
    const listed = days.filter(({ mwh }) => mwh[fuel].size > 0);
    const daysWith = ({ names }: Plant) => 1 + listed.map(({ mwh }) => names.some((name) => mwh[fuel].has(name))).lastIndexOf(true);
    const counted = listed.slice(0, Math.min(...basis.map(daysWith)));
    return region(id, fuel, counted.flatMap((day) => pointsOfDay(fuel, mwhOf(day.mwh[fuel]), day)), what);
  };
  /** What the plants with a row of their own leave of the country. */
  const restOfCountry = (fuel: PlantFuel, what: string): RegionData => {
    const own = Object.values(plants).filter((plant) => plant.fuel === fuel);
    return companyRegion(`peru-${fuel}`, fuel, own, (byCompany) => sum(byCompany.values()) - sum(own.map((plant) => plantMwh(plant, byCompany))), what);
  };

  return {
    "peru-hydro": region("peru-hydro", "hydro-seasonal", days.flatMap(({ hydro }) => hydro), "the country's hydro output by half hour"),
    "peru-solar": restOfCountry("solar", "the solar output of a day, without the seven plants that have a row of their own"),
    "peru-wind": restOfCountry("wind", "the wind output by half hour, without the five plants that have a row of their own"),
    ...Object.fromEntries(Object.entries(plants).map(([id, plant]) => {
      const part = plant.part < 1 ? `${Math.round(plant.part * 100)}% of ` : "";
      const what = `${part}the ${plant.fuel} output of ${plant.names.at(-1)} by day`;
      return [id, companyRegion(id, plant.fuel, [plant], (byCompany) => plantMwh(plant, byCompany), what)];
    })),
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
  if (days.length < 28) throw new Error(`COES answered for ${days.length} of 30 days`);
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
