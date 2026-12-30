import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildIndia, countedYears, COUNTED_IDS, emergencyCounts, gridLimitCounts, OUTPUT_ONLY_IDS } from "../../src/data/india.json.js";
import { parseDelimitedRows } from "../../src/lib/csv.js";
import { REGIONS } from "../../src/lib/regions.js";
import type { RegionData } from "../../src/lib/types.js";
import { addDays } from "../../src/lib/zoned-days.js";

const NOW = new Date("2026-12-25T10:00:00Z");
const LAST = "2026-12-21";
const NATIONAL = "india-grid-india";
/** What is published for India beyond Grid-India's two tables, in the year to November 2026. */
const YEAR_GWH = 470 + 2417 + 3235 + 2481;

/** The highest cut in MW and the energy in GWh, for wind and for solar. */
type Cuts = readonly [windMW: number, windGWh: number, solarMW: number, solarGWh: number];
type CutsOf = (day: string, id: string) => Cuts | null;

const daysUpTo = (last: string, count: number) => Array.from({ length: count }, (_, i) => addDays(last, i - count + 1));
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** The same energy each day at another power, so that no day reads as a repeat. */
const daily = (day: string, windGWh: number, solarGWh: number): Cuts => {
  const mw = Date.parse(day) / 86_400_000;
  return [mw, windGWh, mw, solarGWh];
};
const noCuts: CutsOf = () => [0, 0, 0, 0];

function report(cutsOf: CutsOf, last = LAST): string {
  const lines = daysUpTo(last, 400).flatMap((day) =>
    COUNTED_IDS.flatMap((id) => {
      const cuts = cutsOf(day, id);
      return cuts ? [`${day},mw_mu,re_state,${id},${id},${cuts.join()}`] : [];
    }),
  );
  const columns = "date,layout,entity_kind,entity_name,region_id,wind_max_mw,wind_curtailed_gwh,solar_max_mw,solar_curtailed_gwh";
  return [columns, ...lines].join("\n");
}

/** The emergency table, with one station for each state. */
function emergencyReport(cutsOf: CutsOf, last = LAST): string {
  const grids: Record<string, string> = { "india-rajasthan": "north", "india-gujarat": "west", "india-madhya-pradesh": "west", "india-maharashtra": "west" };
  const lines = daysUpTo(last, 400).flatMap((day) =>
    COUNTED_IDS.flatMap((id) => {
      const cuts = cutsOf(day, id);
      return cuts ? [`${day},${grids[id] ?? "south"},Station of ${id},${id},${cuts.join()}`] : [];
    }),
  );
  return ["date,grid,entity_name,region_id,wind_max_mw,wind_curtailed_gwh,solar_max_mw,solar_curtailed_gwh", ...lines].join("\n");
}

interface Options {
  /** The cuts of the emergency table. None, unless given. */
  emergencies?: CutsOf;
  now?: Date;
  last?: string;
  /** A state's wind and solar output on a day, as the sheet has them. */
  made?: (day: string, id: string) => string;
  lastGood?: Readonly<Record<string, RegionData>>;
}

function build(cutsOf: CutsOf = noCuts, { now = NOW, last = LAST, made = () => "2.0,3.0", lastGood, emergencies = noCuts }: Options = {}) {
  const read = (file: string) => {
    if (file === "india-nldc-remc-vre-daily.csv") return report(cutsOf, last);
    if (file === "india-nldc-tras-down-daily.csv") return emergencyReport(emergencies, last);
    const id = file.replace("-gen-daily.csv", "");
    return ["date,wind_gwh,solar_gwh", ...daysUpTo(last, 60).map((day) => `${day},${made(day, id)}`)].join("\n");
  };
  return buildIndia(read, now, lastGood);
}

