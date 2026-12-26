import { describe, expect, it } from "vitest";
import { isPublishedZero } from "../../scripts/lib/zero-allowlist";
import { buildPoland, type OutputRow, type RedispatchRow } from "../../src/data/poland-curtailment.json";
import { curtailmentShare } from "../../src/lib/generation-share";
import { addDays, zonedDayStartMs } from "../../src/lib/zoned-days";

const NOW = new Date("2026-12-24T12:00:00Z");
const LAST_DAY = "2026-12-23"; // so the window is 24 November to 23 December
const QUARTER_HOUR_MS = 15 * 60_000;
const WARSAW = "Europe/Warsaw";
const start = zonedDayStartMs("2026-11-24", WARSAW);

/** PSE's row for the quarter hour starting at `ms`. It carries the END, as "2026-11-23 23:15:00". */
const row = (ms: number, cuts: Partial<RedispatchRow> = {}): RedispatchRow => ({
  dtime_utc: new Date(ms + QUARTER_HOUR_MS).toISOString().slice(0, 19).replace("T", " "),
  pv_red_balance: null,
  pv_red_network: null,
  wi_red_balance: null,
  wi_red_network: null,
  ...cuts,
});
/** The report for 90 days: both cut at midnight on each of the first 60, and the given cuts in the window after them. */
const report = (cuts: Record<number, Partial<RedispatchRow>> = {}) => [
  ...Array.from({ length: 60 }, (_, i) =>
    row(zonedDayStartMs(addDays("2026-11-24", i - 60), WARSAW), { wi_red_balance: -1000, pv_red_balance: -1000 })),
  ...Array.from({ length: 30 * 96 }, (_, i) => row(start + i * QUARTER_HOUR_MS, cuts[i])),
];
/** 3,000 MW of wind and 600 of solar in every quarter hour. */
const output = (fromMs = start): OutputRow[] =>
  Array.from({ length: 30 * 96 }, (_, i) => ({ dtime_utc: row(fromMs + i * QUARTER_HOUR_MS).dtime_utc, wi: 3000, pv: 600 }));

