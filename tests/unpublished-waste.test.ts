import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { ZONES } from "../src/data/entsoe.json";
import { buildAllStatics } from "../src/data/statics.json";
import { REGIONS } from "../src/lib/regions";
import { UNPUBLISHED_WASTE_IDS } from "../src/lib/unpublished-waste";
import { snapshotRecords } from "./lib/snapshot-records";

describe("regions without a waste figure", () => {
  it("are the ones whose loader serves the waste as unpublished", () => {
    const served = [...snapshotRecords(), ...Object.values(buildAllStatics())]
      // India's other cuts have a published volume for the first half of the year, so the region has a figure.
      .filter((record) => record.wasteStatus === "unpublished" && record.annualWasteTWh === undefined)
      .map((record) => record.regionId);
    // The committed ENTSO-E snapshot is older than its zones without a waste figure.
    const zones = ZONES.filter((zone) => "wasteStatus" in zone && zone.wasteStatus === "unpublished")
      .map((zone) => zone.id);
    expect([...UNPUBLISHED_WASTE_IDS].sort()).toEqual([...new Set([...served, ...zones])].sort());
  });

  it("have no figure in any committed copy, left-over ones included", () => {
    const withFigure = snapshotRecords().filter((record) => UNPUBLISHED_WASTE_IDS.has(record.regionId) && record.totalTWh > 0);
    expect(withFigure.map((record) => record.regionId)).toEqual([]);
  });

  it("are all in the estimated tier, so none of them counts as measured", () => {
    const rows = REGIONS.filter((region) => UNPUBLISHED_WASTE_IDS.has(region.id));
    expect(rows).toHaveLength(UNPUBLISHED_WASTE_IDS.size);
    expect(rows.filter((region) => region.tier !== "estimated").map((region) => region.id)).toEqual([]);
  });

  it("are as many as the methodology says", () => {
    const methodology = readFileSync(join(__dirname, "../src/methodology.md"), "utf8");
    expect(methodology).toContain(`${UNPUBLISHED_WASTE_IDS.size} of them have no waste figure`);
    // The others in the tier have one.
    const estimated = REGIONS.filter((region) => region.tier === "estimated");
    const withFigure = estimated.length - UNPUBLISHED_WASTE_IDS.size;
    expect(methodology).toContain(`The other ${withFigure} T3 regions have a figure`);
    const uncertainty = readFileSync(join(__dirname, "../docs/methodology/uncertainty.md"), "utf8");
    expect(uncertainty).toContain(`The other ${withFigure} use five shape families`);
  });
});