describe("the states with a daily count", () => {
  it("have the cuts of their 30 days, spread evenly over the hours", () => {
    const gujarat = build((day, id) => (id === "india-gujarat" ? daily(day, 0.5, 1.5) : [0, 0, 0, 0]))["india-gujarat"];
    expect(gujarat.totalTWh).toBeCloseTo(0.06, 10);
    expect(gujarat.profile).toEqual(Array(24).fill(60 / 720));
    expect(gujarat).toMatchObject({
      wasteStatus: "measured",
      fuelShare: { wind: 0.25, solar: 0.75 },
      lastUpdated: "2026-12-21T00:00:00.000Z",
      sourceStatus: "live",
    });
  });

  it("have both tables together, and say how much is in each", () => {
    const row = build((day) => daily(day, 0, 0.5), { emergencies: (day) => daily(day, 0.25, 1.25) })["india-rajasthan"];
    expect(row.totalTWh).toBeCloseTo(0.06, 10);
    expect(row.fuelShare!.wind).toBeCloseTo(0.125, 10);
    expect(row.sourceNote).toContain("60 GWh of wind and solar cut in the 30 days to 2026-12-21, 15 GWh for the limits of the grid and 45 GWh in emergencies");
  });

  it("end with the last day that both tables have", () => {
    const row = build((day) => daily(day, 0, 1), { emergencies: (day) => (day > "2026-12-18" ? null : daily(day, 0, 1)) })["india-rajasthan"];
    expect(row).toMatchObject({ lastUpdated: "2026-12-18T00:00:00.000Z" });
    expect(row.totalTWh).toBeCloseTo(0.06, 10);
  });

  it("take a day without a report to be like the others", () => {
    // Every third day is missing.
    const some = build((day) => (Date.parse(day) / 86_400_000) % 3 === 0 ? null : daily(day, 0, 1))["india-rajasthan"];
    expect(some.totalTWh).toBeCloseTo(0.03, 10);
    expect(some.sourceNote).toContain("20 of these days have a count");
  });

  it("are refused when fewer than half of the days have a report", () => {
    const thin: CutsOf = (day) => (day > addDays(LAST, -30) && day <= addDays(LAST, -14) ? null : daily(day, 0, 1));
    expect(() => build(thin)).toThrow("india-andhra-pradesh failed (14 of the 30 days to 2026-12-21 have a figure, and it takes half of them)");
  });

  it("say so when nothing was cut", () => {
    expect(build()["india-rajasthan"]).toMatchObject({ totalTWh: 0, wasteStatus: "measured-zero", fuelShare: { solar: 1, wind: 0 } });
  });

  it("read as stale once the reports stop", () => {
    expect(build(noCuts, { now: new Date("2026-12-31T00:00:00Z") })["india-gujarat"].sourceStatus).toBe("live");
    expect(build(noCuts, { now: new Date("2026-12-31T01:00:00Z") })["india-gujarat"].sourceStatus).toBe("degraded");
  });
});

describe("a day whose figures were printed before", () => {
  const counts = (cutsOf: CutsOf) => gridLimitCounts(parseDelimitedRows(report(cutsOf)), "india-gujarat").map(({ day }) => day);

  it("has no count", () => {
    const again: Cuts = [928, 2.96, 2407, 6.56];
    const days = counts((day) => (["2026-06-04", "2026-06-05", "2026-06-06"].includes(day) ? again : daily(day, 1, 2)));
    expect(days).toContain("2026-06-04");
    expect(days).not.toContain("2026-06-05");
    expect(days).not.toContain("2026-06-06");
    expect(days).toContain("2026-06-07");
  });

  it("has no count in any state when the whole table was printed before", () => {
    const onlyGujarat: CutsOf = (day, id) =>
      id === "india-gujarat" ? daily(day === "2026-06-05" ? "2026-06-04" : day, 1, 2) : noCuts(day, id);
    const days = gridLimitCounts(parseDelimitedRows(report(onlyGujarat)), "india-rajasthan").map(({ day }) => day);
    expect(days).toContain("2026-06-04");
    expect(days).not.toContain("2026-06-05");
    expect(days).toHaveLength(399);
  });

  it("has a count in the states whose lines are new", () => {
    const again: CutsOf = (day, id) => daily(id === "india-gujarat" && day === "2026-06-05" ? "2026-06-04" : day, 1, 2);
    const counted = (id: string) => gridLimitCounts(parseDelimitedRows(report(again)), id).length;
    expect([counted("india-gujarat"), counted("india-rajasthan")]).toEqual([399, 400]);
  });

  it("counts when the energy is the same at another power, or when nothing was cut", () => {
    expect(counts((day) => daily(day, 1, 2))).toHaveLength(400);
    expect(counts(noCuts)).toHaveLength(400);
    expect(counts(() => [0, 0, 120, 0])).toHaveLength(400);
  });
});

