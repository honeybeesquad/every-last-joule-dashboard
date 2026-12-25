import { fetchJSON } from "../lib/fetch.js";
import { keepLastGood, readLastGood } from "../lib/last-good.js";
import {
  latestCompleteUtcDayProfileGW,
  peakGW,
  thirtyDayWindow,
  timeOfDayAverageGW,
  totalTWh30d,
} from "../lib/profile.js";
import { withFallback } from "../lib/resilient.js";
import { splitRegion } from "../lib/split-region.js";
import { applyUncertainty } from "../lib/uncertainty.js";
import type { CurtailmentPoint, RegionData } from "../lib/types.js";
import { pathToFileURL } from "url";

const CACHE_NAME = "peru";
const COES_URL = "https://www.coes.org.pe/Portal/portalinformacion/Generacion";
const CURTAILMENT_RATE = 0.02;
const HALF_HOUR = 0.5;
const PERU_UTC_OFFSET_HOURS = -5;

interface CoesDatum { Nombre: string; Valor: number }
interface CoesSeries { Name: string; Data: CoesDatum[] }
interface CoesResponse {
  GraficoPorEmpresa?: { SeriesAdicional?: CoesSeries[] };
  GraficoTipoCombustible?: { Series?: CoesSeries[] };
}

type PlantFuel = "solar" | "wind";

/** COES's name for the fuel in its daily totals by company. */
const COMPANY_FUEL: Record<PlantFuel, RegExp> = { solar: /^SOLAR$/i, wind: /^E[ÓO]LICA$/i };

/**
 * The companies behind the plants that have a region of their own
 * (peru-per-plant.json.ts), each with the part of its output that those plants
 * are. It comes off the national rows, so that no plant counts twice. If one of
 * these companies opens a plant that has no region, its part goes below 1.
 */
export const OWN_REGION_COMPANIES: Record<PlantFuel, Record<string, number>> = {
  solar: {
    "KALLPA GENERACION S.A.": 1, // Sunny
    "JOYA SOLAR S.A.C.": 1, // San Martín
    // Rubí and Clemesí have 260 MW (energiminas.com/2024/10/01). Wayra Solar, which has no region,
    // has 94.2 and has fed in since August 2026 (energiminas.com/2026/12/01).
    "ORYGEN PERU S.A.A.": 260 / (260 + 94.2),
    "ENGIE ENERGIA PERU S.A.A.": 1, // Intipampa
    "GR CORTARRAMA SOCIEDAD ANONIMA CERRADA": 1, // Matarani
    "MAJES ARCUS S.A.C.": 1, // Majes
  },
  wind: {
    "ENGIE ENERGIA PERU S.A.A.": 1, // Punta Lomitas
    "ORYGEN PERU S.A.A.": 1, // Wayra
    "ENERGIA RENOVABLE DEL SUR S.A.": 1, // San Juan
    "PARQUE EOLICO TRES HERMANAS S.A.C.": 1,
    // Cupisnique has 83.2 MW and Talara, which has no region, 30.9 (contourglobal.com/location/peru).
    "ENERGÍA EÓLICA S.A.": 83.2 / (83.2 + 30.9),
  },
};

function formatCoesDate(date: Date): string {
  return `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}/${date.getUTCFullYear()}`;
}

function parseCoesTimestamp(value: string): string | null {
  const match = value.match(/^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  if (!match) return null;
  const [, y, m, d, h, min] = match;
  return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(h) + 5, Number(min), 0)).toISOString();
}

function parseCoesLocalDate(value: string): { y: number; m: number; d: number } | null {
  const match = value.match(/^(\d{4})\/(\d{2})\/(\d{2})/);
  if (!match) return null;
  const [, y, m, d] = match;
  return { y: Number(y), m: Number(m), d: Number(d) };
}