describe("PSE's cuts (poze-redoze) beside its output (his-wlk-cal)", () => {
  it("adds the cuts for balance and for the network, at the start of the quarter hour", () => {
    // The 48th quarter hour starts at 12:00 in Warsaw, 11:00 UTC.
    const rows = buildPoland(report({ 48: { pv_red_balance: -300, pv_red_network: -100, wi_red_balance: -80 } }), output(), LAST_DAY, NOW);
    expect(rows["poland-solar"].totalTWh).toBeCloseTo(100 / 1e6, 12);
    expect(rows["poland-wind"].totalTWh).toBeCloseTo(20 / 1e6, 12);
    expect(rows["poland-solar"].profile[11]).toBeCloseTo(0.4 / 120, 12);
    expect(rows["poland-solar"]).toMatchObject({ wasteStatus: "measured", sourceStatus: "live" });
  });

  it("reports a winter month without a cut as a measured zero, vouched for by the output of the same days", () => {
    const wind = buildPoland(report(), output(), LAST_DAY, NOW)["poland-wind"];
    expect(wind).toMatchObject({ totalTWh: 0, wasteStatus: "measured-zero" });
    expect(isPublishedZero(wind)).toBe(true);
  });

  it("gives the share lost from the output that PSE counted", () => {
    // 720 hours at 3 GW of wind are 2.16 TWh; 20 MWh of them were lost besides.
    const wind = buildPoland(report({ 48: { wi_red_balance: -80 } }), output(), LAST_DAY, NOW)["poland-wind"];
    expect(wind.generationTotalTWh).toBeCloseTo(2.16, 9);
    expect(wind.generationProfile?.[11]).toBeCloseTo(3, 9);
    expect(curtailmentShare(wind)).toBeCloseTo(20 / 2_160_020, 12);
  });

  it("leaves out rows from before and after the window", () => {
    const rows = [
      ...report(),
      row(start - QUARTER_HOUR_MS, { wi_red_balance: -1000 }),
      row(start + 30 * 96 * QUARTER_HOUR_MS, { wi_red_balance: -1000 }),
    ];
    expect(buildPoland(rows, output(), LAST_DAY, NOW)["poland-wind"].totalTWh).toBe(0);
  });

  it("throws when a series is gone, instead of reading it as no cut", () => {
    const renamed = report().map(({ wi_red_balance, ...rest }) => ({ ...rest, wind_red_balance: wi_red_balance }));
    expect(() => buildPoland(renamed as unknown as RedispatchRow[], output(), LAST_DAY, NOW)).toThrow(/wi_red_balance is missing or above zero/);
    expect(() => buildPoland(report({ 48: { pv_red_network: 100 } }), output(), LAST_DAY, NOW)).toThrow(/pv_red_network is missing or above zero/);
  });

  describe("when the cuts stop", () => {
    /** The rows for the 90 days to `lastDay`, with 1 MWh of wind and of solar cut at 10:00 except on the days named. */
    const build = (lastDay: string, quiet: { wind?: (day: string) => boolean; solar?: (day: string) => boolean }) => {
      const rows = Array.from({ length: 90 }, (_, i) => addDays(lastDay, i - 89)).flatMap((day) => {
        const midnight = zonedDayStartMs(day, WARSAW);
        const quarters = (zonedDayStartMs(addDays(day, 1), WARSAW) - midnight) / QUARTER_HOUR_MS;
        const cuts = { wi_red_balance: quiet.wind?.(day) ? null : -4, pv_red_balance: quiet.solar?.(day) ? null : -4 };
        return Array.from({ length: quarters }, (_, i) => row(midnight + i * QUARTER_HOUR_MS, i === 40 ? cuts : {}));
      });
      const windowStart = zonedDayStartMs(addDays(lastDay, -29), WARSAW);
      return buildPoland(rows, output(windowStart), lastDay, new Date(`${addDays(lastDay, 1)}T12:00:00Z`));
    };
    const since = (first: string) => (day: string) => day >= first;
    const between = (first: string, last: string) => (day: string) => day >= first && day <= last;

    it("takes a spell for real that is not much longer than any before it, by fuel and time of year", () => {
      // The last day of the longest spell that passes, and the day after it.
      for (const [fuel, first, last] of [
        ["solar", "2026-06-01", "2026-06-08"],
        ["wind", "2026-06-01", "2026-06-20"],
        ["solar", "2026-10-01", "2026-10-21"],
        ["wind", "2026-11-01", "2026-12-15"],
        ["solar", "2026-11-01", "2027-01-14"],
      ] as const) {
        expect(build(last, { [fuel]: since(first) })[`poland-${fuel}`].sourceStatus).toBe("live");
        expect(() => build(addDays(last, 1), { [fuel]: since(first) })).toThrow(`the last cut to ${fuel} was ${addDays(first, -1)}`);
      }
    });

    it("throws if only one of the two stops", () => {
      expect(() => build("2026-06-30", { solar: since("2026-06-15") })).toThrow(/the last cut to solar was 2026-06-14, too long before 2026-06-30/);
    });

    it("still knows in winter and spring that a report stopped in September", () => {
      for (const fuel of ["wind", "solar"] as const) {
        for (const lastDay of ["2026-10-20", "2026-11-16", "2026-12-20", "2027-01-31", "2027-03-31", "2027-04-04"]) {
          expect(() => build(lastDay, { [fuel]: since("2026-09-21") })).toThrow(`the last cut to ${fuel} was`);
        }
      }
    });

    it("does not call the month live when the cuts stopped and came back", () => {
      const { "poland-solar": solar, "poland-wind": wind } = build("2026-06-30", { solar: between("2026-06-10", "2026-06-18") });
      expect(solar).toMatchObject({ sourceStatus: "degraded", sourceNote: expect.stringContaining("some may be missing") });
      expect(wind.sourceStatus).toBe("live");
    });

    it("forgets a spell that ended before the window", () => {
      expect(build("2026-06-30", { solar: between("2026-05-10", "2026-05-31") })["poland-solar"].sourceStatus).toBe("live");
      expect(build("2026-06-30", { solar: between("2026-05-10", "2026-06-01") })["poland-solar"].sourceStatus).toBe("degraded");
    });
  });

  it("throws on a page that was cut short, instead of filing it as a quiet month", () => {
    expect(() => buildPoland(report().slice(0, 160), output(), LAST_DAY, NOW)).toThrow(/poze-redoze: 100 quarter hours/);
    expect(() => buildPoland([], output(), LAST_DAY, NOW)).toThrow(/poze-redoze: 0 quarter hours/);
  });

  it("throws when the output is short, renamed or not filled in, instead of vouching for a zero with it", () => {
    const missing = { pv: null, wi: null };
    expect(() => buildPoland(report(), output().slice(0, 100), LAST_DAY, NOW)).toThrow(/his-wlk-cal: 100 quarter hours/);
    expect(() => buildPoland(report(), output().map((r) => ({ ...r, ...missing })), LAST_DAY, NOW)).toThrow(/his-wlk-cal: 0 quarter hours/);
    const renamed = output().map(({ dtime_utc, wi, pv }) => ({ dtime_utc, wind: wi, pv }));
    expect(() => buildPoland(report(), renamed as unknown as OutputRow[], LAST_DAY, NOW)).toThrow(/his-wlk-cal: 0 quarter hours/);
  });
});
