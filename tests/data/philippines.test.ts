import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildPhilippinesFromRtdCsv,
  iemopFuel,
  isPhilippineNight,
  parseIemopLocalTimestamp,
  parseIemopRtdCsv,
} from "../../src/data/philippines.json";

function rtdFixture(): string {
  const header =
    "RUN_TIME,MKT_TYPE,TIME_INTERVAL,REGION_NAME,RESOURCE_NAME,RESOURCE_TYPE,SCHED_MW,PRICE";
  const rows = [header];
  for (let h = 0; h < 24; h++) {
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    const ampm = h < 12 ? "AM" : "PM";
    const ts = `9/19/2026 ${hour12}:00:00 ${ampm}`;
    const solarMw = Math.max(0, Math.cos(((h - 12) / 12) * Math.PI)) ** 1.8 * 800;
    const windMw = 30 + 10 * Math.sin((h / 24) * Math.PI * 2);
    rows.push(`x,RTD,${ts},CLUZ,01AGROSOL_G01,G,${solarMw.toFixed(2)},0`);
    rows.push(`x,RTD,${ts},CLUZ,01BALWIND_G01,G,${windMw.toFixed(2)},0`);
    rows.push(`x,RTD,${ts},CLUZ,01BTSOLEN_BAT,G,5,0`);
  }
  return rows.join("\n");
}

describe("philippines IEMOP RTD", () => {
  it("parses PH local 12-hour timestamps to UTC", () => {
    expect(parseIemopLocalTimestamp("9/19/2026 12:00:00 PM")).toBe("2026-09-19T04:00:00.000Z");
    expect(parseIemopLocalTimestamp("9/19/2026 12:00:00 AM")).toBe("2026-09-18T16:00:00.000Z");
  });

  it("classifies SOL/WIND and skips batteries", () => {
    expect(iemopFuel("01AGROSOL_G01")).toBe("solar");
    expect(iemopFuel("01BALWIND_G01")).toBe("wind");
    expect(iemopFuel("01BTSOLEN_BAT")).toBeNull();
  });

  it("emits unpublished waste and measured generation", () => {
    const data = buildPhilippinesFromRtdCsv(rtdFixture());
    const solar = data["philippines-solar"];
    const wind = data["philippines-wind"];
    expect(solar.wasteStatus).toBe("unpublished");
    expect(wind.wasteStatus).toBe("unpublished");
    expect(solar.profile.every((v) => v === 0)).toBe(true);
    expect(solar.totalTWh).toBe(0);
    expect(solar.generationTotalTWh).toBeGreaterThan(0);
    expect(wind.generationTotalTWh).toBeGreaterThan(0);
    expect(solar.confidenceTier).toBe("T3-modelled");
    const peakHour = solar.generationProfile!.indexOf(Math.max(...solar.generationProfile!));
    expect(peakHour).toBeGreaterThanOrEqual(3);
    expect(peakHour).toBeLessThanOrEqual(5);
  });

  it("sums plants at the same interval", () => {
    const { solar } = parseIemopRtdCsv(rtdFixture());
    expect(solar.length).toBe(24);
  });

  it("knows day from night in December and June", () => {
    // Manila sunset: 17:27 PHT on 15 Dec, 18:27 PHT on 21 Jun.
    expect(isPhilippineNight("2026-12-15T09:15:00.000Z")).toBe(false); // 17:15
    expect(isPhilippineNight("2026-12-15T10:00:00.000Z")).toBe(true); // 18:00
    expect(isPhilippineNight("2026-06-21T10:15:00.000Z")).toBe(false); // 18:15
    expect(isPhilippineNight("2026-06-21T11:00:00.000Z")).toBe(true); // 19:00
    expect(isPhilippineNight("2026-12-15T04:00:00.000Z")).toBe(false); // noon
    expect(isPhilippineNight("2026-12-15T16:00:00.000Z")).toBe(true); // midnight
  });

  it("counts a solar-plus-storage plant by day but not after dark, and leaves wind alone", () => {
    const csv = [
      "RUN_TIME,MKT_TYPE,TIME_INTERVAL,REGION_NAME,RESOURCE_NAME,RESOURCE_TYPE,SCHED_MW,LMP",
      "x,RTD,12/15/2026 12:00:00 PM,CLUZ,01TERRASOL_G01,G,600,0",
      "x,RTD,12/15/2026 8:00:00 PM,CLUZ,01TERRASOL_G01,G,650,0",
      "x,RTD,12/15/2026 8:00:00 PM,CLUZ,01BALWIND_G01,G,40,0",
    ].join("\n");
    const { solar, wind } = parseIemopRtdCsv(csv);
    expect(solar.map((p) => p.mw)).toEqual([600, 0]);
    expect(wind.map((p) => p.mw)).toEqual([40]);
  });

  it("ships a last-good snapshot that is IEMOP data, not this file's fixture", () => {
    const snapshot = JSON.parse(readFileSync("data/snapshots/last-good/philippines.json", "utf8"));
    const fixture = buildPhilippinesFromRtdCsv(rtdFixture());
    for (const id of ["philippines-solar", "philippines-wind"]) {
      expect(snapshot[id].generationProfile).not.toEqual(fixture[id].generationProfile);
    }
    // 12:00-20:59 UTC is 20:00-04:59 in Manila.
    expect(snapshot["philippines-solar"].generationProfile.slice(12, 21)).toEqual(Array(9).fill(0));
  });
});