function inferLocalDate(raw: CoesResponse): { y: number; m: number; d: number } | null {
  const series = raw.GraficoTipoCombustible?.Series ?? [];
  for (const entry of series) {
    for (const pt of entry.Data ?? []) {
      const parsed = parseCoesLocalDate(pt.Nombre);
      if (parsed) return parsed;
    }
  }
  return null;
}

function localSolarWeights(): number[] {
  const shape = Array.from({ length: 24 }, (_, localHour) => {
    const center = localHour + 0.5;
    const daylight = Math.cos(((center - 12.5) / 12) * Math.PI);
    return daylight <= 1e-12 ? 0 : daylight ** 1.8;
  });
  const sum = shape.reduce((a, b) => a + b, 0);
  return shape.map((value) => value / sum);
}

const SOLAR_WEIGHTS = localSolarWeights();

function localHourToUtcIso(localDate: { y: number; m: number; d: number }, localHour: number): string {
  return new Date(Date.UTC(
    localDate.y,
    localDate.m - 1,
    localDate.d,
    localHour - PERU_UTC_OFFSET_HOURS,
    0,
    0,
  )).toISOString();
}

type MwhByCompany = Map<string, number>;

const sumMwh = (byCompany: MwhByCompany) => [...byCompany.values()].reduce((sum, mwh) => sum + mwh, 0);

function addMwh(byCompany: MwhByCompany, company: string, mwh: number): void {
  byCompany.set(company, (byCompany.get(company) ?? 0) + mwh);
}

/** Each company's output from one fuel on the day of `raw`. */
function dailyMwhByCompany(raw: CoesResponse, fuel: PlantFuel): MwhByCompany {
  const byCompany: MwhByCompany = new Map();
  for (const { Name, Data } of raw.GraficoPorEmpresa?.SeriesAdicional ?? []) {
    for (const { Nombre, Valor } of Data ?? []) {
      const mwh = Math.max(0, Number(Valor));
      if (COMPANY_FUEL[fuel].test(Nombre.trim()) && Number.isFinite(mwh)) addMwh(byCompany, Name.trim(), mwh);
    }
  }
  return byCompany;
}

function solarCurtailmentPointsFromDailyMwh(
  localDate: { y: number; m: number; d: number },
  generationMwh: number,
): CurtailmentPoint[] {
  const curtailedMwh = generationMwh * CURTAILMENT_RATE;
  return SOLAR_WEIGHTS.map((weight, localHour) => ({
    utcTimestamp: localHourToUtcIso(localDate, localHour),
    mw: curtailedMwh * weight,
    intervalHours: 1,
  }));
}

export interface PeruParsed {
  hydroPoints: CurtailmentPoint[];
  solarPoints: CurtailmentPoint[];
  windPoints: CurtailmentPoint[];
  mwhByCompany: Record<PlantFuel, MwhByCompany>;
}

export function parseCoesGeneration(
  raw: CoesResponse,
  localDate: { y: number; m: number; d: number } | null = inferLocalDate(raw),
): PeruParsed {
  const hydroPoints: CurtailmentPoint[] = [];
  const windPoints: CurtailmentPoint[] = [];
  const series = raw.GraficoTipoCombustible?.Series ?? [];
  for (const entry of series) {
    for (const pt of entry.Data ?? []) {
      const utc = parseCoesTimestamp(pt.Nombre);
      if (!utc) continue;
      const val = Math.max(0, Number(pt.Valor));
      if (!Number.isFinite(val)) continue;
      const curtailed = val * CURTAILMENT_RATE;
      if (/H[ÍI]DRICO/i.test(entry.Name)) {
        hydroPoints.push({ utcTimestamp: utc, mw: curtailed, intervalHours: HALF_HOUR });
      } else if (/E[ÓO]LICA/i.test(entry.Name)) {
        windPoints.push({ utcTimestamp: utc, mw: curtailed, intervalHours: HALF_HOUR });
      }
    }
  }
  const mwhByCompany = { solar: dailyMwhByCompany(raw, "solar"), wind: dailyMwhByCompany(raw, "wind") };
  const dailySolarMwh = sumMwh(mwhByCompany.solar);
  const solarPoints = localDate && dailySolarMwh > 0
    ? solarCurtailmentPointsFromDailyMwh(localDate, dailySolarMwh)
    : [];
  return { hydroPoints, solarPoints, windPoints, mwhByCompany };
}