describe("the emergency table", () => {
  const counted = (cutsOf: CutsOf, id: string) => emergencyCounts(parseDelimitedRows(emergencyReport(cutsOf)), id);

  it("has no count in the part of a regional grid that was printed before", () => {
    const again: CutsOf = (day, id) => daily(id !== "india-rajasthan" && day === "2026-06-05" ? "2026-06-04" : day, 1, 2);
    expect(COUNTED_IDS.map((id) => counted(again, id).length)).toEqual(COUNTED_IDS.map((id) => (id === "india-rajasthan" ? 400 : 399)));
  });

  it("has no count when the power was printed before and only the energy differs", () => {
    const again: CutsOf = (day) => (day === "2026-06-05" ? [100, 0, 1200, 6.1] : day === "2026-06-04" ? [100, 0, 1200, 6] : daily(day, 1, 2));
    expect(counted(again, "india-gujarat").map(({ day }) => day)).not.toContain("2026-06-05");
  });

  it("adds up the stations of a state, without the empty fields", () => {
    const table = [
      "date,grid,entity_name,region_id,wind_max_mw,wind_curtailed_gwh,solar_max_mw,solar_curtailed_gwh",
      "2026-07-08,west,Neemuch,india-madhya-pradesh,0,0.0000,128,",
      "2026-07-08,west,Rewa,india-madhya-pradesh,10,0.0200,181,0.4700",
      "2026-07-08,west,Bhuj,india-gujarat,180,0.3500,0,0.0000",
    ].join("\n");
    expect(emergencyCounts(parseDelimitedRows(table), "india-madhya-pradesh")).toEqual([{ day: "2026-07-08", wind: 0.02, solar: 0.47 }]);
    // On this day too much of Karnataka's part was wrong, and the parser left the state out.
    expect(emergencyCounts(parseDelimitedRows(`${table}\n2026-07-07,south,Gadag,india-karnataka,5,0.0100,0,0.0000\n2026-07-08,south,Karur,india-tamil-nadu,5,0.0100,0,0.0000`), "india-karnataka"))
      .toEqual([{ day: "2026-07-07", wind: 0.01, solar: 0 }]);
  });
});

describe("the other states", () => {
  it("have their output and no figure for the waste", () => {
    const rows = build();
    for (const id of OUTPUT_ONLY_IDS) {
      expect(rows[id]).toMatchObject({ wasteStatus: "unpublished", totalTWh: 0, fuelShare: { wind: 0.4, solar: 0.6 } });
      expect(rows[id].generationTotalTWh).toBeCloseTo(0.15, 10);
      expect(sum(rows[id].generationProfile!) * 30).toBeCloseTo(150, 8);
    }
  });

  it("have solar by day only, with the most around noon in India", () => {
    const { generationProfile } = build(noCuts, { made: () => "0,4.8" })["india-punjab"];
    expect(generationProfile!.indexOf(Math.max(...generationProfile!))).toBe(6);
    expect(generationProfile![18]).toBe(0);
  });

  it("leave out a day with something else than energy in the sheet", () => {
    // Excel's number for 14 October 2025, and a blank cell.
    const odd: Record<string, string> = { "2026-12-10": "0,45944", "2026-12-11": ",3.0" };
    const rows = build(noCuts, { made: (day) => odd[day] ?? "2.0,3.0" });
    expect(rows["india-kerala"].generationTotalTWh).toBeCloseTo(0.15, 10);
  });

  it("read as stale a week after the last sheet", () => {
    expect(build(noCuts, { now: new Date("2026-12-28T00:00:00Z") })["india-kerala"].sourceStatus).toBe("live");
    expect(build(noCuts, { now: new Date("2026-12-28T01:00:00Z") })["india-kerala"].sourceStatus).toBe("degraded");
  });
});

