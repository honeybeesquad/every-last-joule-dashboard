import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildPeruOutput, parseCoesDay, PLANTS, type CoesResponse, type PeruDay } from "../../src/data/peru-output.json.js";
import { REGIONS } from "../../src/lib/regions.js";
import type { RegionData } from "../../src/lib/types.js";

/** COES's answer for 23 March 2026. */
const answer: CoesResponse = JSON.parse(readFileSync(new URL("../fixtures/peru-sample.json", import.meta.url), "utf8"));
const now = new Date("2026-12-24T12:00:00Z");
const total = (values: Iterable<number>) => [...values].reduce((a, b) => a + b, 0);

/** The 30 days to 23 December 2026, each with the output of that day in March. */
function month(change: (raw: CoesResponse, i: number) => CoesResponse = (raw) => raw): PeruDay[] {
  return Array.from({ length: 30 }, (_, i) => {
    const day = new Date(Date.UTC(2026, 10, 24 + i));
    const [today, tomorrow] = [day, new Date(day.getTime() + 86_400_000)].map((d) => d.toISOString().slice(0, 10));
    const slashed = (date: string) => date.replaceAll("-", "/");
    const dated = JSON.stringify(answer).replaceAll("2026/03/23", slashed(today)).replaceAll("2026/03/24", slashed(tomorrow));
    return parseCoesDay(change(JSON.parse(dated), i), today);
  });
}
const without = (company: string) => (raw: CoesResponse): CoesResponse => ({
  ...raw,
  GraficoPorEmpresa: { SeriesAdicional: raw.GraficoPorEmpresa!.SeriesAdicional!.filter(({ Name }) => Name.trim() !== company) },
});

describe("a day of COES's output", () => {
  const { hydro, wind, mwh } = parseCoesDay(answer, "2026-03-23");

  it("has the country's hydro and wind by half hour, from midnight in Lima", () => {
    for (const points of [hydro, wind]) {
      expect(points).toHaveLength(48);
      expect([points[0].utcTimestamp, points.at(-1)?.utcTimestamp]).toEqual(["2026-03-23T05:00:00.000Z", "2026-03-24T04:30:00.000Z"]);
    }
    expect(total(hydro.map(({ mw }) => mw / 2))).toBeCloseTo(96_081.4, 1);
  });

  it("has the output of each company, which adds up to the country's", () => {
    expect(mwh.solar.get("KALLPA GENERACION S.A.")).toBe(1672.83);
    expect(total(mwh.wind.values())).toBeCloseTo(total(wind.map(({ mw }) => mw / 2)), 1);
    for (const [id, { fuel, names }] of Object.entries(PLANTS)) expect(mwh[fuel].get(names[0]), id).toBeGreaterThan(0);
  });

  it("leaves out a half hour without a reading", () => {
    const wind = [{ Nombre: "2026/03/23 00:30:00", Valor: null }, { Nombre: "2026/03/23 01:00:00", Valor: 5 }, { Nombre: "", Valor: 5 }];
    const day = parseCoesDay({ GraficoTipoCombustible: { Series: [{ Name: "EÓLICA", Data: wind }, { Name: "SOLAR", Data: null }] } }, "2026-03-23");
    expect(day.wind).toEqual([{ utcTimestamp: "2026-03-23T05:30:00.000Z", mw: 5, intervalHours: 0.5 }]);
  });
});

