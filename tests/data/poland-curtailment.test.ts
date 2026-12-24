import { describe, expect, it } from "vitest";
import { isPublishedZero } from "../../scripts/lib/zero-allowlist";
import { buildPoland, type OutputRow, type RedispatchRow } from "../../src/data/poland-curtailment.json";
import { curtailmentShare } from "../../src/lib/generation-share";
import { zonedDayStartMs } from "../../src/lib/zoned-days";

const NOW = new Date("2026-12-24T12:00:00Z");
const LAST_DAY = "2026-12-23"; // so the window is 24 November to 23 December
const QUARTER_HOUR_MS = 15 * 60_000;
const start = zonedDayStartMs("2026-11-24", "Europe/Warsaw");

/** PSE's row for the quarter hour starting at `ms`. It carries the END, as "2026-11-23 23:15:00". */
const row = (ms: number, cuts: Partial<RedispatchRow> = {}): RedispatchRow => ({
  dtime_utc: new Date(ms + QUARTER_HOUR_MS).toISOString().slice(0, 19).replace("T", " "),
  pv_red_balance: null,
  pv_red_network: null,
  wi_red_balance: null,
  wi_red_network: null,
  ...cuts,
});
const window = (cuts: Record<number, Partial<RedispatchRow>> = {}) =>
  Array.from({ length: 30 * 96 }, (_, i) => row(start + i * QUARTER_HOUR_MS, cuts[i]));
/** 3,000 MW of wind and 600 of solar in every quarter hour. */
const output = (fromMs = start): OutputRow[] =>
  Array.from({ length: 30 * 96 }, (_, i) => ({ dtime_utc: row(fromMs + i * QUARTER_HOUR_MS).dtime_utc, wi: 3000, pv: 600 }));

describe("PSE's cuts (poze-redoze) beside its output (his-wlk-cal)", () => {
  it("adds the cuts for balance and for the network, at the start of the quarter hour", () => {
    // The 48th quarter hour starts at 12:00 in Warsaw, 11:00 UTC.
    const rows = buildPoland(window({ 48: { pv_red_balance: -300, pv_red_network: -100, wi_red_balance: -80 } }), output(), LAST_DAY, NOW);
    expect(rows["poland-solar"].totalTWh).toBeCloseTo(100 / 1e6, 12);
    expect(rows["poland-wind"].totalTWh).toBeCloseTo(20 / 1e6, 12);
    expect(rows["poland-solar"].profile[11]).toBeCloseTo(0.4 / 120, 12);
    expect(rows["poland-solar"]).toMatchObject({ wasteStatus: "measured", sourceStatus: "live" });
  });

  it("reports a winter month without a cut as a measured zero, vouched for by the output of the same days", () => {
    const wind = buildPoland(window(), output(), LAST_DAY, NOW)["poland-wind"];
    expect(wind).toMatchObject({ totalTWh: 0, wasteStatus: "measured-zero" });
    expect(isPublishedZero(wind)).toBe(true);
  });

  it("gives the cuts as a share of what PSE counted", () => {
    // 720 hours at 3 GW of wind are 2.16 TWh; 20 MWh of them were lost besides.
    const wind = buildPoland(window({ 48: { wi_red_balance: -80 } }), output(), LAST_DAY, NOW)["poland-wind"];
    expect(wind.generationTotalTWh).toBeCloseTo(2.16, 9);
    expect(wind.generationProfile?.[11]).toBeCloseTo(3, 9);
    expect(curtailmentShare(wind)).toBeCloseTo(20 / 2_160_000, 12);
  });

  it("leaves out rows from before and after the window", () => {
    const rows = [
      row(start - QUARTER_HOUR_MS, { wi_red_balance: -1000 }),
      ...window(),
      row(start + 30 * 96 * QUARTER_HOUR_MS, { wi_red_balance: -1000 }),
    ];
    expect(buildPoland(rows, output(), LAST_DAY, NOW)["poland-wind"].totalTWh).toBe(0);
  });

  it("throws when a series is gone, instead of reading it as no cut", () => {
    const renamed = window().map(({ wi_red_balance, ...rest }) => ({ ...rest, wind_red_balance: wi_red_balance }));
    expect(() => buildPoland(renamed as unknown as RedispatchRow[], output(), LAST_DAY, NOW)).toThrow(/wi_red_balance is missing or above zero/);
    expect(() => buildPoland(window({ 48: { pv_red_network: 100 } }), output(), LAST_DAY, NOW)).toThrow(/pv_red_network is missing or above zero/);
  });

  describe("in June, when a week without a cut is not known", () => {
    /** June with solar cut at 10:00 on the given days. */
    const june = (...days: number[]) => {
      const first = zonedDayStartMs("2026-06-01", "Europe/Warsaw");
      const rows = Array.from({ length: 30 * 96 }, (_, i) => row(first + i * QUARTER_HOUR_MS));
      for (const day of days) Object.assign(rows[(day - 1) * 96 + 40], { pv_red_balance: -4 });
      return buildPoland(rows, output(first), "2026-06-30", new Date("2026-07-01T12:00:00Z"));
    };

    it("reads a month with a cut every few days", () => {
      const rows = june(3, 9, 15, 20, 25);
      expect(rows["poland-solar"]).toMatchObject({ wasteStatus: "measured", sourceStatus: "live" });
      expect(rows["poland-wind"]).toMatchObject({ wasteStatus: "measured-zero", sourceStatus: "live" });
    });

    it("throws when the cuts have stopped, so that the last good data stays up", () => {
      expect(() => june(3, 9, 15, 20, 24)).toThrow(/the last cut was 2026-06-24, too long before 2026-06-30/);
      expect(() => june()).toThrow(/the last cut was before 2026-06-01/);
    });

    it("does not call the month live when the cuts stopped and came back", () => {
      expect(june(3, 9, 24, 28)["poland-solar"]).toMatchObject({
        sourceStatus: "degraded",
        sourceNote: expect.stringContaining("some may be missing"),
      });
    });
  });

  it("throws on a page that was cut short, instead of filing it as a quiet month", () => {
    expect(() => buildPoland(window().slice(0, 100), output(), LAST_DAY, NOW)).toThrow(/poze-redoze: 100 quarter hours/);
    expect(() => buildPoland([], output(), LAST_DAY, NOW)).toThrow(/poze-redoze: 0 quarter hours/);
  });

  it("throws when the output is short, renamed or not filled in, instead of vouching for a zero with it", () => {
    const missing = { pv: null, wi: null };
    expect(() => buildPoland(window(), output().slice(0, 100), LAST_DAY, NOW)).toThrow(/his-wlk-cal: 100 quarter hours/);
    expect(() => buildPoland(window(), output().map((r) => ({ ...r, ...missing })), LAST_DAY, NOW)).toThrow(/his-wlk-cal: 0 quarter hours/);
    const renamed = output().map(({ dtime_utc, wi, pv }) => ({ dtime_utc, wind: wi, pv }));
    expect(() => buildPoland(window(), renamed as unknown as OutputRow[], LAST_DAY, NOW)).toThrow(/his-wlk-cal: 0 quarter hours/);
  });
});
