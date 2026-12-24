import { describe, expect, it } from "vitest";
import {
  buildBrazilHydroRegions,
  MAIN_PLANTS,
  onsHydroFiles,
  parseOnsHydroCsv,
} from "../../src/data/brazil-hydro.json.js";
import { curtailmentShare } from "../../src/lib/generation-share.js";
import { REGIONS } from "../../src/lib/regions.js";
import type { RegionData } from "../../src/lib/types.js";

const HEADER =
  "id_subsistema;nom_subsistema;nom_bacia;nom_rio;nom_agente;nom_reservatorio;cod_usina;din_instante;val_geracao;val_disponibilidade;val_vazaoturbinada;val_vazaovertida;val_vazaovertidanaoturbinavel;val_produtividade;val_folgadegeracao;val_energiavertida;val_vazaovertidaturbinavel;val_energiavertidaturbinavel";

interface Row {
  basin: string;
  plant: string;
  code?: string;
  time?: string;
  generation: number | string;
  spill: number | string;
}

/** Fills the columns the loader ignores with figures that would show if it read them. */
const row = ({ basin, plant, code = plant, time = "2026-12-01 00:00:00", generation, spill }: Row): string =>
  ["X", "X", basin, "RIO", "AGENTE", plant, code, time, generation, 9999, 9999, 9999, 9999, 0.5, 9999, 9999, 9999, spill].join(";");
const csv = (...rows: Row[]): string => [HEADER, ...rows.map(row)].join("\n");
const spills = (rows: Array<{ spillMw: number }>): number[] => rows.map((r) => r.spillMw);

