import { describe, expect, it } from "vitest";
import { parseEiaIsoRegionPerFuel, type EIAResponse, type EiaIsoConfig } from "../../src/lib/eia-iso";
import { EIA_VRE_BA_CONFIGS, WESTERN_MARKET, buildEiaVreBasData, rowsOf } from "../../src/data/eia-vre-bas.json";
import { generationGWAtHour } from "../../src/lib/calc";
import { REGIONS } from "../../src/lib/regions";
import { rowSource } from "../../src/lib/source-provenance";
import { isTsoCollected, showsWastePillar, unpublishedEmptyRegion } from "../../src/lib/waste-status";
import { UNPUBLISHED_WASTE_IDS } from "../../src/lib/unpublished-waste";
import { yearlyFleet } from "../../src/lib/yearly-output";

function makeEia(value: number): EIAResponse {
  return {
    response: {
      total: 1,
      data: [{ period: "2026-09-01T12", respondent: "TVA", fueltype: "WND", value: String(value) }],
    },
  };
}

describe("unpublished EIA-930 VRE BAs", () => {
  const config: EiaIsoConfig = {
    regionId: "tva",
    respondent: "TVA",
    displayName: "TVA",
    windRate: 0,
    solarRate: 0,
    wasteMode: "unpublished",
  };

  it("collects generation and leaves waste unpublished", () => {
    const { wind, solar } = parseEiaIsoRegionPerFuel(config, makeEia(1000), makeEia(500));
    expect(wind.wasteStatus).toBe("unpublished");
    expect(solar.wasteStatus).toBe("unpublished");
    expect(wind.profile.every((v) => v === 0)).toBe(true);
    expect(wind.generationTotalTWh).toBeGreaterThan(0);
    expect(solar.generationTotalTWh).toBeGreaterThan(0);
    expect(showsWastePillar(wind)).toBe(false);
    expect(isTsoCollected(wind)).toBe(true);
  });

  it("lists the Wave-1 BAs including TVA and Florida FRCC", () => {
    const ids = EIA_VRE_BA_CONFIGS.map((c) => c.regionId);
    expect(ids).toEqual(expect.arrayContaining(["tva", "fpl", "fpc", "tec", "nevp"]));
    const western = Object.values(WESTERN_MARKET).map(({ windRate }) => windRate);
    expect(EIA_VRE_BA_CONFIGS.every((c) => c.wasteMode === "unpublished" || western.includes(c.windRate as number))).toBe(true);
  });

  it("does not list SPA: EIA-930 carries only hydro for it, so it has no wind or solar to collect", () => {
    // Checked against EIA-930 on 30 Sep 2026: SPA's hourly fuel-type rows are all
    // WAT (hydro), and a query for its WND or SUN rows over 2015-2026 returns
    // none. Listed, it hit the retired-feed guard in eia-iso.ts on every build.
    expect(EIA_VRE_BA_CONFIGS.map((c) => c.regionId)).not.toContain("spa");
    expect(REGIONS.filter((r) => r.id.startsWith("spa-"))).toEqual([]);
  });

  it("has a region for every row of a listed BA", () => {
    const ids = new Set(REGIONS.map((r) => r.id));
    for (const [id] of EIA_VRE_BA_CONFIGS.flatMap(rowsOf)) expect(ids.has(id), id).toBe(true);
  });

  it("gives a BA a row for each fuel, or for its only one", () => {
    expect(rowsOf(config)).toEqual([["tva-wind", "wind"], ["tva-solar", "solar"]]);
    expect(rowsOf({ ...config, only: "solar" })).toEqual([["tva-solar", "solar"]]);
  });

  it("says that a grid has no plant of a fuel that the EIA never shows there, or has the plant's yearly output", () => {
    const never = EIA_VRE_BA_CONFIGS.flatMap(({ regionId, lacks }) => (lacks ? [`${regionId}-${lacks}`] : []));
    expect(never).toHaveLength(14);
    const withoutPlant = never.filter((id) => /(no|last) wind farm of 1 MW or more/.test(rowSource(id)));
    expect(never.filter((id) => !yearlyFleet(id))).toEqual(withoutPlant);
  });

  it("shows Avangrid's wind and solar farms in one row, because the EIA calls both wind", async () => {
    const fetchPair = async (ba: EiaIsoConfig) => parseEiaIsoRegionPerFuel(ba, makeEia(1000), makeEia(500));
    const rows = await buildEiaVreBasData({ fetchPair, lastGood: {} });
    expect(rows["avrn-wind"]).toBeUndefined();
    expect(rows["avrn-solar"]).toBeUndefined();
    expect(rows.avrn.regionId).toBe("avrn");
    expect(rows.avrn.generationTotalTWh).toBe(rows["tva-wind"].generationTotalTWh);
    expect(rows.avrn.sourceNote).toContain("EIA AVRN wind and solar (both filed under wind) × 0.2%");
    expect(rows["tva-wind"].sourceNote).toContain("Hourly wind output of");
    expect(rows["tva-wind"].sourceNote).toContain("(Form EIA-930, TVA)");
    expect(REGIONS.find((r) => r.id === "avrn")!.kind).toBe("mixed");
  });
});

