import { describe, expect, it } from "vitest";
import {
  buildBrazilHydroRegions,
  onsHydroFiles,
  parseOnsHydroCsv,
} from "../../src/data/brazil-hydro.json.js";
import { curtailmentShare } from "../../src/lib/generation-share.js";
import { REGIONS } from "../../src/lib/regions.js";

const HEADER =
  "id_subsistema;nom_subsistema;nom_bacia;nom_rio;nom_agente;nom_reservatorio;cod_usina;din_instante;val_geracao;val_disponibilidade;val_vazaoturbinada;val_vazaovertida;val_vazaovertidanaoturbinavel;val_produtividade;val_folgadegeracao;val_energiavertida;val_vazaovertidaturbinavel;val_energiavertidaturbinavel";

interface Row {
  subsystem?: string;
  basin: string;
  plant: string;
  time?: string;
  generation: number | string;
  spill: number | string;
}

/** Fills the columns the loader ignores with figures that would show if it read them. */
const row = ({ subsystem = "SE", basin, plant, time = "2026-12-01 00:00:00", generation, spill }: Row): string =>
  [subsystem, "X", basin, "RIO", "AGENTE", plant, 1, time, generation, 9999, 9999, 9999, 9999, 0.5, 9999, 9999, 9999, spill].join(";");
const csv = (...rows: Row[]): string => [HEADER, ...rows.map(row)].join("\n");

describe("parseOnsHydroCsv", () => {
  it("sums a basin's plants hour by hour, in UTC", () => {
    const { hours, plants } = parseOnsHydroCsv(csv(
      { basin: "MADEIRA", plant: "JIRAU", generation: 1000, spill: 300 },
      { basin: "JAMARI", plant: "SAMUEL", generation: 50, spill: 10 },
      { basin: "MADEIRA", plant: "JIRAU", time: "2026-12-01 23:00:00", generation: 900, spill: 0 },
    ))["brazil-madeira-hydro"];
    // Brasília is three hours behind UTC, so its last hour of the day is 02:00 UTC tomorrow.
    expect(hours).toEqual([
      { utcTimestamp: "2026-12-01T03:00:00.000Z", spillMw: 310, generationMw: 1050 },
      { utcTimestamp: "2026-12-02T02:00:00.000Z", spillMw: 0, generationMw: 900 },
    ]);
    expect(plants).toEqual(new Set(["JIRAU", "SAMUEL"]));
  });

  it("keeps Itaipu apart from the rest of the Paraná", () => {
    const groups = parseOnsHydroCsv(csv(
      { basin: "PARANA", plant: "ITAIPU", generation: 10000, spill: 3000 },
      { basin: "PARANA", plant: "JUPIA", generation: 800, spill: 40 },
    ));
    expect(groups.itaipu.hours[0].spillMw).toBe(3000);
    expect(groups["brazil-upper-parana-hydro"].hours[0].spillMw).toBe(40);
  });

  it("reads a basin with or without its accents", () => {
    const groups = parseOnsHydroCsv(csv(
      { subsystem: "S", basin: "IGUAÇU", plant: "SEGREDO", generation: 1, spill: 2 },
      { subsystem: "S", basin: "IGUACU", plant: "SALTO CAXIAS", generation: 1, spill: 3 },
    ));
    expect(groups["brazil-iguacu-hydro"].hours[0].spillMw).toBe(5);
  });

  it("files a basin it does not know under its subsystem, and stops at one it cannot place", () => {
    const groups = parseOnsHydroCsv(csv({ subsystem: "N", basin: "TAPAJOS", plant: "NEW", generation: 1, spill: 7 }));
    expect(groups["brazil-tocantins-hydro"].hours[0].spillMw).toBe(7);
    expect(() => parseOnsHydroCsv(csv({ subsystem: "Q", basin: "TAPAJOS", plant: "NEW", generation: 1, spill: 7 })))
      .toThrow(/no region for basin "TAPAJOS"/);
  });

  it("leaves a row without both figures out of both sums, and never reads a blank as zero", () => {
    const { hours } = parseOnsHydroCsv(csv(
      { basin: "XINGU", plant: "BELO MONTE", generation: 500, spill: "" },
      { basin: "XINGU", plant: "BELO MONTE", time: "2026-12-01 01:00:00", generation: "", spill: 20 },
      { basin: "XINGU", plant: "BELO MONTE", time: "2026-12-01 02:00:00", generation: 400, spill: 0 },
    ))["brazil-xingu-hydro"];
    expect(hours).toEqual([{ utcTimestamp: "2026-12-01T05:00:00.000Z", spillMw: 0, generationMw: 400 }]);
  });

  it("stops when a column it needs is gone", () => {
    const renamed = csv({ basin: "XINGU", plant: "BELO MONTE", generation: 1, spill: 1 })
      .replace(";val_energiavertidaturbinavel", ";val_evt");
    expect(() => parseOnsHydroCsv(renamed)).toThrow(/missing val_energiavertidaturbinavel/);
  });
});