describe("the national row", () => {
  const twoADay: CutsOf = (day, id) => daily(day, 0, id === "india-gujarat" ? 1.5 : 0.25);

  it("has the solar that the national total holds beyond the counts of both tables", () => {
    // The 30 days to 30 May 2026 are all in May. The states have 3.25 GWh of solar a day.
    const now = new Date("2026-05-31T10:00:00Z");
    expect(build(noCuts, { now })[NATIONAL].totalTWh * 1000).toBeCloseTo((3235 * 30) / 31, 6);
    expect(build(twoADay, { now })[NATIONAL].totalTWh * 1000).toBeCloseTo(((3235 - 3.25 * 31) * 30) / 31, 6);
    expect(build(noCuts, { now, emergencies: twoADay })[NATIONAL].totalTWh * 1000).toBeCloseTo(((3235 - 3.25 * 31) * 30) / 31, 6);
  });

  it("takes only the emergency cuts from Ember's figure for January to March, which leaves out the plants on the states' grids", () => {
    const now = new Date("2027-02-15T10:00:00Z");
    expect(build(twoADay, { now })[NATIONAL].totalTWh * 1000).toBeCloseTo((470 * 30) / 90, 6);
    expect(build(noCuts, { now, emergencies: twoADay })[NATIONAL].totalTWh * 1000).toBeCloseTo(((470 - 3.25 * 90) * 30) / 90, 6);
  });

  it("has a year's volume, and nothing in the months without a published figure", () => {
    expect(build()[NATIONAL].annualWasteTWh! * 1000).toBeCloseTo(YEAR_GWH, 6);
    expect(build()[NATIONAL]).toMatchObject({ totalTWh: 0, wasteStatus: "unpublished" });
    expect(build()[NATIONAL].sourceNote).toContain("So there is no figure for the last 30 days.");
    const { annualWasteTWh } = build(twoADay, { emergencies: twoADay })[NATIONAL];
    expect(annualWasteTWh! * 1000).toBeCloseTo(YEAR_GWH - 3.25 * (90 + 2 * 91), 6);
  });

  it("has a figure when half of the 30 days are in January to June, and takes the others to be like them", () => {
    const at = (day: string) => build(noCuts, { now: new Date(`${day}T10:00:00Z`) })[NATIONAL];
    const january = (470 * 30) / 90;
    expect(at("2027-01-15")).toMatchObject({ totalTWh: 0, wasteStatus: "unpublished" });
    expect(at("2027-01-16").totalTWh * 1000).toBeCloseTo(january, 6);
    expect(at("2027-01-16").wasteStatus).toBeUndefined();
    expect(at("2027-02-15").totalTWh * 1000).toBeCloseTo(january, 6);
    expect(at("2027-07-16").totalTWh * 1000).toBeCloseTo(2481, 6);
    expect(at("2027-07-16").sourceNote).toContain("at the rate of 2026-06.");
    expect(at("2027-07-17")).toMatchObject({ totalTWh: 0, wasteStatus: "unpublished" });
  });

  it("reads as stale with its output, a week after the last sheet", () => {
    const at = (time: string) => build(noCuts, { now: new Date(time) })[NATIONAL];
    expect(at("2026-12-28T00:00:00Z").sourceStatus).toBe("live");
    expect(at("2026-12-28T01:00:00Z")).toMatchObject({ sourceStatus: "degraded", lastSuccessAt: "2026-12-21T00:00:00.000Z" });
  });

  it("is an estimate, beside the output of the whole country", () => {
    const row = build(noCuts, { now: new Date("2026-05-31T10:00:00Z") })[NATIONAL];
    expect(row.wasteStatus).toBeUndefined();
    expect(row.generationBasis).toBe("anchor-implied");
    expect(row.generationTotalTWh).toBeCloseTo(0.15 * (COUNTED_IDS.length + OUTPUT_ONLY_IDS.length), 10);
    expect(row.sourceNote).toContain("at the rate of 2026-05");
  });

  it("is solar, on the hours of the day", () => {
    const { profile, fuelShare, totalTWh } = build(noCuts, { now: new Date("2026-05-31T10:00:00Z") })[NATIONAL];
    expect(fuelShare).toEqual({ solar: 1, wind: 0 });
    expect((sum(profile) * 30) / 1000).toBeCloseTo(totalTWh, 10);
    expect(profile[18]).toBe(0);
  });

  it("is refused when the daily table does not go back to the months of the totals", () => {
    const recent: CutsOf = (day) => (day < "2026-07-01" ? null : [0, 0, 0, 0]);
    expect(() => build(recent)).toThrow("india-grid-india failed (0 of the 30 days to 2026-04-30 have a figure");
  });
});

