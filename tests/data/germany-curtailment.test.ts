import { describe, expect, it } from "vitest";
import {
  buildGermanyRegions,
  hourlyMwh,
  LOSS_RATE,
  OPERATORS,
  parseGermanDateTime,
  parseGermanDecimal,
  parseMeasures,
  requestedPeriod,
  windShare,
  type HourlyOutput,
  type Measure,
} from "../../src/data/germany-curtailment.json.js";
import { checkWindow } from "../../scripts/lib/window-ratio.js";
import { isPublishedZero } from "../../scripts/lib/zero-allowlist.js";
import type { RegionData } from "../../src/lib/types.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const HEADER =
  "BEGINN_DATUM;BEGINN_UHRZEIT;ZEITZONE_VON;ENDE_DATUM;ENDE_UHRZEIT;ZEITZONE_BIS;GRUND_DER_MASSNAHME;RICHTUNG;" +
  "MITTLERE_LEISTUNG_MW;MAXIMALE_LEISTUNG_MW;GESAMTE_ARBEIT_MWH;ANWEISENDER_UENB;ANFORDERNDER_UENB;BETROFFENE_ANLAGE;PRIMAERENERGIEART";

function row({
  from = "01.12.2026;08:00",
  to = "01.12.2026;11:00",
  zone = "UTC",
  direction = "Wirkleistungseinspeisung reduzieren",
  mwh = "900",
  operator = "TenneT DE",
  plant = "Windpark A",
  source = "Erneuerbar",
} = {}): string {
  return `${from};${zone};${to};${zone};Strombedingter Redispatch;${direction};300;350;${mwh};${operator};${operator};${plant};${source}`;
}

const utc = (iso: string) => Date.parse(`${iso}Z`);
const NOW = new Date("2026-12-24T21:30:00Z");
const PERIOD = requestedPeriod(NOW);
const tennet = OPERATORS.find((o) => o.stem === "tennet-de")!;
const transnet = OPERATORS.find((o) => o.stem === "transnetbw")!;

const cut = (operator: string, from: string, to: string, mwh: number): Measure =>
  ({ operator, renewableCut: true, startMs: utc(from), endMs: utc(to), mwh });

/** One cut a day from 05:00 to 07:00, 100 MWh, over the whole requested period. */
const daily = (operator: string): Measure[] => {
  const measures: Measure[] = [];
  for (let t = PERIOD.startMs; t < PERIOD.endMs; t += DAY) {
    measures.push({ operator, renewableCut: true, startMs: t + 5 * HOUR, endMs: t + 7 * HOUR, mwh: 100 });
  }
  return measures;
};

/** Output that is the same in every hour, except that solar runs from 08:00 to 14:00. */
function steadyOutput(offshore: number, onshore: number, solarByDay: number): HourlyOutput {
  const offshoreWind = new Map<number, number>();
  const onshoreWind = new Map<number, number>();
  const solar = new Map<number, number>();
  for (let t = PERIOD.startMs; t < PERIOD.endMs; t += HOUR) {
    const hour = new Date(t).getUTCHours();
    offshoreWind.set(t, offshore);
    onshoreWind.set(t, onshore);
    solar.set(t, hour >= 8 && hour < 14 ? solarByDay : 0);
  }
  return { offshoreWind, onshoreWind, solar };
}