describe("onsHydroFiles", () => {
  const files = (iso: string) =>
    onsHydroFiles(new Date(iso)).map(({ url, required }) => [url.slice(-11, -4), required]);

  it("reads the two months the window crosses, and needs both", () => {
    expect(files("2026-12-24T12:00:00Z")).toEqual([["2026_11", true], ["2026_12", true]]);
  });

  it("reads each month once on the 31st", () => {
    expect(files("2026-12-31T12:00:00Z")).toEqual([["2026_11", true], ["2026_12", true]]);
  });

  it("does without the new month's file for its first three days, and no longer", () => {
    expect(files("2027-01-02T12:00:00Z")).toEqual([["2026_11", true], ["2026_12", true], ["2027_01", false]]);
    expect(files("2027-01-04T12:00:00Z")).toEqual([["2026_12", true], ["2027_01", true]]);
  });

  it("crosses the month in Brasília, not in UTC", () => {
    // 02:00 UTC on 1 January is still 31 December there.
    expect(files("2027-01-01T02:00:00Z").at(-1)).toEqual(["2026_12", true]);
  });
});

/** `days` days of every region at a constant output, ending 22 December in Brasília. */
function december(days: number, spill: (plant: string) => number) {
  const plants: Array<[string, string]> = [
    ["MADEIRA", "JIRAU"], ["TELES PIRES", "SINOP"], ["XINGU", "BELO MONTE"], ["JARI", "JARI"],
    ["TOCANTINS", "TUCURUI"], ["SAO FRANCISCO", "XINGO"], ["DOCE", "AIMORES"], ["GRANDE", "FURNAS"],
    ["IGUACU", "SEGREDO"], ["URUGUAI", "ITA"], ["PARANA", "ITAIPU"],
  ];
  const end = Date.UTC(2026, 11, 23);
  const times = Array.from({ length: days * 24 }, (_, i) =>
    new Date(end - (days * 24 - i) * 3_600_000).toISOString().slice(0, 19).replace("T", " "));
  return parseOnsHydroCsv(csv(...plants.flatMap(([basin, plant]) =>
    times.map((time) => ({ basin, plant, time, generation: 1000, spill: spill(plant) })))));
}

describe("buildBrazilHydroRegions", () => {
  it("returns the Brazil hydro regions and Paraguay, all in the region table", () => {
    const ids = Object.keys(buildBrazilHydroRegions([december(30, () => 100)]));
    const inTable = REGIONS.filter((r) => r.id === "paraguay" || /^brazil-.*-hydro$/.test(r.id)).map((r) => r.id);
    expect(new Set(ids)).toEqual(new Set(inTable));
    expect(ids).toHaveLength(12);
  });

  it("totals the 30 days to the newest hour, however much it is given", () => {
    const regions = buildBrazilHydroRegions([december(33, () => 100)]);
    const madeira = regions["brazil-madeira-hydro"];
    // 100 MW × 720 h = 0.072 TWh.
    expect(madeira.totalTWh).toBeCloseTo(0.072, 9);
    expect(madeira.profile).toEqual(new Array(24).fill(0.1));
    expect(madeira.lastUpdated).toBe("2026-12-23T02:00:00.000Z");
    expect(madeira.generationTotalTWh).toBeCloseTo(0.72, 9);
    expect(curtailmentShare(madeira)).toBeCloseTo(0.1, 9);
  });

  it("splits Itaipu equally between Brazil and Paraguay", () => {
    const regions = buildBrazilHydroRegions([december(30, (plant) => (plant === "ITAIPU" ? 3000 : 100))]);
    expect(regions.paraguay.totalTWh).toBeCloseTo(1.5 * 0.72, 9);
    expect(regions.paraguay.totalTWh).toBe(regions["brazil-itaipu-hydro"].totalTWh);
    expect(regions.paraguay.generationTotalTWh).toBeCloseTo(0.36, 9);
    expect(regions.paraguay.sourceNote).toMatch(/Paraguay's half of Itaipu/);
  });

  it("marks a basin with no usable spill as a measured zero, with its generation", () => {
    const xingu = buildBrazilHydroRegions([december(30, (plant) => (plant === "BELO MONTE" ? 0 : 100))])["brazil-xingu-hydro"];
    expect(xingu.wasteStatus).toBe("measured-zero");
    expect(xingu.totalTWh).toBe(0);
    expect(xingu.generationTotalTWh).toBeGreaterThan(0);
    expect(curtailmentShare(xingu)).toBe(0);
  });

  it("reads degraded, and says how old the data is, once ONS is more than three days late", () => {
    const files = [december(30, () => 100)];
    const newestHour = "2026-12-23T02:00:00.000Z";
    const onTime = buildBrazilHydroRegions(files, new Date("2026-12-26T02:00:00Z"));
    const late = buildBrazilHydroRegions(files, new Date("2026-12-26T03:00:00Z"));
    for (const region of Object.values(onTime)) {
      expect(region).toMatchObject({ sourceStatus: "live", lastSuccessAt: "2026-12-26T02:00:00.000Z" });
    }
    for (const region of Object.values(late)) {
      expect(region).toMatchObject({ sourceStatus: "degraded", lastSuccessAt: newestHour, lastUpdated: newestHour });
    }
  });

  it("stops, so the last good copy is served, on a short window or a country-wide zero", () => {
    expect(() => buildBrazilHydroRegions([december(27, () => 100)])).toThrow(/has 648 hours in the last 30 days, needs 660/);
    expect(() => buildBrazilHydroRegions([december(30, () => 0)])).toThrow(/no spill at any plant/);
  });
});
