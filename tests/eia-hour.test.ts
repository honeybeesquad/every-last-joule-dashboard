/**
 * The EIA stamps an hour with the time it ends, and profiles here file a point
 * under the hour it starts. Until December 2026 the stamp was used as it came,
 * so 64 US regions had their whole daily shape an hour late.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseCaisoPerFuel } from "../src/data/caiso.json";
import { parseErcotPerFuel } from "../src/data/ercot.json";
import { eiaHourStartUtc, parseEiaIsoRegion, parseEiaIsoRegionPerFuel, type EiaIsoConfig } from "../src/lib/eia-iso";

const row = (fueltype: string) => ({
  response: { total: 1, data: [{ period: "2026-12-22T19", respondent: "TEST", fueltype, value: "100" }] },
});
const config: EiaIsoConfig = {
  regionId: "test",
  respondent: "TEST",
  displayName: "Test",
  windRate: 0.05,
  solarRate: 0.05,
};
/** The hours of a profile that carry anything. */
const hoursOf = (profile: number[] | null | undefined) => (profile ?? []).flatMap((gw, hour) => (gw > 0 ? [hour] : []));

describe("EIA hour stamps", () => {
  it("name the end of the hour, so the hour starts one earlier", () => {
    expect(eiaHourStartUtc("2026-12-22T19")).toBe("2026-12-22T18:00:00.000Z");
    expect(eiaHourStartUtc("2027-01-01T00")).toBe("2026-12-31T23:00:00.000Z");
  });

  it("are read that way by every parser, for curtailment and for generation", () => {
    const perFuel = parseEiaIsoRegionPerFuel(config, row("WND"), row("SUN"));
    expect(hoursOf(perFuel.wind.profile)).toEqual([18]);
    expect(hoursOf(perFuel.solar.profile)).toEqual([18]);
    expect(hoursOf(perFuel.wind.generationProfile)).toEqual([18]);
    expect(hoursOf(perFuel.solar.generationProfile)).toEqual([18]);
    expect(hoursOf(parseEiaIsoRegion(config, row("WND"), row("SUN")).profile)).toEqual([18]);
    expect(hoursOf(parseErcotPerFuel(row("WND"))["ercot-west-wind"].profile)).toEqual([18]);
    expect(hoursOf(parseCaisoPerFuel(row("SUN")).solar.profile)).toEqual([18]);
  });

  it("put a month of Californian solar around solar noon", () => {
    const file = fileURLToPath(new URL("./fixtures/caiso-eia-solar.json", import.meta.url));
    const { profile } = parseCaisoPerFuel(JSON.parse(readFileSync(file, "utf8"))).solar;
    // Output from 13:00 UTC to 02:00 UTC the next day, counted from 08:00 UTC.
    const day = profile.map((_, i) => profile[(i + 8) % 24]);
    const centre = 8 + day.reduce((sum, gw, i) => sum + gw * (i + 0.5), 0) / day.reduce((sum, gw) => sum + gw, 0);
    // Solar noon at 118.5° W is 19:54 UTC. Read as hour starts, the stamps give 20:52.
    expect(centre).toBeGreaterThan(19.4);
    expect(centre).toBeLessThan(20.4);
  });
});
