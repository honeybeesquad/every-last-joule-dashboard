import { describe, expect, it } from "vitest";
import { buildTurkeyOutput, completeHours, wholeDay } from "../../src/data/turkey-output.json.js";

/** The dashboard on 24 December with `hours` hours, from midnight in Istanbul: 21:00 UTC the day before. */
function dashboard(hours: number) {
  return Array.from({ length: hours }, (_, hour) => ({
    date: `2026-12-24T${String(hour).padStart(2, "0")}:00:00+03:00`,
    wind: 5_000 + hour,
    sun: hour >= 7 && hour <= 16 ? 3_000 : 0,
  }));
}
const changed = (hours: number, hour: number, values: object) =>
  dashboard(hours).map((item, i) => (i === hour ? { ...item, ...values } : item));

describe("the hours that all plants have reported", () => {
  it("are all but the newest with wind, whatever order they come in", () => {
    expect(completeHours(dashboard(22).reverse()).map(({ wind }) => wind)).toEqual(Array.from({ length: 21 }, (_, hour) => 5_000 + hour));
    // One build in five finds the newest hour on the list before any plant has reported.
    expect(completeHours(changed(22, 21, { wind: 0 }))).toHaveLength(20);
    expect(completeHours(changed(22, 21, { wind: null }))).toHaveLength(20);
  });

  it("end at a gap", () => {
    expect(completeHours(changed(22, 18, { wind: 0 }))).toHaveLength(17);
    expect(completeHours(dashboard(22).filter((_, hour) => hour !== 18))).toHaveLength(17);
    expect(completeHours(dashboard(22).slice(1))).toEqual([]);
    expect(completeHours([])).toEqual([]);
    expect(completeHours(undefined)).toEqual([]);
  });
});

describe("a day of output", () => {
  const now = new Date("2026-12-24T18:20:00Z");
  const evening = buildTurkeyOutput(dashboard(21), {}, now);

  it("has no sun in the hours to come, and wind on its way back to the level at midnight", () => {
    expect(wholeDay([4, ...Array(19).fill(6), 9], "wind").slice(20)).toEqual([9, 7.75, 6.5, 5.25]);
    expect(wholeDay([0, ...Array(19).fill(3), 0.1], "solar").slice(20)).toEqual([0.1, 0, 0, 0]);
  });

  it("is today's once the dashboard has 20 complete hours", () => {
    const { "turkey-wind": wind, "turkey-solar": solar } = evening;
    expect(wind).toMatchObject({
      wasteStatus: "unpublished", totalTWh: 0, sourceStatus: "cached",
      sourceNote: expect.stringContaining("wind output of 2026-12-24, times 30"),
      // The newest complete hour starts at 19:00 in Istanbul. The points of the day go further.
      lastUpdated: "2026-12-24T16:00:00.000Z", lastSuccessAt: now.toISOString(),
    });
    expect(wind.generationProfile?.[21]).toBeCloseTo(5, 9);
    expect(wind.generationProfile?.[16]).toBeCloseTo(5.019, 9);
    // Ten hours of 3 GW, times 30.
    expect(solar.generationTotalTWh).toBeCloseTo(0.9, 9);
  });

  it("stays the day before until then", () => {
    const later = dashboard(12).map((item) => ({ ...item, date: item.date.replace("12-24", "12-25") }));
    const morning = buildTurkeyOutput(later, evening, new Date("2026-12-25T09:20:00Z"));
    expect(morning).toEqual(evening);
    const nextEvening = buildTurkeyOutput(later, evening, new Date("2026-12-25T19:20:00Z"));
    expect(nextEvening["turkey-wind"]).toMatchObject({ sourceStatus: "degraded", lastUpdated: "2026-12-24T16:00:00.000Z" });
    expect(() => buildTurkeyOutput(later, {}, now)).toThrow("turkey-wind has 11 complete hours of today, and has no last-good record");
  });

  it("keeps its solar row, and renews wind, when the solar field is renamed or dead", () => {
    const old = { ...evening, "turkey-solar": { ...evening["turkey-solar"], generationTotalTWh: 0.7 } };
    for (const sun of [undefined, 0, null]) {
      const { "turkey-wind": wind, "turkey-solar": solar } = buildTurkeyOutput(changed(21, 12, { sun }), old, new Date("2026-12-24T18:30:00Z"));
      expect(solar.generationTotalTWh).toBe(0.7);
      expect(wind.lastSuccessAt).toBe("2026-12-24T18:30:00.000Z");
    }
    // A single dark hour in the evening does no harm.
    const { "turkey-solar": solar } = buildTurkeyOutput(changed(21, 16, { sun: undefined }), old, now);
    expect(solar.generationTotalTWh).toBeCloseTo(0.81, 9);
  });
});