describe("Peru's rows", () => {
  const rows = buildPeruOutput(month(), {}, now);

  it("are the country's three and the twelve plants, with output and no waste", () => {
    expect(Object.keys(rows).sort()).toEqual(REGIONS.filter(({ country }) => country === "PER").map(({ id }) => id).sort());
    for (const row of Object.values(rows)) {
      expect(row).toMatchObject({ wasteStatus: "unpublished", totalTWh: 0, peakGW: 0, sourceStatus: "cached", lastSuccessAt: now.toISOString() });
      expect(row.generationTotalTWh).toBeGreaterThan(0);
    }
    expect(rows["peru-hydro"].generationTotalTWh).toBeCloseTo((96_081.4 * 30) / 1e6, 5);
    expect(rows["wind-cupisnique"].sourceNote).toContain("73% of the wind output of ENERGÍA EÓLICA S.A. by day");
  });

  it("add up to the country's output, so no plant counts twice and none is lost", () => {
    const { mwh } = parseCoesDay(answer, "2026-03-23");
    for (const fuel of ["solar", "wind"] as const) {
      const ids = [`peru-${fuel}`, ...Object.keys(PLANTS).filter((id) => PLANTS[id].fuel === fuel)];
      expect(total(ids.map((id) => rows[id].generationTotalTWh!))).toBeCloseTo((total(mwh[fuel].values()) * 30) / 1e6, 5);
    }
    // The country's row has the companies without a plant above, and Wayra Solar's 94.2 MW of Orygen's 354.2.
    const others = [...mwh.solar].filter(([name]) => !Object.values(PLANTS).some(({ names }) => names.includes(name)));
    const rest = total(others.map(([, output]) => output)) + (mwh.solar.get("ORYGEN PERU S.A.A.")! * 94.2) / 354.2;
    expect(rows["peru-solar"].generationTotalTWh).toBeCloseTo((rest * 30) / 1e6, 9);
  });

  it("have solar output by day only, and wind by the country's hours", () => {
    const dark = rows["solar-sunny"].generationProfile!.flatMap((gw, hour) => (gw === 0 ? [hour] : []));
    expect(dark).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 23]);
    const [wayra, sanJuan] = ["wind-wayra", "wind-san-juan"].map((id) => rows[id].generationProfile!);
    expect(wayra[20] / wayra[8]).toBeCloseTo(sanJuan[20] / sanJuan[8], 9);
  });

  it("count a plant that stands still for a day as zero, and a day without the companies as a gap", () => {
    const stopped = buildPeruOutput(month((raw, i) => (i === 3 ? without("JOYA SOLAR S.A.C.")(raw) : raw)), {}, now);
    expect(stopped["solar-san-martin"].generationTotalTWh).toBeCloseTo((rows["solar-san-martin"].generationTotalTWh! * 29) / 30, 9);
    const gap = buildPeruOutput(month((raw, i) => (i === 3 ? { ...raw, GraficoPorEmpresa: {} } : raw)), {}, now);
    expect(gap["solar-san-martin"].generationProfile![17]).toBeCloseTo(rows["solar-san-martin"].generationProfile![17], 9);
  });

  it("keep the level of the wind on a day with few half hours", () => {
    // 3 hours from midnight in Lima, 05:00 to 08:00 UTC, and the output by company as on any other day.
    const few = buildPeruOutput(month((raw, i) => (i !== 3 ? raw : {
      ...raw,
      GraficoTipoCombustible: { Series: raw.GraficoTipoCombustible!.Series!.map((series) => (series.Name === "EÓLICA" ? { ...series, Data: series.Data!.slice(0, 6) } : series)) },
    })), {}, now);
    for (const id of ["peru-wind", "wind-wayra"]) {
      for (const hour of [5, 6, 7]) {
        const usual = rows[id].generationProfile![hour];
        expect(Math.abs(few[id].generationProfile![hour] / usual - 1), `${id} at ${hour}:00`).toBeLessThan(0.05);
      }
    }
  });

  const orygenRows = ["peru-solar", "peru-wind", "solar-clemesi", "solar-rubi", "wind-wayra"];
  /** COES leaves Orygen out from this day on, as it would after a change of name. */
  const noOrygenFrom = (first: number) => month((raw, i) => (i >= first ? without("ORYGEN PERU S.A.A.")(raw) : raw));

  it("end with the last day that has their company", () => {
    for (const [id, row] of Object.entries(buildPeruOutput(noOrygenFrom(28), {}, now))) {
      // The rest of the country does not take in the output of the company that is missing.
      row.generationProfile!.forEach((gw, hour) => expect(gw, id).toBeCloseTo(rows[id].generationProfile![hour], 9));
      const daysBack = (Date.parse(rows[id].lastUpdated) - Date.parse(row.lastUpdated)) / 86_400_000;
      expect(daysBack, id).toBe(orygenRows.includes(id) ? 2 : 0);
    }
  });

  it("are whole again once their company's new name stands beside the old one", () => {
    const renamed = month((raw, i) => (i < 20 ? raw : JSON.parse(JSON.stringify(raw).replaceAll("ORYGEN PERU S.A.A.", "NEW NAME S.A."))));
    const plants = Object.fromEntries(Object.entries(PLANTS).map(([id, plant]) => [
      id,
      plant.names[0] === "ORYGEN PERU S.A.A." ? { ...plant, names: [...plant.names, "NEW NAME S.A."] } : plant,
    ]));
    const built = buildPeruOutput(renamed, {}, now, plants);
    for (const [id, row] of Object.entries(built)) expect(row.generationTotalTWh, id).toBeCloseTo(rows[id].generationTotalTWh!, 9);
  });

  it("keep their last good record one by one when less than 27.5 days are left", () => {
    const old: Record<string, RegionData> = Object.fromEntries(Object.entries(rows).map(([id, row]) => [id, { ...row, generationTotalTWh: 7 }]));
    const kept = (days: PeruDay[]) => {
      const built = buildPeruOutput(days, old, now);
      return Object.keys(built).filter((id) => built[id].generationTotalTWh === 7).sort();
    };
    expect(kept(noOrygenFrom(27))).toEqual(orygenRows);
    expect(kept(noOrygenFrom(0))).toEqual(orygenRows);
    // Two days without the company, and a third that was not read.
    expect(kept(noOrygenFrom(28).filter((_, i) => i !== 3))).toEqual(orygenRows);

    const noHalfHours = (fuel: string) => month((raw, i) => (i < 3
      ? { ...raw, GraficoTipoCombustible: { Series: raw.GraficoTipoCombustible!.Series!.filter(({ Name }) => Name !== fuel) } }
      : raw));
    expect(kept(noHalfHours("HÍDRICO"))).toEqual(["peru-hydro"]);
    expect(kept(noHalfHours("EÓLICA"))).toEqual(["peru-wind", ...Object.keys(PLANTS).filter((id) => PLANTS[id].fuel === "wind")].sort());
    expect(() => buildPeruOutput(noOrygenFrom(0), {}, now)).toThrow("peru-solar is short of data");
  });
});
