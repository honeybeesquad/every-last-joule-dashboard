/**
 * The EIA's newest hour is a day old or more. Until December 2026 the loaders
 * asked for the 30 days up to now, so a "30-day total" of 12 US rows with a loss
 * held 29 days: 3 to 4% too little, while the hourly averages were right.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { run as runErcot } from "../src/data/ercot.json";
import { buildEiaIsoRegionPerFuel, fetchEiaOutput, type EiaIsoConfig } from "../src/lib/eia-iso.js";
import { resetFetchDeadlineForTests } from "../src/lib/fetch.js";
import type { RegionData } from "../src/lib/types.js";

// Texas on the EIA's output alone, as in the month before ERCOT's own hours were kept.
vi.mock("../src/lib/ercot-hours.js", async (original) => ({
  ...(await original<typeof import("../src/lib/ercot-hours.js")>()),
  readKeptHours: () => new Map(),
  fetchErcotHours: () => Promise.reject(new Error("no answer")),
}));

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-26T09:30:00Z");
/**
 * What the EIA sends under a code: MWh in each hour, up to the newest one, usually
 * about 30 hours before NOW. From `zeros[0]` up to `zeros[1]` it sends zeros, and
 * for the hours of `odd` something else (null: a row without a value).
 */
interface Feed {
  mwh: number;
  newest: string;
  oldest?: string;
  down?: boolean;
  zeros?: [string, string];
  odd?: Record<string, number | null>;
  /** Hours of the day with output, by their stamps; all day without it. */
  lit?: [string, string];
}
let feeds: Record<string, Feed>;
const config: EiaIsoConfig = { regionId: "test", respondent: "TEST", displayName: "Test", windRate: 0.05, solarRate: 0.02 };
const hoursOf = (stamp: string) => Date.parse(`${stamp}:00:00Z`);

