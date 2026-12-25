import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { buildPeruRegions, OWN_REGION_COMPANIES, parseCoesGeneration } from "../../src/data/peru.json";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(
  readFileSync(join(__dirname, "../fixtures/peru-sample.json"), "utf8"),
);

describe("peru parser (COES proxy)", () => {
  it("returns non-empty hydro+solar+wind points", () => {
    const result = parseCoesGeneration(fixture);
    const total = result.hydroPoints.length + result.solarPoints.length + result.windPoints.length;
    expect(total).toBeGreaterThan(0);
    expect(result.solarPoints).toHaveLength(24);
  });

  it("produces non-negative curtailed MW values across all fuels", () => {
    const result = parseCoesGeneration(fixture);
    for (const pt of result.hydroPoints) expect(pt.mw).toBeGreaterThanOrEqual(0);
    for (const pt of result.solarPoints) expect(pt.mw).toBeGreaterThanOrEqual(0);
    for (const pt of result.windPoints) expect(pt.mw).toBeGreaterThanOrEqual(0);
  });

  it("contains some non-zero renewable signal across at least one fuel", () => {
    const result = parseCoesGeneration(fixture);
    const hasSignal =
      result.hydroPoints.some((p) => p.mw > 0) ||
      result.solarPoints.some((p) => p.mw > 0) ||
      result.windPoints.some((p) => p.mw > 0);
    expect(hasSignal).toBe(true);
  });

  it("reads the day's solar and wind output of each company", () => {
    const { solar, wind } = parseCoesGeneration(fixture).mwhByCompany;
    expect(solar.get("KALLPA GENERACION S.A.")).toBe(1672.83);
    expect(wind.get("ENGIE ENERGIA PERU S.A.A.")).toBe(5035.35);
    // The companies add up to the national wind series.
    const national = parseCoesGeneration(fixture).windPoints.reduce((sum, p) => sum + p.mw / 0.02 / 2, 0);
    expect([...wind.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(national, 1);
  });

  it("redistributes Peru solar curtailment into daylight-only local hours", () => {
    const result = parseCoesGeneration(fixture);
    const localHour = (iso: string) => {
      const utcHour = new Date(iso).getUTCHours();
      return (utcHour + 24 - 5) % 24;
    };

    expect(result.solarPoints.some((p) => p.mw > 0)).toBe(true);
    for (const pt of result.solarPoints) {
      const hour = localHour(pt.utcTimestamp);
      if (hour < 6 || hour >= 19) expect(pt.mw).toBe(0);
    }
  });
});

describe("buildPeruRegions", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  const OWN_SOLAR = Object.fromEntries(Object.keys(OWN_REGION_COMPANIES.solar).map((name) => [name, 1_000]));
  const OWN_WIND = Object.fromEntries(Object.keys(OWN_REGION_COMPANIES.wind).map((name) => [name, 1_000]));
  const companies = (fuel: string, mwh: Record<string, number>) =>
    Object.entries(mwh).map(([Name, Valor]) => ({ Name, Data: [{ Nombre: fuel, Valor }] }));

  /** `count` days up to 23 December with the same output (MWh a day) by company, spread evenly over the half hours. */
  const daysOf = (solar: Record<string, number>, wind: Record<string, number>, count = 30) =>
    Array.from({ length: count }, (_, i) => {
      const midnight = Date.UTC(2026, 11, 24 - count + i);
      const flat = (Name: string, mw: number) => ({
        Name,
        Data: Array.from({ length: 48 }, (_, h) => ({
          Nombre: new Date(midnight + (h + 1) * 1_800_000).toISOString().slice(0, 19).replaceAll("-", "/").replace("T", " "),
          Valor: mw,
        })),
      });
      const windMwh = Object.values(wind).reduce((a, b) => a + b, 0);
      const date = new Date(midnight);
      return parseCoesGeneration({
        GraficoPorEmpresa: { SeriesAdicional: [...companies("SOLAR", solar), ...companies("EÓLICA", wind)] },
        GraficoTipoCombustible: { Series: [flat("EÓLICA", windMwh / 24), flat("HÍDRICO", 3_000)] },
      }, { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() });
    });
  const solar = { ...OWN_SOLAR, "PANAMERICANA  SOLAR SAC. ": 2_000 };
  const wind = { ...OWN_WIND, "PARQUE EOLICO MARCONA S.A.C.": 1_000 };

  it("knows each company with a plant shown on its own by the name COES gives it", () => {
    const { mwhByCompany } = parseCoesGeneration(fixture);
    for (const fuel of ["solar", "wind"] as const) {
      for (const name of Object.keys(OWN_REGION_COMPANIES[fuel])) expect(mwhByCompany[fuel].get(name), name).toBeGreaterThan(0);
    }
  });

  it("takes those plants off the national solar and wind rows, so that none counts twice", () => {
    const regions = buildPeruRegions(daysOf(solar, wind), now);
    // A day, over 30 days, at 2%: Panamericana's 2,000 MWh, and Wayra Solar's 94.2 MW of Orygen's 354.2.
    expect(regions["peru-solar"].totalTWh).toBeCloseTo(((2_000 + (1_000 * 94.2) / 354.2) * 30 * 0.02) / 1e6, 12);
    expect(regions["peru-solar"].sourceNote).toContain("(72% of the output) are left out");
    // Marcona, and Talara's 30.9 MW of Energía Eólica's 114.1.
    expect(regions["peru-wind"].totalTWh).toBeCloseTo(((1_000 + (1_000 * 30.9) / 114.1) * 30 * 0.02) / 1e6, 12);
    expect(regions["peru-hydro"].totalTWh).toBeCloseTo((3_000 * 24 * 30 * 0.02) / 1e6, 12);
    expect(regions["peru-hydro"].sourceNote).not.toContain("left out");
  });

  it("follows the season in both parts (regression: the plants' output of June to August came off every month)", () => {
    const calm = Object.fromEntries(Object.entries(wind).map(([name, mwh]) => [name, mwh / 2]));
    const [windy, quiet] = [wind, calm].map((mwh) => buildPeruRegions(daysOf(solar, mwh), now)["peru-wind"].totalTWh);
    expect(quiet).toBeCloseTo(windy / 2, 12);
  });

  it("keeps the last good record of a fuel when one of the companies is gone from the answers", () => {
    const renamed = Object.fromEntries(Object.entries(solar)
      .map(([name, mwh]) => [name.replace("KALLPA GENERACION", "KALLPA ENERGIA"), mwh]));
    const before = buildPeruRegions(daysOf(solar, wind), now);
    const regions = buildPeruRegions(daysOf(renamed, wind), now, before);
    expect(regions["peru-solar"]).toEqual({ ...before["peru-solar"], sourceStatus: "cached" });
    expect(regions["peru-wind"]).toEqual(before["peru-wind"]);
    expect(() => buildPeruRegions(daysOf(renamed, wind), now)).toThrow("peru-solar has no output under the name KALLPA GENERACION S.A.");
  });

  it("does not pass for 30 days when COES answers for fewer", () => {
    expect(() => buildPeruRegions(daysOf(solar, wind, 27), now)).toThrow("a 30-day total needs 660");
  });
});