describe("a row that cannot be made", () => {
  const before = build((day) => daily(day, 0, 0.5));
  const keptFrom = (id: string) => ({ ...before[id], sourceStatus: "degraded" });

  it("keeps its last good record, and the others are fresh", () => {
    const thin: CutsOf = (day, id) =>
      id === "india-maharashtra" && day > addDays(LAST, -30) && day <= addDays(LAST, -14) ? null : daily(day, 0, 1);
    const rows = build(thin, { lastGood: before });
    expect(rows["india-maharashtra"]).toEqual(keptFrom("india-maharashtra"));
    expect(rows["india-gujarat"].totalTWh).toBeCloseTo(0.03, 10);
    expect(rows[NATIONAL].annualWasteTWh).toBeCloseTo(build((day) => daily(day, 0, 1))[NATIONAL].annualWasteTWh!, 10);
  });

  it("is the national one when a single state misses half of a month", () => {
    const may: CutsOf = (day, id) => (id === "india-gujarat" && day >= "2026-05-10" && day < "2026-06" ? null : daily(day, 0, 1));
    const rows = build(may, { lastGood: before });
    expect(rows[NATIONAL]).toEqual(keptFrom(NATIONAL));
    expect(rows["india-gujarat"].totalTWh).toBeCloseTo(0.03, 10);
  });

  it("is the state and the country when an output sheet has no energy", () => {
    const rows = build(noCuts, { lastGood: before, made: (_, id) => (id === "india-assam" ? "-,-" : "4.0,6.0") });
    expect(rows["india-assam"]).toEqual(keptFrom("india-assam"));
    expect(rows[NATIONAL]).toEqual(keptFrom(NATIONAL));
    expect(rows["india-kerala"].generationTotalTWh).toBeCloseTo(0.3, 10);
  });
});

it("a year has the counted states only, and leaves out one with too few days", () => {
  const thin: CutsOf = (day, id) => (id === "india-gujarat" && day < "2026-12-01" ? null : daily(day, 0, 1));
  const read = (file: string) => (file === "india-nldc-tras-down-daily.csv" ? emergencyReport(noCuts) : report(thin));
  const years = countedYears(read);
  expect(years.has("india-gujarat")).toBe(false);
  expect(years.get("india-rajasthan")).toBeCloseTo(0.365, 10);
});

it("the rows are India's wind and solar regions", () => {
  const regions = REGIONS.filter((region) => region.country === "IND" && region.kind !== "hydro");
  expect(Object.keys(build()).sort()).toEqual(regions.map((region) => region.id).sort());
});

// The relay can still add or correct a day, so nothing here may depend on a single one.
describe("the files in the repo, up to 21 December 2026", () => {
  const read = (file: string) => {
    const [columns, ...lines] = readFileSync(new URL(`../../data/historical/${file}`, import.meta.url), "utf-8").trim().split("\n");
    return [columns, ...lines.filter((line) => line.slice(0, 10) <= LAST)].join("\n");
  };

  const emergencies = () => parseDelimitedRows(read("india-nldc-tras-down-daily.csv"));

  it("leave between 6 and 7 TWh of the year to November 2026 beyond the eight states", () => {
    const { annualWasteTWh } = buildIndia(read, NOW)[NATIONAL];
    expect(annualWasteTWh).toBeGreaterThan(6);
    expect(annualWasteTWh).toBeLessThan(7);
  });

  it("have the emergency cuts that CREA counted from April to June 2026, less those that cannot be right", () => {
    // CREA has 211 GWh of wind and 1,286 of solar. The report's own figures make 212 and 1,284, and on some days the
    // parser leaves out or puts right a part of them.
    const days = COUNTED_IDS.flatMap((id) => emergencyCounts(emergencies(), id)).filter(({ day }) => day >= "2026-04-01" && day <= "2026-06-30");
    expect(Math.abs(sum(days.map((day) => day.wind)) - 190)).toBeLessThan(3);
    expect(Math.abs(sum(days.map((day) => day.solar)) - 1269)).toBeLessThan(3);
  });

  it("have energy in the columns for energy, not power", () => {
    // The report changed the order of the two in May 2025. A state had at most 21 GWh on a day, and power in the hundreds.
    const table = parseDelimitedRows(read("india-nldc-remc-vre-daily.csv"));
    for (const id of COUNTED_IDS) {
      expect(Math.max(...gridLimitCounts(table, id).map((day) => day.wind + day.solar)), id).toBeLessThan(40);
      expect(Math.max(...emergencyCounts(emergencies(), id).map((day) => day.wind + day.solar)), id).toBeLessThan(80);
    }
  });
});
