import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildChinaHydro, newestRiverRates, PROVINCE_RIVERS, RIVERS_PATH } from "../../src/data/china-hydro.json";
import { regionIdFor } from "../../src/lib/chinaParse";
import { REGIONS } from "../../src/lib/regions";
import { HYDRO_SEASONAL_SHARES, seasonalScaleFactor } from "../../src/lib/typical-profiles";

const NOW = new Date("2026-12-25T00:00:00Z");
const PROVINCES = Object.keys(PROVINCE_RIVERS);
const RIVERS = readFileSync(RIVERS_PATH, "utf8");

/** The twelve months to 2026-11, oldest first. */
const YEAR = ["2025-12", ...Array.from({ length: 11 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`)];

/** Ember's columns, as far as the parser reads them. Every province makes 1 TWh in every month, 3 in the last. */
function ember(change: (province: string, month: string) => number | string | null = () => null, months = YEAR): string {
  const rows = PROVINCES.flatMap((province) =>
    months.map((month) => {
      const twh = change(province, month) ?? (month === months.at(-1) ? 3 : 1);
      return `China,CHN,${province},XX,${month}-01,Hydro,False,${twh}`;
    }),
  );
  return ["Area,ISO 3 code,Province,Province code,Date,Electricity source,Is aggregated source,Generation (TWh)", ...rows].join("\n");
}

describe("China's hydro by province", () => {
  const data = buildChinaHydro(ember(), RIVERS, NOW);

  it("has every hydro row of China but Sichuan's", () => {
    const rows = REGIONS.filter((r) => r.country === "CHN" && r.kind === "hydro" && r.id !== "sichuan").map((r) => r.id);
    expect(Object.keys(data).sort()).toEqual(rows.sort());
    for (const [id, record] of Object.entries(data)) expect(record.regionId).toBe(id);
  });

  it("serves the newest month as thirty days of output, flat over the day", () => {
    const { generationTotalTWh, generationProfile, lastUpdated } = data["china-hunan-hydro"];
    expect(generationTotalTWh).toBeCloseTo(3, 10); // November has thirty days
    expect(generationProfile).toHaveLength(24);
    expect((generationProfile![0] * 720) / 1000).toBeCloseTo(3, 10);
    expect(lastUpdated).toBe("2026-11-30T00:00:00.000Z");

    const october = buildChinaHydro(ember(undefined, ["2025-11", ...YEAR.slice(0, -1)]), RIVERS, NOW);
    expect(october["china-hunan-hydro"].generationTotalTWh).toBeCloseTo((3 * 30) / 31, 10);
  });

  it("estimates the spill from a year's output and the newest rate of the river, by season", () => {
    // 14 TWh made with 98.44% of the usable water; the 30 days before 25 December get their share.
    const factor = seasonalScaleFactor(HYDRO_SEASONAL_SHARES.sichuan, NOW);
    const spilled = (14 * (100 - 98.44)) / 98.44;
    expect(data["qinghai-hydro"].totalTWh).toBeCloseTo(((spilled * 30) / 365) * factor, 10);
    expect(data["qinghai-hydro"].generationBasis).toBe("derived-from-generation");

    const august = buildChinaHydro(ember(), RIVERS, new Date("2026-08-31T00:00:00Z"));
    expect(august["qinghai-hydro"].totalTWh).toBeGreaterThan(10 * data["qinghai-hydro"].totalTWh);
    expect(august["qinghai-hydro"].generationTotalTWh).toBe(data["qinghai-hydro"].generationTotalTWh);
    // The year is the same in both, and the record says so.
    for (const built of [data, august]) expect(built["qinghai-hydro"].annualWasteTWh).toBeCloseTo(spilled, 10);
  });

  it("takes the mean of Yunnan's two rivers", () => {
    const lost = (["Lancang", "Jinsha (middle and lower)"] as const)
      .map((river) => newestRiverRates(RIVERS).get(river)!.utilisation)
      .map((u) => (100 - u) / u);
    const qinghai = (100 - 98.44) / 98.44;
    expect(data["yunnan-hydro"].totalTWh / data["qinghai-hydro"].totalTWh).toBeCloseTo((lost[0] + lost[1]) / 2 / qinghai, 6);
  });

  it("serves a year without spill where the river used all its water, as in 2023", () => {
    const rivers = RIVERS.trim().split("\n").filter((line) => !/,(2024|2025),/.test(line)).join("\n");
    const record = buildChinaHydro(ember(), rivers, NOW)["qinghai-hydro"];
    expect(record.sourceNote).toContain("100% in 2023");
    expect([record.totalTWh, record.peakGW, record.annualWasteTWh]).toEqual([0, 0, 0]);
    expect(record.wasteStatus).toBeUndefined();
  });

  it("claims no waste where the table has no river of the province", () => {
    const without = PROVINCES.filter((province) => PROVINCE_RIVERS[province].length === 0);
    expect(without).toHaveLength(15);
    for (const province of without) {
      const record = data[regionIdFor(province, "hydro")];
      expect(record.wasteStatus, province).toBe("unpublished");
      expect(record.totalTWh, province).toBe(0);
      expect(record.generationBasis, province).toBeUndefined();
      expect(record.annualWasteTWh, province).toBeUndefined();
    }
    const withRiver = PROVINCES.filter((province) => PROVINCE_RIVERS[province].length > 0);
    for (const province of withRiver) {
      expect(data[regionIdFor(province, "hydro")].wasteStatus, province).toBeUndefined();
    }
  });

  it("passes over an empty newest month and stops at a gap", () => {
    const longer = ["2025-11", ...YEAR];
    const empty = buildChinaHydro(ember((_, month) => (month === "2026-11" ? "" : null), longer), RIVERS, NOW);
    expect(empty["china-hunan-hydro"].lastUpdated).toBe("2026-10-31T00:00:00.000Z");
    expect(() => buildChinaHydro(ember((_, month) => (month === "2026-05" ? "" : null), longer), RIVERS, NOW))
      .toThrow(/twelve months in a row of hydro in Yunnan/);
    expect(() => buildChinaHydro(ember((province) => (province === "Hubei" ? "" : null)), RIVERS, NOW)).toThrow(/Hubei/);
  });

  it("says when Ember has stopped adding months", () => {
    expect(data["yunnan-hydro"].sourceStatus).toBeUndefined();
    const late = buildChinaHydro(ember(), RIVERS, new Date("2027-04-01T00:00:00Z"));
    expect(late["yunnan-hydro"].sourceStatus).toBe("degraded");
    expect(late["china-hunan-hydro"].sourceStatus).toBe("degraded");
  });
});

describe("the regulator's river table", () => {
  it("has the same eight rivers in every year, each with its source", () => {
    const lines = RIVERS.trim().split("\n").slice(1).map((line) => line.split(","));
    const years = new Map<string, string[]>();
    for (const [river, , year, , url] of lines) {
      years.set(year, [...(years.get(year) ?? []), river].sort());
      expect(url, `${river} ${year}`).toMatch(/^https:\/\//);
    }
    expect([...years.keys()]).toEqual(["2020", "2021", "2022", "2023", "2024", "2025"]);
    for (const rivers of years.values()) expect(rivers).toEqual(years.get("2025"));
    expect(new Set(years.get("2025")).size).toBe(8);
  });

  it("gives a rate for every river that a province uses, from its newest year", () => {
    const rates = newestRiverRates(RIVERS);
    for (const river of Object.values(PROVINCE_RIVERS).flat()) expect(rates.get(river)?.year, river).toBe(2025);
    expect(rates.get("Yellow (upper)")).toEqual({ year: 2025, utilisation: 98.44 });
  });

  it("refuses a rate that is no percentage", () => {
    const table = (pct: string) => `river,river_zh,year,utilisation_pct\nWu,乌江,2026,${pct}`;
    expect(newestRiverRates(table("99.5")).get("Wu")?.utilisation).toBe(99.5);
    for (const pct of ["", "0", "100.4", "99.5%"]) expect(() => newestRiverRates(table(pct)), pct).toThrow(/cannot read/);
  });
});