describe("the redispatch file", () => {
  it("reads German numbers and UTC times", () => {
    expect(parseGermanDecimal("385")).toBe(385);
    expect(parseGermanDecimal("1.234,56")).toBeCloseTo(1234.56);
    expect(parseGermanDecimal("1.000.000,00")).toBe(1_000_000);
    expect(() => parseGermanDecimal("")).toThrow("Cannot parse");
    expect(() => parseGermanDecimal("abc")).toThrow("Cannot parse");
    expect(parseGermanDateTime("31.12.2026", "23:45")).toBe(utc("2026-12-31T23:45:00"));
    expect(() => parseGermanDateTime("2026-12-31", "23:45")).toThrow("Cannot parse");
  });

  it("tells cuts of renewable output from every other measure", () => {
    const measures = parseMeasures([
      `\uFEFF${HEADER}`,
      row({ mwh: "1.234,5" }),
      row({ direction: "Wirkleistungseinspeisung erhöhen" }),
      row({ source: "Konventionell" }),
      "",
    ].join("\r\n"));
    expect(measures.map((m) => m.renewableCut)).toEqual([true, false, false]);
    expect(measures[0]).toEqual({
      operator: "TenneT DE",
      renewableCut: true,
      startMs: utc("2026-12-01T08:00:00"),
      endMs: utc("2026-12-01T11:00:00"),
      mwh: 1234.5,
    });
  });

  it("leaves out a row whose columns have moved, and refuses a changed file", () => {
    expect(parseMeasures([HEADER, row({ plant: "Park A; Teil 2" }), row()].join("\n"))).toHaveLength(1);
    expect(() => parseMeasures(HEADER.replace("GESAMTE_ARBEIT_MWH", "ARBEIT_GWH"))).toThrow("no column GESAMTE_ARBEIT_MWH");
    expect(() => parseMeasures([HEADER, row({ zone: "CET" })].join("\n"))).toThrow("in CET, not UTC");
  });
});

describe("a measure's energy", () => {
  it("is spread evenly over the time it ran", () => {
    const hourly = hourlyMwh([cut("50Hertz", "2026-12-01T08:30:00", "2026-12-01T10:45:00", 270)]);
    expect([...hourly]).toEqual([
      [utc("2026-12-01T08:00:00"), 60],
      [utc("2026-12-01T09:00:00"), 120],
      [utc("2026-12-01T10:00:00"), 90],
    ]);
  });

  it("adds up where measures overlap, and stays in its hour when it has no length", () => {
    const hourly = hourlyMwh([
      cut("50Hertz", "2026-12-01T08:00:00", "2026-12-01T10:00:00", 200),
      cut("50Hertz", "2026-12-01T09:00:00", "2026-12-01T10:00:00", 50),
      cut("50Hertz", "2026-12-01T09:20:00", "2026-12-01T09:20:00", 7),
    ]);
    expect(hourly.get(utc("2026-12-01T08:00:00"))).toBe(100);
    expect(hourly.get(utc("2026-12-01T09:00:00"))).toBe(157);
  });
});

describe("the division between wind and solar", () => {
  const noon = utc("2026-12-10T11:00:00");
  const night = utc("2026-12-10T02:00:00");

  it("follows each hour's output and the loss rates", () => {
    const output = steadyOutput(1000, 4000, 6000);
    const wind = 1000 * LOSS_RATE.offshoreWind + 4000 * LOSS_RATE.onshoreWind;
    const solar = 6000 * LOSS_RATE.solar;
    expect(windShare(tennet, output, noon)).toBeCloseTo(wind / (wind + solar), 10);
    expect(windShare(tennet, output, night)).toBe(1);
  });

  it("uses the shares of 2025 for an hour without output, with no solar at night", () => {
    const gap = steadyOutput(1000, 4000, 6000);
    (gap.offshoreWind as Map<number, number>).delete(noon);
    for (const output of [undefined, gap]) {
      expect(windShare(tennet, output, noon)).toBeGreaterThan(0.5);
      expect(windShare(tennet, output, noon)).toBeLessThan(0.9);
    }
    expect(windShare(tennet, undefined, night)).toBe(1);
    expect(windShare(transnet, undefined, noon)).toBeLessThan(windShare(tennet, undefined, noon));
  });

  it("holds the loss rates that the regulator's 2025 volumes give", () => {
    const transmission = 0.65 * 9379;
    const onshoreAndSolar = (transmission - 3351) / (3225 + 2704);
    expect(LOSS_RATE.offshoreWind).toBeCloseTo(3351 / 26_100, 3);
    expect(LOSS_RATE.onshoreWind).toBeCloseTo((3225 * onshoreAndSolar) / 106_500, 3);
    expect(LOSS_RATE.solar).toBeCloseTo((2704 * onshoreAndSolar) / 74_100, 3);
  });
});

