import { describe, expect, it } from "vitest";
import { buildAtacamaRegion } from "../../src/data/atacama-chile.json";
import { addPoints, chileDayStartMs, HYDRO_PLANTS, reductionPoints } from "../../src/data/chile-cen-reductions";
import { buildChileHydroRegion } from "../../src/data/chile-hydro.json";
import { dailyReductionsToHourlyPoints, parseDailyReductionText } from "../../src/data/chile-daily-summary";
import { buildChileWindRegion } from "../../src/data/chile-wind.json";
import { thirtyDayWindow } from "../../src/lib/profile";
import { checkWindow } from "../../scripts/lib/window-ratio";

describe("Chile's daily summaries", () => {
  const text = `
    Variación de generación Real vs Programada (%), Reducción Energía
    Eólica y Solar durante la Operación en Tiempo Real (OTR)
    tech_type______        Real       Programado       var%       Reducción       %
    Eólica             32,494.34        36,245.15        -10,35 %           2,850.06       8,06 %
    Solar              62,290.22        67,053.87         -7,10 %           8,562.28       12,08 %
    Total              94,784.56       103,299.02         -8,24 %          11,412.34       13,69 %
    Generación Real y Programada por Tecnología
    Eólica             1.00             1.00               1,00 %           9.99           1,00 %
  `;

  it("give the day's reduction for each technology", () => {
    expect(parseDailyReductionText(text, "solar", "2026-04-22").reductionMwh).toBe(8562.28);
    expect(parseDailyReductionText(text, "wind", "2026-04-22").reductionMwh).toBe(2850.06);
    expect(() => parseDailyReductionText("Solar 1", "wind", "2026-04-22")).toThrow(/2026-04-22 missing wind reduction row/);
  });

  it("are spread over the day in Chile, in the monthly workbook's proportions", () => {
    const monthlyShape = [
      { utcTimestamp: "2026-02-01T01:00:00.000Z", mw: 60 },
      { utcTimestamp: "2026-02-01T11:00:00.000Z", mw: 140 },
    ];
    const points = dailyReductionsToHourlyPoints(
      [{ date: "2026-12-20", reductionMwh: 1000, url: "https://example.test/report.pdf" }],
      monthlyShape,
    );

    // The local day runs from 03:00 to 03:00 UTC, so its 01:00 UTC is the next date.
    expect(points).toHaveLength(24);
    expect(points[0].utcTimestamp).toBe("2026-12-20T03:00:00.000Z");
    expect(points[8]).toEqual({ utcTimestamp: "2026-12-20T11:00:00.000Z", mw: 700 });
    expect(points[22]).toEqual({ utcTimestamp: "2026-12-21T01:00:00.000Z", mw: 300 });
    expect(points.reduce((sum, point) => sum + point.mw, 0)).toBe(1000);
  });

  it("make a 30-day total of any 30 days, also when one in between is missing", () => {
    const days = Array.from({ length: 31 }, (_, i) => ({
      date: new Date(Date.UTC(2026, 10, 23 + i)).toISOString().slice(0, 10), reductionMwh: 1000, url: "",
    })).filter(({ date }) => date !== "2026-12-06");
    const shape = [{ utcTimestamp: "2026-11-01T12:00:00.000Z", mw: 1 }];
    const region = buildChileWindRegion(dailyReductionsToHourlyPoints(days, shape), "note", new Date("2026-12-24T22:00:00Z"));
    expect(region.totalTWh).toBeCloseTo(0.03, 9);
    expect(checkWindow({ ...region })).toEqual({ status: "ok", days: expect.closeTo(30, 6) });
    expect(region).toMatchObject({ sourceStatus: "live", lastUpdated: "2026-12-24T02:00:00.000Z" });
  });
});