beforeEach(() => {
  feeds = { WND: { mwh: 1000, newest: "2026-12-25T03" }, SUN: { mwh: 500, newest: "2026-12-25T03" } };
  resetFetchDeadlineForTests();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("EIA_API_KEY", "test-dummy");
  vi.stubEnv("LOADER_FETCH_RETRIES", "0");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url: string) => {
    const params = new URL(url).searchParams;
    const codes = params.getAll("facets[fueltype][]").filter((code) => code in feeds);
    if (codes.some((code) => feeds[code].down)) return new Response("", { status: 500 });
    const data = codes.flatMap((fueltype) => {
      const { mwh, newest, oldest = "2026-01-01T00", zeros = [oldest, oldest], odd = {}, lit = ["00", "24"] } = feeds[fueltype];
      const start = Math.max(hoursOf(params.get("start")!), hoursOf(oldest));
      const end = Math.min(hoursOf(params.get("end")!), hoursOf(newest));
      return Array.from({ length: (end - start) / HOUR + 1 }, (_, i) => {
        const period = new Date(start + i * HOUR).toISOString().slice(0, 13);
        const dark = period.slice(11) < lit[0] || period.slice(11) >= lit[1];
        const usual = dark || (period >= zeros[0] && period < zeros[1]) ? 0 : mwh;
        const value = period in odd ? odd[period] : usual;
        return { period, respondent: params.get("facets[respondent][]"), fueltype, value: value === null ? null : String(value) };
      });
    }).sort((a, b) => a.period.localeCompare(b.period));
    return Response.json({ response: { total: data.length, data } });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const GWh = (twh: number | undefined) => (twh ?? 0) * 1000;
const hoursAddUp = ({ profile }: RegionData) => profile.reduce((total, gw) => total + gw, 0) * 30;

describe("the 30 days of a row from the EIA", () => {
  it("are the 720 hours up to its newest one", async () => {
    const { wind, solar } = await buildEiaIsoRegionPerFuel(config).run();
    expect(wind.lastUpdated).toBe("2026-12-25T02:00:00.000Z");
    expect(GWh(wind.generationTotalTWh)).toBeCloseTo(720, 6);
    expect(GWh(wind.totalTWh)).toBeCloseTo(720 * 0.05, 6);
    expect(GWh(solar.totalTWh)).toBeCloseTo(360 * 0.02, 6);
    for (const row of [wind, solar]) expect(hoursAddUp(row)).toBeCloseTo(GWh(row.totalTWh), 6);
  });

  it("hold for Texas and for the output beside a measured loss", async () => {
    const texas = await runErcot();
    const made = (fuel: string) => GWh(texas[`ercot-west-${fuel}`].generationTotalTWh) + GWh(texas[`ercot-east-${fuel}`].generationTotalTWh);
    expect(made("wind")).toBeCloseTo(720, 6);
    expect(texas["ercot-west-wind"].lastUpdated).toBe("2026-12-25T02:00:00.000Z");
    for (const row of Object.values(texas)) expect(hoursAddUp(row)).toBeCloseTo(GWh(row.totalTWh), 6);

    const { wind, solar } = await fetchEiaOutput("TEST");
    expect([wind.length, solar.length]).toEqual([720, 720]);
    expect(wind[0].utcTimestamp).toBe("2026-11-25T03:00:00.000Z");
  });

  it("need half of their hours in a small grid, and 660 in a large one", async () => {
    // Black Hills had 17 hours on 9 June 2026, after a gap of 61 days.
    const solarSince = async (oldest: string, largeFleets?: boolean) => {
      feeds.SUN = { mwh: 500, newest: "2026-12-25T03", oldest };
      return (await fetchEiaOutput("TEST", largeFleets)).solar.length;
    };
    expect(await solarSince("2026-12-24T11")).toBe(0);
    expect([await solarSince("2026-12-10T05"), await solarSince("2026-12-10T04")]).toEqual([0, 360]);
    expect([await solarSince("2026-11-27T17", true), await solarSince("2026-11-27T16", true)]).toEqual([0, 660]);
  });

  it("are still those of a feed whose newest hour is three days old", async () => {
    feeds.SUN.newest = "2026-12-23T10";
    expect((await fetchEiaOutput("TEST")).solar).toHaveLength(720);
  });
});

describe("the plants with a battery, which the EIA lists by themselves since July 2024", () => {
  const newest = "2026-12-25T03";
  const solarOf = async () => (await buildEiaIsoRegionPerFuel({ ...config, wasteMode: "unpublished" }).run()).solar;

  it("are added to those without one", async () => {
    feeds.SNB = { mwh: 100, newest };
    const solar = await solarOf();
    expect(solar.generationProfile).toEqual(Array(24).fill(0.6));
    expect(GWh(solar.generationTotalTWh)).toBeCloseTo(720 * 0.6, 6);
    expect(GWh((await buildEiaIsoRegionPerFuel(config).run()).solar.totalTWh)).toBeCloseTo(720 * 0.6 * 0.02, 6);
  });

  it("count in the hours that they have, before and after which the others stand alone", async () => {
    feeds.SNB = { mwh: 40, oldest: "2026-12-05T04", newest: "2026-12-10T03", odd: { "2026-12-07T12": null } };
    const { solar } = await fetchEiaOutput("TEST");
    expect(solar).toHaveLength(720);
    expect(solar.filter(({ mw }) => mw === 540)).toHaveLength(119);
    expect(solar.filter(({ mw }) => mw === 500)).toHaveLength(601);
  });

  describe("make a large part of the solar in the Tennessee Valley and five more grids, so there", () => {
    const solarOfTva = async (own: Partial<Record<"SUN" | "SNB", Partial<Feed>>>) => {
      feeds = { WND: feeds.WND, SUN: { mwh: 500, newest, ...own.SUN }, SNB: { mwh: 250, newest, ...own.SNB } };
      return (await fetchEiaOutput("TVA")).solar;
    };

    it("an hour needs both codes", async () => {
      const solar = await solarOfTva({ SUN: { odd: { "2026-12-11T15": null } }, SNB: { odd: { "2026-12-10T12": null } } });
      expect(solar).toHaveLength(718);
      expect(new Set(solar.map(({ mw }) => mw))).toEqual(new Set([750]));
    });

    it.each(["SUN", "SNB"])("the fuel ends when %s stops, however long ago that was", async (code) => {
      const solar = await solarOfTva({ [code]: { newest: "2026-12-23T10" } });
      expect(solar).toHaveLength(720);
      expect(solar.at(-1)).toEqual({ utcTimestamp: "2026-12-23T09:00:00.000Z", mw: 750 });
      // After four days there is no fuel. Its loader keeps the last good figures then.
      for (const stopped of ["2026-12-21T10", "2026-11-13T10", "2026-10-01T10"]) {
        expect(await solarOfTva({ [code]: { newest: stopped } }), stopped).toEqual([]);
      }
    });
  });

  it("are left out when they take more than they give", async () => {
    feeds.SNB = { mwh: -20, newest, odd: { "2026-12-10T12": 60 } };
    expect(GWh((await solarOf()).generationTotalTWh)).toBeCloseTo(360, 6);
  });
});

describe("an hour that the plants cannot have made", () => {
  const newest = "2026-12-25T03";

  it("is missing, whichever of the two codes has it", async () => {
    // The solar plants with batteries of the Tennessee Valley Authority, 18 September 2026.
    feeds.SNB = { mwh: 550, newest, odd: { "2026-12-10T12": 35_545, "2026-12-11T12": -1_200 } };
    feeds.SUN.odd = { "2026-12-12T12": 1_001 };
    const { solar } = await fetchEiaOutput("TVA");
    expect(solar).toHaveLength(717);
    expect(new Set(solar.map(({ mw }) => mw))).toEqual(new Set([1_050]));
  });

  it("is one of up to three days: more of them are the plants' own", async () => {
    const high = (days: string[]) => Object.fromEntries(days.map((day) => [`2026-12-${day}T12`, 5_000]));
    feeds.WND.odd = high(["01", "05", "10"]);
    expect(Math.max(...(await fetchEiaOutput("TEST")).wind.map(({ mw }) => mw))).toBe(1_000);
    feeds.WND.odd = high(["01", "05", "10", "15"]);
    expect(Math.max(...(await fetchEiaOutput("TEST")).wind.map(({ mw }) => mw))).toBe(5_000);
  });
});

describe("a gap that the EIA fills with zeros", () => {
  // An hour is stamped with its end, so 24 December runs from "2026-12-24T01" to "2026-12-25T00".
  const newest = "2026-12-25T03";

  it("ends the window of a large fleet, which stays 30 days long", async () => {
    feeds.SUN = { mwh: 500, newest, zeros: ["2026-12-23T04", "2026-12-26T00"] };
    const { solar } = await buildEiaIsoRegionPerFuel(config).run();
    expect(solar.lastUpdated).toBe("2026-12-23T02:00:00.000Z");
    expect(GWh(solar.generationTotalTWh)).toBeCloseTo(360, 6);
    expect(hoursAddUp(solar)).toBeCloseTo(GWh(solar.totalTWh), 6);
  });

  it.each([
    ["two days", ["2026-12-10T01", "2026-12-12T01"]],
    // The Southwest Power Pool's solar on 28 May 2025: a day in the grid's own time, with the night after it.
    ["a day of the grid's own clock", ["2026-12-10T07", "2026-12-11T13"]],
  ] as [string, [string, string]][])("is missing from the window, and makes neither the hours nor the total smaller: %s", async (_case, zeros) => {
    feeds.SUN = { mwh: 500, newest, zeros };
    const { solar } = await buildEiaIsoRegionPerFuel(config).run();
    expect(solar.lastUpdated).toBe("2026-12-25T02:00:00.000Z");
    expect(solar.generationProfile).toEqual(Array(24).fill(0.5));
    expect(GWh(solar.generationTotalTWh)).toBeCloseTo(360, 6);
    expect(GWh(solar.totalTWh)).toBeCloseTo(360 * 0.02, 6);
  });

  it("costs the window a day's hours for each day of solar, and not the nights beside it", async () => {
    const odd: Record<string, number> = {};
    for (const day of ["2026-12-08", "2026-12-18"]) for (let h = 14; h < 23; h++) odd[`${day}T${h}`] = 0;
    feeds.SUN = { mwh: 500, newest, lit: ["14", "23"], odd };
    const { solar } = await fetchEiaOutput("TEST", true);
    expect(solar).toHaveLength(28 * 24);
    expect(solar.filter(({ mw }) => mw > 0)).toHaveLength(28 * 9);
    const region = (await buildEiaIsoRegionPerFuel(config).run()).solar;
    expect(GWh(region.generationTotalTWh)).toBeCloseTo(30 * 9 * 0.5, 6);
  });

  it.each([72, 90, 96])("ends the data with the last output of the day, after %i hours of zeros", async (hours) => {
    const lastLit = hoursOf(newest) - hours * HOUR;
    const lit = new Date(lastLit).getUTCHours();
    vi.setSystemTime(hoursOf(newest) + 20 * HOUR); // inside the age limit of four days
    const two = (hour: number) => String(hour).padStart(2, "0");
    feeds.SUN = { mwh: 500, newest, lit: [two(lit), two(lit + 1)], zeros: [new Date(lastLit + HOUR).toISOString().slice(0, 13), "2026-12-26T00"] };
    const { solar } = await fetchEiaOutput("TEST", true);
    if (hours + 20 < 96) expect(solar.at(-1)!.utcTimestamp).toBe(new Date(lastLit - HOUR).toISOString());
    else expect(solar).toEqual([]);
  });

  it("is missing too when the plants with a battery have output", async () => {
    feeds.SUN = { mwh: 500, newest, zeros: ["2026-12-10T01", "2026-12-12T01"] };
    feeds.SNB = { mwh: 10, newest };
    const { solar } = await fetchEiaOutput("TEST", true);
    expect(solar).toHaveLength(28 * 24);
    expect(new Set(solar.map(({ mw }) => mw))).toEqual(new Set([510]));
  });

  it("is none for the plants with a battery alone, which stood still on New England's snow days", async () => {
    feeds.SNB = { mwh: 10, newest, zeros: ["2026-12-10T01", "2026-12-12T01"] };
    const { solar } = await fetchEiaOutput("TEST", true);
    expect(solar.filter(({ mw }) => mw === 510)).toHaveLength(28 * 24);
    expect(solar.filter(({ mw }) => mw === 500)).toHaveLength(2 * 24);
  });

  it("is no night, not even a long one at the end", async () => {
    feeds.SUN = { mwh: 500, newest, zeros: ["2026-12-24T12", "2026-12-26T00"] };
    const { solar } = await buildEiaIsoRegionPerFuel(config).run();
    expect(solar.lastUpdated).toBe("2026-12-25T02:00:00.000Z");
    expect(GWh(solar.generationTotalTWh)).toBeCloseTo(352, 6);
  });

  it("counts as it is for a small fleet, which can have such a day", async () => {
    feeds.SUN = { mwh: 5, newest, zeros: ["2026-12-10T01", "2026-12-12T01"] };
    const { solar } = await buildEiaIsoRegionPerFuel({ ...config, wasteMode: "unpublished" }).run();
    expect(GWh(solar.generationTotalTWh)).toBeCloseTo(28 * 24 * 0.005, 9);
  });
});

describe("a fuel that the EIA does not send", () => {
  const newest = "2026-12-25T03";
  const battery = { mwh: 10, newest };
  it.each<[string, Feed | undefined, Feed?]>([
    ["no hour from the last four days", { mwh: 500, newest: "2026-12-12T03" }],
    ["no answer", { mwh: 500, newest, down: true }],
    ["only zeros", { mwh: 0, newest }],
    ["zeros for five days", { mwh: 500, newest, zeros: ["2026-12-20T04", "2026-12-26T00"] }],
    ["four days of zeros in the last 30", { mwh: 500, newest, zeros: ["2026-12-10T01", "2026-12-14T01"] }],
    ["the same, with output from a few plants with a battery", { mwh: 500, newest, zeros: ["2026-12-10T01", "2026-12-14T01"] }, battery],
    ["only plants with a battery", undefined, battery],
    ["only zeros but for plants with a battery", { mwh: 0, newest }, battery],
  ])("keeps its last good figures, and the other fuel stays fresh: %s", async (_case, solar, withBattery) => {
    feeds = { WND: feeds.WND, ...(solar && { SUN: solar }), ...(withBattery && { SNB: withBattery }) };
    const texas = await runErcot();
    for (const id of ["ercot-west-solar", "ercot-east-solar"] as const) {
      expect(["cached", "degraded"]).toContain(texas[id].sourceStatus);
      expect(texas[id].totalTWh).toBeGreaterThan(0);
    }
    expect(texas["ercot-west-wind"].sourceStatus).toBeUndefined();
    expect(GWh(texas["ercot-west-wind"].generationTotalTWh) + GWh(texas["ercot-east-wind"].generationTotalTWh)).toBeCloseTo(720, 6);
  });

  it("may be a small fleet that stood still", async () => {
    feeds.SUN.zeros = ["2026-12-20T04", "2026-12-26T00"];
    const { solar } = await buildEiaIsoRegionPerFuel({ ...config, wasteMode: "unpublished" }).run();
    expect(GWh(solar.generationTotalTWh)).toBeCloseTo(300, 6);
  });

  it("is an error when the other one is not there either", async () => {
    feeds.WND.newest = "2026-12-12T03";
    feeds.SUN.newest = "2026-12-12T03";
    await expect(fetchEiaOutput("TEST")).resolves.toEqual({ wind: [], solar: [] });
    await expect(buildEiaIsoRegionPerFuel(config).run()).rejects.toThrow("gave no current wind or solar output");
    feeds.SUN.down = true;
    await expect(buildEiaIsoRegionPerFuel(config).run()).rejects.toThrow("HTTP 500");
  });
});
