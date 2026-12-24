import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchSmardHourly, SMARD_SERIES } from "../../src/lib/smard.js";

const HOUR = 3_600_000;
const WEEK = 7 * 24 * HOUR;
// Weeks start on Monday at midnight in Germany.
const WEEKS = [0, 1, 2, 3].map((i) => Date.parse("2026-11-29T23:00:00Z") + i * WEEK);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchSmardHourly", () => {
  it("reads the weeks that touch the period, and only the hours in it that have a value", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(url);
      if (url.endsWith("index_hour.json")) return Response.json({ timestamps: WEEKS });
      const start = Number(/_(\d+)\.json$/.exec(url)![1]);
      const series = Array.from({ length: 168 }, (_, i) => [start + i * HOUR, i === 167 ? null : i]);
      return Response.json({ meta_data: { version: 1 }, series });
    });

    const start = WEEKS[2] - 2 * HOUR;
    const hourly = await fetchSmardHourly(SMARD_SERIES.solar, "50Hertz", start, WEEKS[2] + 3 * HOUR);

    expect(asked).toEqual([
      "https://www.smard.de/app/chart_data/4068/50Hertz/index_hour.json",
      `https://www.smard.de/app/chart_data/4068/50Hertz/4068_50Hertz_hour_${WEEKS[1]}.json`,
      `https://www.smard.de/app/chart_data/4068/50Hertz/4068_50Hertz_hour_${WEEKS[2]}.json`,
    ]);
    // The last hour of the first week is null.
    expect([...hourly]).toEqual([[start, 166], [WEEKS[2], 0], [WEEKS[2] + HOUR, 1], [WEEKS[2] + 2 * HOUR, 2]]);
  });
});
