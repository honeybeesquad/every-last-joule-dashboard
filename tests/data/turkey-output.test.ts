import { describe, expect, it } from "vitest";
import { buildTurkeyOutput, newestDay, parseEpiasDashboard } from "../../src/data/turkey-output.json.js";

/** `hours` hours of 24 December from midnight in Istanbul, 21:00 UTC the day before. The most it shows is 23. */
function dashboard(hours: number, windMW = (hour: number) => 5_000 + hour) {
  return {
    items: Array.from({ length: hours }, (_, hour) => ({
      date: `2026-12-24T${String(hour).padStart(2, "0")}:00:00+03:00`,
      hour: `${String(hour).padStart(2, "0")}:00`,
      wind: windMW(hour),
      sun: hour >= 7 && hour <= 16 ? 3_000 : 0,
    })),
  };
}

describe("the EPIAS dashboard", () => {
  it("has its hours in Istanbul time", () => {
    expect(parseEpiasDashboard(dashboard(2), "wind")).toEqual([
      { utcTimestamp: "2026-12-23T21:00:00.000Z", mw: 5_000 },
      { utcTimestamp: "2026-12-23T22:00:00.000Z", mw: 5_001 },
    ]);
    expect(parseEpiasDashboard({}, "wind")).toEqual([]);
  });

  it("leaves out an hour without a reading, and does not read a renamed field as zero", () => {
    const item = { date: "2026-12-24T12:00:00+03:00", wind: 5_000 };
    expect(parseEpiasDashboard({ items: [{ ...item, sun: null }] }, "solar")).toEqual([]);
    expect(() => parseEpiasDashboard({ items: [item] }, "solar")).toThrow('no "sun" output');
  });

  it("does not believe a zero for wind, or for solar at midday", () => {
    const at = (hour: string, wind: number, sun: number) => ({ items: [{ date: `2026-12-24T${hour}:00:00+03:00`, wind, sun }] });
    expect(() => parseEpiasDashboard(at("12", 5_000, 0), "solar")).toThrow('no "sun" output at 2026-12-24T12');
    expect(() => parseEpiasDashboard(at("03", 0, 0), "wind")).toThrow('no "wind" output');
    expect(parseEpiasDashboard(at("03", 5_000, 0), "solar")).toMatchObject([{ mw: 0 }]);
  });
});

describe("a day of output", () => {
  const evening = buildTurkeyOutput(dashboard(23), {});

  it("is today's at the end of the day, with the hour that is never shown halfway between its neighbours", () => {
    const { "turkey-wind": wind, "turkey-solar": solar } = evening;
    expect(wind.generationProfile?.slice(19, 22)).toEqual([5.022, 5.011, 5].map((gw) => expect.closeTo(gw, 9)));
    // Ten hours of 3 GW a day, times 30.
    expect(solar.generationTotalTWh).toBeCloseTo(0.9, 9);
    expect(solar.generationProfile?.[20]).toBe(0);
    expect(solar).toMatchObject({ wasteStatus: "unpublished", totalTWh: 0, lastUpdated: "2026-12-24T19:00:00.000Z" });
  });

  it("takes the hours that are still to come from an earlier build", () => {
    // Three hours into the next day, with twice the wind.
    const items = dashboard(3, () => 10_000).items.map((item) => ({ ...item, date: item.date.replace("12-24", "12-25") }));
    const { "turkey-wind": wind, "turkey-solar": solar } = buildTurkeyOutput({ items }, evening);
    expect(wind.generationProfile?.slice(18)).toEqual([5.021, 5.022, 7.511, 10, 10, 10].map((gw) => expect.closeTo(gw, 9)));
    expect(solar.generationTotalTWh).toBeCloseTo(0.9, 9);
    expect(wind.lastUpdated).toBe("2026-12-24T23:00:00.000Z");
  });

  it("does not take readings that are more than two days old", () => {
    const later = (day: string) => ({ items: dashboard(9).items.map((item) => ({ ...item, date: item.date.replace("12-24", day) })) });
    expect(buildTurkeyOutput(later("12-26"), evening)["turkey-solar"].generationTotalTWh).toBeCloseTo(0.9, 9);
    expect(() => buildTurkeyOutput(later("12-27"), evening)).toThrow("turkey-wind: fewer than 24 generation points");
  });

  it("is refused while some of its hours were never read", () => {
    expect(newestDay(parseEpiasDashboard(dashboard(9), "wind"), undefined)).toHaveLength(9);
    expect(() => buildTurkeyOutput(dashboard(9), {})).toThrow("turkey-wind: fewer than 24 generation points");
    expect(() => buildTurkeyOutput({}, evening)).toThrow("no hours");
  });
});
