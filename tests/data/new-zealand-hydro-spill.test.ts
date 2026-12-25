import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildNewZealandHydro, loadNewZealandHydro, parseReport, thursdayUpTo, type Report,
} from "../../src/data/new-zealand-hydro-spill.json.js";
import { pdfToText } from "../../src/lib/pdf-text.js";

vi.mock("../../src/lib/pdf-text.js", () => ({ pdfToText: vi.fn() }));

const NOW = new Date("2026-12-25T10:00:00Z");

/** The sentences of the report of 17 December 2026, a week of floods, as the PDF's text comes out. */
const FLOOD = `
Thursday, 17 December 2026  Issue: 1548
Waikato System
Lake Levels -  Lake Taupō storage increased to 76.8% of nominal full at 438 GWh.
Generation -  Average generation decreased 2% to 269.2 MW.
Takapō
Generation -  Average Takapō generation decreased 29.7% to 77.5 MW.
Hydro Spill -  Lake Takapō spill was 13.1 cumecs.
Waitaki System
Generation -  Average Waitaki generation increased 7.3% to 1,070 MW.
Hydro Spill -  Lake Pūkaki spill was 420 cumecs.
River Flows -  Flows from the Ahuriri River increased to 103.9 cumecs while Waitaki River flows were higher than
Clutha System
Generation -  Average generation was 5.4% lower at 385 MW.
Hydro Spill -  Estimate Spill is 958.6 cumecs.
Manapōuri
Generation -  Average generation 12.3was % higher at 733 MW.
Hydro Spill -  Estimated spill at the Māraroa Weir was 986 cumecs.
`;

/** The same sentences two weeks before, when only the weir at Manapōuri let water past. */
const CALM = `
Thursday, 3 December 2026  Issue: 1546
Generation -  Average generation decreased 17.3% to 289.5 MW.
Generation -  Average Takapō generation remained steady at 148.8 MW.
Hydro Spill -  Lake Takapō did not spill.
Generation -  Average Waitaki generation decreased 17.9% to 869 MW.
Hydro Spill -  Lake Pūkaki did not spill.
Generation -  Average generation was 5.9% lower at 527 MW.
Hydro Spill -  The was no estimated spill
River Flows -  Total outflows from the lakes and Shotover River decreased to 559.8 cumecs.
Generation -  Average generation remained steady at 620 MW.
Hydro Spill -  Estimated spill at the Māraroa Weir was 167.2 cumecs.
`;

const THURSDAYS = ["2026-12-17", "2026-12-10", "2026-12-03", "2026-11-26", "2026-11-19"];
/** One river with a week's averages, and three that neither spill nor run. */
const only = (river: number, spillCumecs: number, outputMW: number) =>
  [0, 1, 2, 3].map((i) => (i === river ? { spillCumecs, outputMW } : { spillCumecs: 0, outputMW: 0 }));
const everyWeek = (rivers: Report["rivers"], days = THURSDAYS): Report[] => days.map((day) => ({ day, rivers }));
const MONTH_H = 720;

describe("the weekly report", () => {
  it("has the spill and the output of four rivers", () => {
    expect(parseReport(FLOOD)).toEqual([
      { outputMW: 77.5, spillCumecs: 13.1 },
      { outputMW: 1070, spillCumecs: 420 },
      { outputMW: 385, spillCumecs: 958.6 },
      { outputMW: 733, spillCumecs: 986 },
    ]);
  });

  it("says in words when a river did not spill", () => {
    expect(parseReport(CALM).map(({ spillCumecs }) => spillCumecs)).toEqual([0, 0, 0, 167.2]);
    const inFigures = CALM.replace("The was no estimated spill", "Estimate Spill is 0 cumecs");
    expect(parseReport(inFigures)).toEqual(parseReport(CALM));
  });

  it("is refused when a river's spill or output is missing", () => {
    expect(() => parseReport(FLOOD.replace("Lake Pūkaki spill was 420 cumecs", ""))).toThrow("no output and spill for Pūkaki");
    expect(() => parseReport(FLOOD.replace("spill was 13.1 cumecs", "spill was high"))).toThrow("no output and spill for Takapō");
    expect(() => parseReport(FLOOD.replace("lower at 385 MW", "lower"))).toThrow("no output and spill for Clutha");
    expect(() => parseReport("")).toThrow("no output and spill for Takapō");
  });
});