describe("Chile's monthly workbook", () => {
  /** 1 November 2026 as an Excel date. */
  const november = 46327;
  /** 4 April 2026, the last day of summer time. */
  const april = 46116;
  /** One sheet row: a plant's code in column B and its hours from column E. */
  const plant = (code: string, hours: Record<number, number>) =>
    new Map<number, string>([[1, code], ...Object.entries(hours).map(([hour, mwh]): [number, string] => [4 + Number(hour), String(mwh)])]);
  const sheet = (days: Array<Map<number, string>[]>, firstDay = november) => {
    const rows = days.flatMap((plants, day) => [new Map([[0, String(firstDay + day)]]), ...plants]);
    return new Map(rows.map((row, i): [number, Map<number, string>] => [i + 1, row]));
  };

  it("has a point for every hour, at zero when no plant was cut", () => {
    const points = reductionPoints(sheet([
      [plant("PE-A", { 0: 5, 12: 10 }), plant("PE-B", { 12: 2 }), plant("PFV-C", { 12: 99 })],
      [plant("PE-A", {})],
    ]), "PE-");
    expect(points).toHaveLength(48);
    expect(points[0]).toEqual({ utcTimestamp: "2026-11-01T03:00:00.000Z", mw: 5, intervalHours: 1 });
    expect(points[12].mw).toBe(12);
    expect(points.filter((p) => p.mw > 0)).toHaveLength(2);
    expect(reductionPoints(sheet([]), "PE-")).toEqual([]);
  });

  it("goes by Chile's clock, which changes early in April and in September (regression: April was an hour early)", () => {
    const points = reductionPoints(sheet([[plant("PFV-A", { 12: 100 })], [plant("PFV-A", { 12: 100 })]], april), "PFV-");
    expect(points.filter((p) => p.mw > 0).map((p) => p.utcTimestamp)).toEqual(["2026-04-04T15:00:00.000Z", "2026-04-05T16:00:00.000Z"]);
    const second = (day: string) => new Date(chileDayStartMs(day) + 3_600_000).toISOString();
    expect(["2026-09-05", "2026-09-06"].map(second)).toEqual(["2026-09-05T05:00:00.000Z", "2026-09-06T04:00:00.000Z"]);
  });

  it("averages over the days without a cut as well (regression: the profile was 13% too high for the total)", () => {
    // 100 MW at noon on two days in three.
    const days = Array.from({ length: 30 }, (_, day) => [plant("PE-A", day % 3 === 0 ? {} : { 12: 100 })]);
    const now = new Date("2026-12-24T12:00:00Z");
    const region = buildChileWindRegion(thirtyDayWindow(reductionPoints(sheet(days), "PE-"), "chile-wind"), "note", now);
    expect(region.totalTWh).toBeCloseTo(0.002, 9);
    expect(region.profile[15]).toBeCloseTo(0.2 / 3, 9);
    expect(checkWindow({ ...region })).toEqual({ status: "ok", days: expect.closeTo(30, 6) });
    expect(region.wasteStatus).toBe("measured");
  });

  it("does not pass for live when it stands in for the daily summaries", () => {
    const november = thirtyDayWindow(reductionPoints(sheet(Array.from({ length: 30 }, () => [plant("PE-A", { 12: 100 })])), "PE-"), "Chile");
    for (const build of [buildAtacamaRegion, buildChileWindRegion]) {
      expect(build(november, "note", new Date("2026-12-24T12:00:00Z")).sourceStatus).toBe("degraded");
      expect(build(november, "note", new Date("2026-12-04T12:00:00Z")).sourceStatus).toBe("live");
    }
  });

  it("counts river plants and spilling reservoirs together, and not the header or a day's total", () => {
    const river = [plant("Central/Hora", { 12: 13 }), plant("AILLÍN", { 12: 40 }), plant("LAJA1-1", { 12: 10 }), plant("Total", { 12: 50 })];
    const reservoirs = [plant("CURTAILMENT HIDRO EMBALSE", { 12: 1 }), plant("RALCO-1", { 12: 100, 13: 100 }), plant("Total", { 12: 100, 13: 100 })];
    const month = (plants: Map<number, string>[]) => reductionPoints(sheet(Array.from({ length: 30 }, () => plants)), HYDRO_PLANTS);
    const points = addPoints(month(river), month(reservoirs));
    expect(points.slice(12, 14).map((p) => p.mw)).toEqual([150, 100]);
    expect(() => addPoints(points, points.slice(24))).toThrow(/different hours/);

    const region = buildChileHydroRegion(points, "https://example.test/november.xlsx", new Date("2026-12-28T12:00:00Z"));
    expect(region.totalTWh).toBeCloseTo(0.0075, 9);
    expect(region).toMatchObject({ regionId: "atacama-hydro", wasteStatus: "measured", sourceStatus: "live" });
    expect(region.sourceNote).toContain("The 30 days up to 2026-11-30");
    // October's workbook came in November and August's in October, and a March without one is late.
    expect(buildChileHydroRegion(points, "", new Date("2027-03-20T00:00:00Z")).sourceStatus).toBe("degraded");
  });

  it("does not pass for 30 days when it is shorter", () => {
    expect(() => thirtyDayWindow(reductionPoints(sheet([[plant("PE-A", { 1: 1 })]]), "PE-"), "chile-wind"))
      .toThrow(/24 hours of data in 30 days/);
  });
});