/** The part of the output that comes from plants with a region of their own. */
function ownRegionShare(fuel: PlantFuel, byCompany: MwhByCompany): number {
  const own = Object.entries(OWN_REGION_COMPANIES[fuel])
    .reduce((sum, [company, part]) => sum + part * (byCompany.get(company) ?? 0), 0);
  return own / sumMwh(byCompany);
}

function buildRegion(
  regionId: string,
  nationalPoints: CurtailmentPoint[],
  fuel: "hydro" | "solar" | "wind",
  lastUpdated: string,
  ownShare: number,
): RegionData {
  const points = nationalPoints.map((p) => ({ ...p, mw: p.mw * (1 - ownShare) }));
  const base: RegionData = {
    regionId,
    profile: timeOfDayAverageGW(points),
    latestProfile: latestCompleteUtcDayProfileGW(points),
    totalTWh: totalTWh30d(points),
    peakGW: peakGW(points),
    lastUpdated,
    lastSuccessAt: lastUpdated,
    sourceNote: (fuel === "solar"
      ? `COES RER Energía Dejada de Inyectar reports document southern solar curtailment (Repartición 71.63 MWh approved Feb 2026; Majes Solar 3.904 MWh approved Nov 2025). Live magnitude uses COES daily solar generation by company distributed over a daylight-only southern Peru solar profile × ${CURTAILMENT_RATE * 100}% calibration; fuel type: ${fuel}`
      : `COES SINAC generation-by-fuel endpoint; ${fuel} half-hourly × ${CURTAILMENT_RATE * 100}% curtailment calibration (derived from ~0.8 TWh/yr published vertimiento anchor); fuel type: ${fuel}`) +
      (ownShare > 0 ? `; the ${fuel} plants shown on their own (${Math.round(ownShare * 100)}% of the output) are left out` : ""),
    fuelShare: { [fuel]: 1 },
  };
  return applyUncertainty(base, {
    regionTier: fuel === "solar" ? "live-domestic-anchored" : "live",
  });
}

function isRegionData(value: unknown): value is RegionData {
  return typeof value === "object" && value !== null
    && typeof (value as RegionData).regionId === "string"
    && Array.isArray((value as RegionData).profile);
}

function forceFuel(data: RegionData, fuel: "hydro" | "solar" | "wind"): RegionData {
  return { ...data, fuelShare: { [fuel]: 1 } };
}

function normalizeCachedPeru(cached: unknown): Record<string, RegionData> {
  if (isRegionData(cached)) {
    const hydro = cached.fuelShare?.hydro ?? 0.7;
    const solar = cached.fuelShare?.solar ?? 0.2;
    const wind = cached.fuelShare?.wind ?? 0.1;
    return {
      "peru-hydro": forceFuel(splitRegion(cached, "peru-hydro", hydro, "Legacy Peru aggregate cache split by prior hydro share"), "hydro"),
      "peru-solar": forceFuel(splitRegion(cached, "peru-solar", solar, "Legacy Peru aggregate cache split by prior solar share"), "solar"),
      "peru-wind": forceFuel(splitRegion(cached, "peru-wind", wind, "Legacy Peru aggregate cache split by prior wind share"), "wind"),
    };
  }
  return cached as Record<string, RegionData>;
}

/**
 * The 30 days in `days`, one entry for each. When COES lists no output for one of
 * the companies in OWN_REGION_COMPANIES, its name may have changed and its plant
 * would count twice, so that fuel keeps its last good record.
 */
