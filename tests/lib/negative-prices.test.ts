import { describe, expect, it } from "vitest";
import { lowPriceRegion, negativePriceRegion } from "../../src/lib/negative-prices.js";

const HOUR = 3_600_000;
const START = Date.parse("2026-05-01T00:00:00Z");
const NOW = new Date("2026-05-31T01:30:00Z");

/** 30 days by the hour, with a value for each hour of the day. */
const month = (value: (hour: number, day: number) => number) =>
  new Map(Array.from({ length: 720 }, (_, i) => [START + i * HOUR, value(i % 24, Math.floor(i / 24))]));

const RATES = { lossPerMWh: 0.25, annualWasteTWh: 2 };

const build = (price: Map<number, number>, output = month(() => 8_000)) =>
  negativePriceRegion("somewhere-solar", { output, price, ...RATES }, "A note.", { now: NOW, staleAfterDays: 3 });

describe("negativePriceRegion", () => {
  it("loses a share of the output in the hours with a negative price, and nothing in the others", () => {
    // Noon and one o'clock on every third day.
    const region = build(month((hour, day) => (day % 3 === 0 && (hour === 12 || hour === 13) ? -5 : 60)));
    expect(region.totalTWh).toBeCloseTo((20 * 8_000 * 0.25) / 1e6, 12);
    // Over 30 days, noon loses 2 GW on ten of them.
    expect(region.profile[12]).toBeCloseTo(2 / 3, 12);
    expect(region.profile[11]).toBe(0);
    expect(region.peakGW).toBeCloseTo(2 / 3, 12);
    expect(region.sourceNote).toBe("20 of the 720 hours had a negative price. A note.");
  });

  it("gives the output beside it, and says that the two make no share", () => {
    const region = build(month(() => 60));
    expect(region.generationTotalTWh).toBeCloseTo((720 * 8_000) / 1e6, 12);
    expect(region.generationProfile).toEqual(Array(24).fill(8));
    expect(region.generationBasis).toBe("anchor-implied");
  });

  it("explains a month without a negative price, and still gives the year's waste", () => {
    const region = build(month(() => 0));
    expect([region.totalTWh, region.peakGW, region.annualWasteTWh]).toEqual([0, 0, 2]);
    expect(region.sourceNote).toBe("No hour of these 30 days had a negative price, so nothing was cut for that reason. A note.");
  });

  it("leaves out an hour that has no price or no output, and refuses a window with too few", () => {
    const price = month(() => -5);
    const output = month(() => 8_000);
    price.delete(START + 100 * HOUR);
    output.delete(START + 200 * HOUR);
    expect(build(price, output).totalTWh).toBeCloseTo((718 * 8_000 * 0.25) / 1e6, 12);
    for (let i = 0; i < 100; i++) price.delete(START + i * HOUR);
    expect(() => build(price, output)).toThrow("somewhere-solar: 618 hours of data in 30 days, and a 30-day total needs 660");
  });

  it("is degraded when either feed has stopped", () => {
    const price = month(() => 60);
    for (let i = 670; i < 720; i++) price.delete(START + i * HOUR);
    expect(build(price)).toMatchObject({ sourceStatus: "live", lastUpdated: "2026-05-28T21:00:00.000Z" });
    const late = negativePriceRegion(
      "somewhere-solar",
      { output: month(() => 8_000), price, ...RATES },
      "A note.",
      { now: new Date("2026-06-02T01:30:00Z"), staleAfterDays: 3 },
    );
    expect(late.sourceStatus).toBe("degraded");
  });
});

describe("lowPriceRegion", () => {
  const build = (price: Map<number, number>, now = NOW) =>
    lowPriceRegion(
      "somewhere-wind",
      { price, lostMWh: (ms) => (new Date(ms).getUTCHours() === 12 ? 900 : 300), annualWasteTWh: 2 },
      "A note.",
      { now, staleAfterDays: 3 },
    );

  it("loses the amount for the hour when the price is zero or below, and nothing at any other price", () => {
    // On every third day, a price of zero at noon and below zero an hour later. A cent is no cut.
    const region = build(month((hour, day) => (day % 3 > 0 ? 0.01 : hour === 12 ? 0 : hour === 13 ? -5 : 60)));
    expect(region.totalTWh).toBeCloseTo((10 * 900 + 10 * 300) / 1e6, 12);
    expect(region.profile[12]).toBeCloseTo(0.3, 12);
    expect(region.profile[13]).toBeCloseTo(0.1, 12);
    expect(region.peakGW).toBeCloseTo(0.3, 12);
    expect(region.sourceNote).toBe("20 of the 720 hours had a price of zero or below. A note.");
  });

  it("explains a month without such an hour, and still gives the year's waste", () => {
    const region = build(month(() => 0.01));
    expect([region.totalTWh, region.peakGW, region.annualWasteTWh]).toEqual([0, 0, 2]);
    expect(region.sourceNote).toBe("No hour of these 30 days had a price of zero or below, so nothing was cut for that reason. A note.");
  });

  it("goes by the limit it is given, where plants stop at a price above zero", () => {
    const region = lowPriceRegion(
      "somewhere-wind",
      { price: month((hour) => (hour === 12 ? 2.99 : hour === 13 ? 3 : 60)), under: 3, lostMWh: () => 300, annualWasteTWh: 2 },
      "A note.",
      { now: NOW, staleAfterDays: 3 },
    );
    expect(region.totalTWh).toBeCloseTo((30 * 300) / 1e6, 12);
    expect(region.sourceNote).toBe("30 of the 720 hours had a price under 3 EUR/MWh. A note.");
  });

  it("claims no output, so it is no share of one", () => {
    const region = build(month(() => -5));
    expect(region.generationTotalTWh).toBeUndefined();
    expect(region.generationBasis).toBeUndefined();
  });

  it("counts the hours that have a price, and refuses a window with too few", () => {
    const price = month(() => -5);
    price.delete(START + 100 * HOUR);
    expect(build(price).sourceNote).toMatch(/^719 of the 719 hours/);
    for (let i = 0; i < 100; i++) price.delete(START + i * HOUR);
    expect(() => build(price)).toThrow("somewhere-wind: 619 hours of data in 30 days, and a 30-day total needs 660");
  });

  it("is degraded when the prices have stopped", () => {
    expect(build(month(() => 60)).sourceStatus).toBe("live");
    expect(build(month(() => 60), new Date("2026-06-04T01:30:00Z")).sourceStatus).toBe("degraded");
  });
});