describe("the grids of the western market", () => {
  // The EIA has no wind for El Paso Electric.
  const fetchPair = async (ba: EiaIsoConfig) => parseEiaIsoRegionPerFuel(ba, makeEia(ba.regionId === "epe" ? 0 : 1000), makeEia(500));

  it("have their region's share of the output as the loss, and are T1b", async () => {
    const rows = await buildEiaVreBasData({ fetchPair, lastGood: {} });
    const share = (id: string) => rows[id].totalTWh / rows[id].generationTotalTWh!;
    expect(share("pnm-wind")).toBeCloseTo(272 / 11_084, 10);
    expect(share("pnm-solar")).toBeCloseTo(383 / 25_458, 10);
    expect(share("pace-wind")).toBeCloseTo(202 / 20_917, 10);
    expect(share("bpa-solar")).toBeCloseTo(0.3 / 1_533, 10);
    expect(rows["bpa-solar"].sourceNote).toContain("solar × 0.02%");
    expect(rows["pnm-wind"].confidenceTier).toBe("T1b-live-domestic-anchored");
    expect(rows["ldwp-solar"].wasteStatus).toBe("unpublished");
    expect(rows["ldwp-solar"].confidenceTier).toBe("T3-modelled");
  });

  it("are the rows that have the tier of a loss, and no others", async () => {
    const rows = await buildEiaVreBasData({ fetchPair, lastGood: {} });
    const withLoss = Object.values(rows).filter(showsWastePillar).map(({ regionId }) => regionId);
    expect(withLoss).toHaveLength(28);
    const tiers = REGIONS.filter(({ id }) => id in rows && !UNPUBLISHED_WASTE_IDS.has(id));
    expect(tiers.map(({ id }) => id).sort()).toEqual(withLoss.sort());
    expect(new Set(tiers.map(({ tier }) => tier))).toEqual(new Set(["live-domestic-anchored"]));
  });

  it("never stand on an old copy from before they had a loss", async () => {
    const now = () => new Date("2026-12-29T12:00:00Z");
    const down = async (): Promise<never> => { throw new Error("HTTP 503"); };
    const up = async (ba: EiaIsoConfig) => (ba.regionId === "tva" ? fetchPair(ba) : down());
    const copy = (await buildEiaVreBasData({ fetchPair, lastGood: {} }))["pnm-wind"];
    const recent = { ...copy, lastSuccessAt: "2026-12-28T12:00:00Z" };
    const served = await buildEiaVreBasData({ fetchPair: up, lastGood: { "pnm-wind": recent }, now });
    expect(served["pnm-wind"]).toMatchObject({ totalTWh: copy.totalTWh, sourceStatus: "degraded" });
    const old = await buildEiaVreBasData({ fetchPair: up, lastGood: { "pnm-wind": { ...recent, totalTWh: 0, wasteStatus: "unpublished" } }, now });
    expect(old["pnm-wind"]).toMatchObject({ wasteStatus: "unpublished", confidenceTier: "T3-modelled" });
    expect(old["pnm-wind"].generationTotalTWh).toBeUndefined();
    expect(old["pnm-wind"].sourceNote).toContain("The loss is a share of the output, so there is none either.");
  });
});

describe("wasteStatus helpers", () => {
  it("unpublished empty regions still carry a generation profile", () => {
    const data = unpublishedEmptyRegion("kauai", "grid marker");
    expect(data.wasteStatus).toBe("unpublished");
    expect(isTsoCollected(data)).toBe(true);
    expect(generationGWAtHour(data, 12)).toBe(0);
  });
});