describe("New Zealand's hydro spill", () => {
  it("is the energy the water would have made where the turbines had room for all of it", () => {
    // Pūkaki's water misses three stations: 0.5004 + 0.4167 + 0.4167 MW for every cumec.
    const region = buildNewZealandHydro(everyWeek(only(1, 100, 1_000)), NOW);
    expect(region.totalTWh).toBeCloseTo((100 * 1.3338 * MONTH_H) / 1e6, 10);
    expect(region.profile.every((gw) => Math.abs(gw - 0.13338) < 1e-10)).toBe(true);
    expect(region.sourceNote).toContain("(Pūkaki 96 GWh). All the water spilled would have made 96 GWh.");
  });

  it("stops at the turbines' idle capacity, and the note has the rest", () => {
    // Clyde and Roxburgh have 752 MW and ran at 385, so 367 MW of 882 could have been used.
    const region = buildNewZealandHydro(everyWeek(only(2, 958.6, 385)), NOW);
    expect(region.totalTWh).toBeCloseTo((367 * MONTH_H) / 1e6, 10);
    expect(region.sourceNote).toContain("(Clutha 264 GWh). All the water spilled would have made 635 GWh.");
    expect(buildNewZealandHydro(everyWeek(only(2, 958.6, 760)), NOW).totalTWh).toBe(0);
  });

  it("asks at Lake Pūkaki only what the stations that the water missed had left", () => {
    // Output and spill together are 1,493 MW of water. Benmore, Aviemore and Waitaki make 1.29 of every 2.6238 of it,
    // 734 MW, so Ōhau A, B and C ran at 266 of their 688 MW.
    const usable = (spillMW: number, outputMW: number) =>
      (buildNewZealandHydro(everyWeek(only(1, spillMW / 1.3338, outputMW)), NOW).totalTWh * 1e6) / MONTH_H;
    expect(usable(493, 1_000)).toBeCloseTo(688 - (1_000 - (1_493 * 1.29) / 2.6238), 6);
    // The three can't make more than their 865 MW, and Ōhau never has more than its 688 to give.
    expect(usable(900, 1_200)).toBeCloseTo(688 - (1_200 - 865), 6);
    expect(usable(900, 100)).toBeCloseTo(688, 6);
    expect(usable(100, 1_553)).toBe(0);
  });

  it("leaves out the flow that the river below Manapōuri must have", () => {
    expect(buildNewZealandHydro(everyWeek(only(3, 26, 0)), NOW).totalTWh).toBeCloseTo((10 * 1.5314 * MONTH_H) / 1e6, 10);
    expect(buildNewZealandHydro(everyWeek(only(3, 12, 0)), NOW)).toMatchObject({ totalTWh: 0, wasteStatus: "measured-zero" });
  });

  it("covers the 30 days up to the newest report's date, beside the stations' output", () => {
    const flood = { day: "2026-12-17", rivers: parseReport(FLOOD) };
    const region = buildNewZealandHydro([flood, ...everyWeek(parseReport(CALM), THURSDAYS.slice(1))], NOW);
    // The turbines had room for all of it at Takapō, and for 419, 367 and 67 MW on the other rivers.
    const ohauMW = 1_070 - ((1_070 + 420 * 1.3338) * 1.29) / 2.6238;
    const floodMW = 13.1 * 1.5169 + (688 - ohauMW) + 367 + 67;
    const calmMW = 800 - 620;
    expect(region.totalTWh).toBeCloseTo((168 * floodMW + 552 * calmMW) / 1e6, 10);
    expect(region.generationTotalTWh).toBeCloseTo((168 * 2_265.5 + 552 * 2_164.8) / 1e6, 10);
    expect(region).toMatchObject({
      latestProfile: null,
      wasteStatus: "measured",
      sourceStatus: "live",
      generationBasis: "derived-from-generation",
      // The last hour of 16 December in New Zealand.
      lastUpdated: "2026-12-16T10:00:00.000Z",
    });
    expect(region.sourceNote).toContain("in the 30 days to 2026-12-16");
  });

  it("is called old when no report has come out for two weeks", () => {
    const reports = everyWeek(only(1, 100, 1_000));
    expect(buildNewZealandHydro(reports, new Date("2026-12-30T09:00:00Z")).sourceStatus).toBe("live");
    expect(buildNewZealandHydro(reports, new Date("2026-12-30T11:00:00Z")).sourceStatus).toBe("degraded");
  });

  it("is not built around a missing week", () => {
    const reports = everyWeek(only(1, 100, 1_000)).filter(({ day }) => day !== "2026-12-03");
    expect(() => buildNewZealandHydro(reports, NOW)).toThrow("Hydro Watch: 552 hours of data in 30 days");
  });
});

describe("the loader", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  /** The reports in the bucket. It answers 403 for a file that it does not have. */
  const bucket = (days: string[], failing: string[] = []) => {
    const asked: string[] = [];
    vi.stubEnv("LOADER_FETCH_RETRIES", "0");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(pdfToText).mockResolvedValue(FLOOD);
    vi.stubGlobal("fetch", async (url: string) => {
      const day = /HydroWatch\/(\d{4}-\d{2}-\d{2})_HydroWatch_Weekly\.pdf$/.exec(url)![1];
      asked.push(day);
      if (failing.includes(day)) return new Response("", { status: 503 });
      return days.includes(day) ? new Response("%PDF") : new Response("", { status: 403 });
    });
    return asked;
  };

  it("takes the newest report that is out and the four before it", async () => {
    const asked = bucket([...THURSDAYS, "2026-11-12"]);
    const region = await loadNewZealandHydro(NOW);
    expect(asked).toEqual(["2026-12-24", ...THURSDAYS]);
    expect(region.lastUpdated).toBe("2026-12-16T10:00:00.000Z");
  });

  it("does not go back a week when the newest report could not be read", async () => {
    bucket([...THURSDAYS, "2026-11-12"], ["2026-12-17"]);
    await expect(loadNewZealandHydro(NOW)).rejects.toThrow("HTTP 503");
  });

  it("does not make up thirty days from four reports", async () => {
    bucket(THURSDAYS.slice(0, 4));
    await expect(loadNewZealandHydro(NOW)).rejects.toThrow("only 4 of the 5 reports up to 2026-12-17");
  });

  it("fails when there is no recent report", async () => {
    const asked = bucket(["2026-11-12"]);
    await expect(loadNewZealandHydro(NOW)).rejects.toThrow("none of the reports of the last 6 weeks could be read");
    expect(asked).toHaveLength(6);
  });

  it("looks for a report under a Thursday's date", () => {
    expect(["2026-12-24", "2026-12-25", "2026-12-30", "2026-12-31"].map(thursdayUpTo)).toEqual([
      "2026-12-24", "2026-12-24", "2026-12-24", "2026-12-31",
    ]);
  });
});