describe("buildGermanyRegions", () => {
  const build = (measures: Measure[], output: Record<string, HourlyOutput> = {}, now = NOW) =>
    buildGermanyRegions(measures, output, PERIOD, now);
  const sum = (r: RegionData) => r.profile.reduce((a, b) => a + b, 0);

  it("asks for the 30 days to the day before yesterday, and the day in front of them", () => {
    expect(PERIOD).toEqual({ startMs: utc("2026-11-22T00:00:00"), endMs: utc("2026-12-23T00:00:00") });
  });

  it("divides by the days, not by the number of measures", () => {
    // Two cuts a day in the same hours, as separate measures, are 100 MW on average, not 50.
    const regions = build([...daily("TenneT DE"), ...daily("TenneT DE")], { "tennet-de": steadyOutput(1000, 4000, 0) });
    const wind = regions["germany-tennet-de-wind"];
    expect(wind.profile[5]).toBeCloseTo(0.1, 10);
    expect(wind.profile[7]).toBe(0);
    expect(wind.totalTWh).toBeCloseTo((30 * 200) / 1e6, 10);
    expect(checkWindow({ ...wind })).toMatchObject({ status: "ok" });
    expect(wind.lastUpdated).toBe("2026-12-22T23:00:00.000Z");
    expect(wind.sourceStatus).toBe("live");
    expect(wind.sourceNote).toContain("2026-11-23 to 2026-12-22");
  });

  it("keeps the operator's volume whole and shows no solar at night", () => {
    const measures = [cut("50Hertz", "2026-12-10T00:00:00", "2026-12-11T00:00:00", 2400), ...daily("Amprion")];
    const regions = build(measures, { "50hertz": steadyOutput(0, 5000, 5000) });
    const [wind, solar] = [regions["germany-50hertz-wind"], regions["germany-50hertz-solar"]];
    expect(wind.totalTWh + solar.totalTWh).toBeCloseTo(2400 / 1e6, 12);
    expect(solar.totalTWh).toBeGreaterThan(0);
    solar.profile.forEach((gw, hour) => expect(gw > 0).toBe(hour >= 8 && hour < 14));
    expect(wind.sourceNote).toContain("the split is an estimate");
    expect(sum(wind) * 30 / 1000).toBeCloseTo(wind.totalTWh, 10);
  });

  it("counts only the part of a measure that falls in the window", () => {
    const regions = build([
      cut("Amprion", "2026-11-22T18:00:00", "2026-11-23T06:00:00", 1200),
      cut("Amprion", "2026-12-22T18:00:00", "2026-12-23T06:00:00", 1200),
    ]);
    expect(regions["germany-amprion-wind"].totalTWh + regions["germany-amprion-solar"].totalTWh).toBeCloseTo(1200 / 1e6, 12);
  });

  it("calls an operator without cuts a measured zero while it reports other measures", () => {
    const other: Measure = { ...cut("TransnetBW", "2026-12-20T08:00:00", "2026-12-20T09:00:00", 0), renewableCut: false };
    const regions = build([...daily("TenneT DE"), other]);
    for (const id of ["germany-transnetbw-wind", "germany-transnetbw-solar"]) {
      expect(regions[id]).toMatchObject({ totalTWh: 0, wasteStatus: "measured-zero", sourceStatus: "live" });
      expect(regions[id].sourceNote).toContain("It turned down none.");
      expect(isPublishedZero(regions[id])).toBe(true);
    }
    // Amprion has no row of any kind, so its zero may be a gap.
    expect(regions["germany-amprion-wind"].sourceStatus).toBe("degraded");
    expect(isPublishedZero(regions["germany-amprion-wind"])).toBe(false);
  });

  it("ends the window with the newest day in the file, and refuses a file that stops days before", () => {
    const upTo = (iso: string) => daily("TenneT DE").filter((m) => m.startMs < utc(iso));
    const late = build(upTo("2026-12-21T00:00:00"))["germany-tennet-de-wind"];
    expect(late.lastUpdated).toBe("2026-12-20T23:00:00.000Z");
    expect(late.sourceStatus).toBe("degraded");
    expect(checkWindow({ ...late })).toMatchObject({ status: "ok" });
    expect(() => build(upTo("2026-12-19T00:00:00"))).toThrow("a 30-day total needs 660");
    expect(() => build([])).toThrow("0 hours of data");
  });
});