describe("parseOnsHydroCsv", () => {
  it("reads each plant's hours, in UTC", () => {
    const rows = parseOnsHydroCsv(csv(
      { basin: "MADEIRA", plant: "JIRAU", code: "285", generation: 1000, spill: 300 },
      { basin: "JAMARI", plant: "SAMUEL", code: "279", generation: 50, spill: 10 },
      { basin: "MADEIRA", plant: "JIRAU", code: "285", time: "2026-12-01 23:00:00", generation: 900, spill: 0 },
    ))["brazil-madeira-hydro"];
    // Brasília is three hours behind UTC, so its last hour of the day is 02:00 UTC tomorrow.
    expect(rows).toEqual([
      { utcTimestamp: "2026-12-01T03:00:00.000Z", code: "285", plant: "JIRAU", spillMw: 300, generationMw: 1000 },
      { utcTimestamp: "2026-12-01T03:00:00.000Z", code: "279", plant: "SAMUEL", spillMw: 10, generationMw: 50 },
      { utcTimestamp: "2026-12-02T02:00:00.000Z", code: "285", plant: "JIRAU", spillMw: 0, generationMw: 900 },
    ]);
  });

  it("keeps Itaipu apart from the rest of the Paraná, by its code or its name", () => {
    const groups = parseOnsHydroCsv(csv(
      { basin: "PARANA", plant: "ITAIPU", code: "66", generation: 10000, spill: 3000 },
      { basin: "PARANA", plant: "BINACIONAL", code: "66", generation: 10000, spill: 2000 },
      { basin: "PARANA", plant: "UHE ITAIPU", code: "366", generation: 10000, spill: 1000 },
      { basin: "PARANA", plant: "JUPIA", code: "45", generation: 800, spill: 40 },
    ));
    expect(spills(groups.itaipu)).toEqual([3000, 2000, 1000]);
    expect(spills(groups["brazil-upper-parana-hydro"])).toEqual([40]);
  });

  it("reads a basin with or without its accents", () => {
    const groups = parseOnsHydroCsv(csv(
      { basin: "IGUAÇU", plant: "SEGREDO", generation: 1, spill: 2 },
      { basin: "IGUACU", plant: "SALTO CAXIAS", generation: 1, spill: 3 },
    ));
    expect(spills(groups["brazil-iguacu-hydro"])).toEqual([2, 3]);
  });

  it("stops at a basin it does not know, which could be a new name for one it counts", () => {
    expect(() => parseOnsHydroCsv(csv({ basin: "RIO MADEIRA", plant: "JIRAU", generation: 1, spill: 7 })))
      .toThrow(/basin "RIO MADEIRA" \(plant "JIRAU"\) is not in BASINS/);
  });

  it("leaves out a row without both figures, and never reads a blank as zero", () => {
    const rows = parseOnsHydroCsv(csv(
      { basin: "XINGU", plant: "BELO MONTE", generation: 500, spill: "" },
      { basin: "XINGU", plant: "BELO MONTE", time: "2026-12-01 01:00:00", generation: "", spill: 20 },
      { basin: "XINGU", plant: "BELO MONTE", time: "2026-12-01 02:00:00", generation: 400, spill: 0 },
    ))["brazil-xingu-hydro"];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ utcTimestamp: "2026-12-01T05:00:00.000Z", spillMw: 0, generationMw: 400 });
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

/**
 * `days` days of every region at a constant output, ending 22 December in
 * Brasília. `published` can leave out a plant's hours, counted back from the
 * newest (0). The lower Amazon has two plants, every other region one.
 */
function december(
  days: number,
  spill: (plant: string) => number,
  published: (plant: string, hoursAgo: number) => boolean = () => true,
) {
  const plants: Array<[string, string]> = [
    ["MADEIRA", "JIRAU"], ["TELES PIRES", "SINOP"], ["XINGU", "BELO MONTE"], ["JARI", "JARI"], ["ARAGUARI", "CALDEIRAO"],
    ["TOCANTINS", "TUCURUI"], ["SAO FRANCISCO", "XINGO"], ["DOCE", "AIMORES"], ["GRANDE", "FURNAS"],
    ["IGUACU", "SEGREDO"], ["URUGUAI", "ITA"], ["PARANA", "ITAIPU"],
  ];
  const newest = Date.UTC(2026, 11, 22, 23);
  const hoursAgo = Array.from({ length: days * 24 }, (_, i) => days * 24 - 1 - i);
  return parseOnsHydroCsv(csv(...plants.flatMap(([basin, plant]) =>
    hoursAgo.filter((ago) => published(plant, ago)).map((ago) => ({
      basin,
      plant,
      time: new Date(newest - ago * 3_600_000).toISOString().slice(0, 19).replace("T", " "),
      generation: 1000,
      spill: spill(plant),
    })))));
}

/** Only Jari counts as a main plant: the files above do not hold the real ones. */
const mainPlants: typeof MAIN_PLANTS = {
  ...(Object.fromEntries(Object.keys(MAIN_PLANTS).map((group) => [group, {}])) as typeof MAIN_PLANTS),
  "brazil-lower-amazon-hydro": { JARI: "STO ANTONIO DO JARI" },
};
const build = (
  files: Parameters<typeof buildBrazilHydroRegions>[0],
  now?: Date,
  lastGood?: Record<string, RegionData>,
) => buildBrazilHydroRegions(files, { now, lastGood, mainPlants });

describe("buildBrazilHydroRegions", () => {
  it("returns the Brazil hydro regions and Paraguay, all in the region table", () => {
    const ids = Object.keys(build([december(30, () => 100)]));
    const inTable = REGIONS.filter((r) => r.id === "paraguay" || /^brazil-.*-hydro$/.test(r.id)).map((r) => r.id);
    expect(new Set(ids)).toEqual(new Set(inTable));
    expect(ids).toHaveLength(12);
  });

  it("totals the 30 days to the newest hour, however much it is given", () => {
    const regions = build([december(33, () => 100)]);
    const madeira = regions["brazil-madeira-hydro"];
    // 100 MW × 720 h = 0.072 TWh.
    expect(madeira.totalTWh).toBeCloseTo(0.072, 9);
    expect(madeira.profile).toEqual(new Array(24).fill(0.1));
    expect(madeira.lastUpdated).toBe("2026-12-23T02:00:00.000Z");
    expect(madeira.generationTotalTWh).toBeCloseTo(0.72, 9);
    expect(curtailmentShare(madeira)).toBeCloseTo(0.1, 9);
  });

  it("sums a region's plants", () => {
    const regions = build([december(30, (plant) => (plant === "JARI" ? 300 : 100))]);
    const lowerAmazon = regions["brazil-lower-amazon-hydro"];
    expect(lowerAmazon.totalTWh).toBeCloseTo(0.4 * 0.72, 9);
    expect(lowerAmazon.profile[12]).toBeCloseTo(0.4, 9);
    expect(lowerAmazon.generationTotalTWh).toBeCloseTo(2 * 0.72, 9);
    expect(lowerAmazon.sourceNote).toMatch(/, 2 plants on the Jari, /);
  });

  it("splits Itaipu equally between Brazil and Paraguay", () => {
    const regions = build([december(30, (plant) => (plant === "ITAIPU" ? 3000 : 100))]);
    expect(regions.paraguay.totalTWh).toBeCloseTo(1.5 * 0.72, 9);
    expect(regions.paraguay.totalTWh).toBe(regions["brazil-itaipu-hydro"].totalTWh);
    expect(regions.paraguay.generationTotalTWh).toBeCloseTo(0.36, 9);
    expect(regions.paraguay.sourceNote).toMatch(/Paraguay's half of Itaipu/);
  });

  it("marks a basin with no usable spill as a measured zero, with its generation", () => {
    const xingu = build([december(30, (plant) => (plant === "BELO MONTE" ? 0 : 100))])["brazil-xingu-hydro"];
    expect(xingu.wasteStatus).toBe("measured-zero");
    expect(xingu.totalTWh).toBe(0);
    expect(xingu.generationTotalTWh).toBeGreaterThan(0);
    expect(curtailmentShare(xingu)).toBe(0);
  });

  it("reads degraded, and says how old the data is, once ONS is more than three days late", () => {
    const files = [december(30, () => 100)];
    const newestHour = "2026-12-23T02:00:00.000Z";
    const onTime = build(files, new Date("2026-12-26T02:00:00Z"));
    const late = build(files, new Date("2026-12-26T03:00:00Z"));
    for (const region of Object.values(onTime)) {
      expect(region).toMatchObject({ sourceStatus: "live", lastSuccessAt: "2026-12-26T02:00:00.000Z" });
    }
    for (const region of Object.values(late)) {
      expect(region).toMatchObject({ sourceStatus: "degraded", lastSuccessAt: newestHour, lastUpdated: newestHour });
    }
  });

  describe("when the file has gaps", () => {
    const now = new Date("2026-12-24T12:00:00Z");
    /** What an earlier build published, told apart by its total. */
    const lastGood = (age: { hours: number; sourceStatus?: "live" | "degraded" }) =>
      Object.fromEntries(Object.entries(build([december(30, () => 1)], now)).map(([id, region]) => [
        id,
        {
          ...region,
          lastSuccessAt: new Date(now.getTime() - age.hours * 3_600_000).toISOString(),
          sourceStatus: age.sourceStatus ?? "live",
        },
      ]));
    /** A week without a row for one plant, starting four days ago. */
    const weekOff = (name: string) => (plant: string, hoursAgo: number) =>
      plant !== name || hoursAgo < 96 || hoursAgo >= 96 + 168;

    it("keeps one short region on its last good record, and every other region live", () => {
      const files = [december(30, () => 100, weekOff("BELO MONTE"))];
      const previous = lastGood({ hours: 3 });
      const { "brazil-xingu-hydro": xingu, ...others } = build(files, now, previous);
      expect(xingu).toEqual({ ...previous["brazil-xingu-hydro"], sourceStatus: "cached" });
      expect(Object.values(others).map((region) => region.sourceStatus)).toEqual(new Array(11).fill("live"));
    });

    it("does the same when a region's only plant has left the file", () => {
      const files = [december(30, () => 100, (plant) => plant !== "BELO MONTE")];
      const previous = lastGood({ hours: 40 * 24, sourceStatus: "degraded" });
      const { "brazil-xingu-hydro": xingu, ...others } = build(files, now, previous);
      expect(xingu).toEqual(previous["brazil-xingu-hydro"]);
      expect(Object.values(others).map((region) => region.sourceStatus)).toEqual(new Array(11).fill("live"));
    });

    it("keeps both halves of Itaipu on their last good records together", () => {
      const files = [december(30, () => 100, weekOff("ITAIPU"))];
      const previous = lastGood({ hours: 3 });
      const regions = build(files, now, previous);
      for (const id of ["brazil-itaipu-hydro", "paraguay"] as const) {
        expect(regions[id]).toEqual({ ...previous[id], sourceStatus: "cached" });
      }
    });

    it("calls that record degraded once it is a day old, and keeps it degraded if it was", () => {
      const files = [december(30, () => 100, weekOff("BELO MONTE"))];
      const status = (age: Parameters<typeof lastGood>[0]) =>
        build(files, now, lastGood(age))["brazil-xingu-hydro"].sourceStatus;
      expect(status({ hours: 24 })).toBe("cached");
      expect(status({ hours: 25 })).toBe("degraded");
      expect(status({ hours: 3, sourceStatus: "degraded" })).toBe("degraded");
    });

    it("stops when a short region has no last good record", () => {
      expect(() => build([december(30, () => 100, weekOff("BELO MONTE"))], now))
        .toThrow(/brazil-xingu-hydro has 552 hours in 30 days, needs 660, and has no last-good record/);
    });

    it("marks a region degraded, and names the plant, when a gap may hide over 5% of its spill", () => {
      // Caldeirão spills 100 MW and Jari 300: 168 h × 100 hidden, 288,000 − 16,800 MWh published.
      const files = [december(30, (plant) => (plant === "JARI" ? 300 : 100), weekOff("CALDEIRAO"))];
      const region = build(files, now)["brazil-lower-amazon-hydro"];
      expect(region).toMatchObject({ sourceStatus: "degraded", lastSuccessAt: now.toISOString() });
      expect(region.totalTWh).toBeCloseTo(0.2712, 9);
      expect(region.sourceNote).toMatch(
        /The ONS file has hours missing for CALDEIRAO, which may hide about 6% of the spill\. They are not filled in\.$/,
      );
    });

    it("stays live when the plant with the gap spills little or nothing", () => {
      for (const spill of [0, 50]) {
        const files = [december(30, (plant) => (plant === "JARI" ? 300 : spill), weekOff("CALDEIRAO"))];
        const region = build(files, now)["brazil-lower-amazon-hydro"];
        expect(region.sourceStatus).toBe("live");
        expect(region.sourceNote).not.toMatch(/missing/);
      }
    });

    it("counts the hours before a plant's first row in the window, and after its last", () => {
      for (const published of [(ago: number) => ago < 480, (ago: number) => ago >= 240]) {
        const files = [december(30, () => 100, (plant, hoursAgo) => plant !== "CALDEIRAO" || published(hoursAgo))];
        const region = build(files, now)["brazil-lower-amazon-hydro"];
        expect(region.sourceStatus).toBe("degraded");
        expect(region.sourceNote).toMatch(/for CALDEIRAO, which may hide about 17% of the spill/);
      }
    });

    it("does not expect a small plant that is out of the whole window", () => {
      // Its last row is in the files read, but a day before the window starts.
      const files = [december(32, () => 100, (plant, hoursAgo) => plant !== "CALDEIRAO" || hoursAgo >= 744)];
      const region = build(files, now)["brazil-lower-amazon-hydro"];
      expect(region.sourceStatus).toBe("live");
      expect(region.sourceNote).toMatch(/, 1 plant on the Jari, /);
    });

    it("keeps a region degraded for as long as a main plant is out of the file", () => {
      const files = [december(30, () => 100, (plant) => plant !== "JARI")];
      const region = build(files, now)["brazil-lower-amazon-hydro"];
      expect(region).toMatchObject({ sourceStatus: "degraded", lastSuccessAt: now.toISOString() });
      expect(region.sourceNote).toMatch(/The ONS file has hours missing for STO ANTONIO DO JARI\. They are not filled in\.$/);
      expect(region.latestProfile).toBeNull();
    });

    it("counts a main plant short of hours even if it spilled nothing in the rest", () => {
      const status = (missing: number) => {
        const files = [december(30, (plant) => (plant === "JARI" ? 0 : 100), (plant, ago) => plant !== "JARI" || ago >= missing)];
        return build(files, now)["brazil-lower-amazon-hydro"].sourceStatus;
      };
      expect(status(60)).toBe("live");
      expect(status(61)).toBe("degraded");
    });

    it("takes the latest day from before a main plant went quiet", () => {
      const spill = (plant: string) => (plant === "JARI" ? 300 : 100);
      const latest = (files: ReturnType<typeof december>[]) => build(files, now)["brazil-lower-amazon-hydro"].latestProfile;
      const whole = new Array(24).fill(0.4);
      expect(latest([december(30, spill)])).toEqual(whole);
      expect(latest([december(30, spill, (plant, hoursAgo) => plant !== "JARI" || hoursAgo >= 30)])).toEqual(whole);
    });

    it("knows a plant by its code when ONS changes its name", () => {
      const file = december(30, () => 100);
      file["brazil-xingu-hydro"] = file["brazil-xingu-hydro"].map((hour, i) =>
        i < 360 ? hour : { ...hour, plant: "UHE BELO MONTE" });
      const region = build([file], now)["brazil-xingu-hydro"];
      expect(region.sourceStatus).toBe("live");
      expect(region.sourceNote).toMatch(/, 1 plant on the Xingu/);
    });
  });

  it("stops, so the last good snapshot is served, when the files as a whole cannot be right", () => {
    expect(() => build([december(27, () => 100)])).toThrow(/every region has under 660 hours/);
    expect(() => build([december(30, () => 0)])).toThrow(/no spill at any plant/);
  });
});

describe("MAIN_PLANTS", () => {
  it("names every region's main plants, each once", () => {
    const codes = Object.values(MAIN_PLANTS).flatMap((plants) => Object.keys(plants));
    expect(Object.values(MAIN_PLANTS).every((plants) => Object.keys(plants).length > 0)).toBe(true);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toHaveLength(43);
  });

  it("is what the loader checks a region against", () => {
    const { paraguay } = buildBrazilHydroRegions([december(30, () => 100)]);
    expect(paraguay.sourceNote).toMatch(/hours missing for ITAIPU\./);
  });
});