export function buildPeruRegions(
  days: readonly PeruParsed[],
  now: Date,
  lastGood: Readonly<Record<string, RegionData>> = {},
): Record<string, RegionData> {
  const hydroPoints = thirtyDayWindow(days.flatMap((d) => d.hydroPoints), "peru-hydro");
  const plantPoints = {
    solar: thirtyDayWindow(days.flatMap((d) => d.solarPoints), "peru-solar"),
    wind: thirtyDayWindow(days.flatMap((d) => d.windPoints), "peru-wind"),
  };
  const lastUpdated = [...hydroPoints, ...plantPoints.solar, ...plantPoints.wind]
    .reduce((newest, p) => (p.utcTimestamp > newest ? p.utcTimestamp : newest), "");

  const plantRegion = (fuel: PlantFuel): RegionData => {
    const regionId = `peru-${fuel}`;
    const byCompany: MwhByCompany = new Map();
    for (const day of days) {
      for (const [company, mwh] of day.mwhByCompany[fuel]) addMwh(byCompany, company, mwh);
    }
    // A jump in one of OWN_REGION_COMPANIES here means a new plant.
    const byOutput = [...byCompany].sort(([, a], [, b]) => b - a);
    console.warn(`[${CACHE_NAME}] ${fuel}, GWh: ${byOutput.map(([company, mwh]) => `${company} ${(mwh / 1000).toFixed(1)}`).join(", ")}`);
    const missing = Object.keys(OWN_REGION_COMPANIES[fuel]).filter((company) => !byCompany.get(company));
    if (missing.length > 0) {
      return keepLastGood(CACHE_NAME, regionId, lastGood, `has no output under the name ${missing.join(", ")}`, now);
    }
    return buildRegion(regionId, plantPoints[fuel], fuel, lastUpdated, ownRegionShare(fuel, byCompany));
  };
  return {
    "peru-hydro": buildRegion("peru-hydro", hydroPoints, "hydro", lastUpdated, 0),
    "peru-solar": plantRegion("solar"),
    "peru-wind": plantRegion("wind"),
  };
}

const run = async (): Promise<Record<string, RegionData>> => {
  const now = new Date();
  const peruNow = new Date(now.getTime() + PERU_UTC_OFFSET_HOURS * 60 * 60 * 1000);
  const latestCompleteLocalDay = new Date(Date.UTC(
    peruNow.getUTCFullYear(),
    peruNow.getUTCMonth(),
    peruNow.getUTCDate() - 1,
  ));
  const days: PeruParsed[] = [];

  const fetchDay = async (date: Date): Promise<void> => {
    const body = new URLSearchParams({
      fechaInicial: formatCoesDate(date),
      fechaFinal: formatCoesDate(date),
      indicador: "0",
    }).toString();
    const raw = await fetchJSON<CoesResponse>(COES_URL, {
      method: "POST",
      body,
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
      timeoutMs: 25000,
      retries: 0,
    });
    days.push(parseCoesGeneration(raw, {
      y: date.getUTCFullYear(),
      m: date.getUTCMonth() + 1,
      d: date.getUTCDate(),
    }));
  };

  for (let day = 29; day >= 0; day--) {
    const date = new Date(Date.UTC(
      latestCompleteLocalDay.getUTCFullYear(),
      latestCompleteLocalDay.getUTCMonth(),
      latestCompleteLocalDay.getUTCDate() - day,
    ));
    try { await fetchDay(date); } catch { /* individual days may publish late */ }
  }

  return buildPeruRegions(days, now, readLastGood(CACHE_NAME));
};

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  withFallback<Record<string, RegionData>>(CACHE_NAME, run, {
    tagCached: (c) => {
      const tagged: Record<string, RegionData> = {};
      for (const [k, v] of Object.entries(normalizeCachedPeru(c))) tagged[k] = { ...v, sourceStatus: "cached" as const };
      return tagged;
    },
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("peru loader failed", err);
      process.exit(1);
    });
}

export const buildPeruData = () => run();
