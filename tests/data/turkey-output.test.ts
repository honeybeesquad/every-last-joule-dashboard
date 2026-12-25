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

const now = new Date("2026-12-24T18:20:00Z");

describe("the hours that all plants have reported", () => {
  it("are all but the newest with wind, whatever order they come in", () => {
    expect(completeHours(dashboard(22).reverse(), now).map(({ wind }) => wind)).toEqual(Array.from({ length: 21 }, (_, hour) => 5_000 + hour));
    // One build in five finds the newest hour on the list before any plant has reported.
    expect(completeHours(changed(22, 21, { wind: 0 }), now)).toHaveLength(20);
    expect(completeHours(changed(22, 21, { wind: null }), now)).toHaveLength(20);
  });

  it("end at a gap", () => {
    expect(completeHours(changed(22, 18, { wind: 0 }), now)).toHaveLength(17);
    expect(completeHours(dashboard(22).filter((_, hour) => hour !== 18), now)).toHaveLength(17);
    expect(completeHours(dashboard(22).slice(1), now)).toEqual([]);
    expect(completeHours([], now)).toEqual([]);
    expect(completeHours(undefined, now)).toEqual([]);
  });

  it("are today's, which the dashboard shows until 01:25 of the next day", () => {
    expect(completeHours(dashboard(23), new Date("2026-12-24T22:24:00Z"))).toHaveLength(22);
    expect(completeHours(dashboard(23), new Date("2026-12-25T18:20:00Z"))).toEqual([]);
  });
});

describe("a day of output", () => {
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
    // A dashboard that stands still is no news either.
    const frozen = buildTurkeyOutput(dashboard(21), evening, new Date("2026-12-25T19:20:00Z"));
    expect(frozen["turkey-wind"]).toMatchObject({ sourceStatus: "degraded", lastSuccessAt: now.toISOString() });
  });

  it("keeps its solar row, and renews wind, when a solar reading is missing", () => {
    const old = { ...evening, "turkey-solar": { ...evening["turkey-solar"], generationTotalTWh: 0.7 } };
    const later = new Date("2026-12-24T18:30:00Z");
    for (const [hour, sun] of [[12, undefined], [12, null], [12, 0], [7, 0], [16, 0], [18, null]] as const) {
      const { "turkey-wind": wind, "turkey-solar": solar } = buildTurkeyOutput(changed(21, hour, { sun }), old, later);
      expect(solar.generationTotalTWh).toBe(0.7);
      expect(wind.lastSuccessAt).toBe(later.toISOString());
    }
    // A zero after dark is a reading.
    expect(buildTurkeyOutput(dashboard(21), old, later)["turkey-solar"].generationTotalTWh).toBeCloseTo(0.9, 9);
  });
});
