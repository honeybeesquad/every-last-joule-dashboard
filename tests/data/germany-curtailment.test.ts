import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildGermanyRegions,
  hourlyMwh,
  LOSS_RATE,
  OPERATORS,
  parseGermanDateTime,
  parseGermanDecimal,
  parseMeasures,
  requestedPeriod,
  run,
  windShare,
  type HourlyOutput,
  type Measure,
} from "../../src/data/germany-curtailment.json.js";
import { divideByFuel } from "../../src/data/germany-distribution.json.js";
import { checkWindow } from "../../scripts/lib/window-ratio.js";
import { isPublishedZero } from "../../scripts/lib/zero-allowlist.js";
import { resetFetchDeadlineForTests } from "../../src/lib/fetch.js";
import { curtailmentShare } from "../../src/lib/generation-share.js";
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

  it.each([
    { problem: "columns that have moved", bad: row({ plant: "Park A; Teil 2" }) },
    { problem: "no end yet", bad: row({ to: ";", source: "Konventionell" }) },
    { problem: "no energy", bad: row({ mwh: "" }) },
  ])("leaves out one row in a hundred with $problem, and refuses a file with more", ({ bad }) => {
    const good = Array.from({ length: 100 }, () => row());
    expect(parseMeasures([HEADER, bad, ...good].join("\n"))).toHaveLength(100);
    expect(() => parseMeasures([HEADER, bad, bad, ...good].join("\n"))).toThrow("2 of 102 rows cannot be read");
  });

  it("refuses a file whose columns or time zone have changed", () => {
    expect(() => parseMeasures(HEADER.replace("GESAMTE_ARBEIT_MWH", "ARBEIT_GWH"))).toThrow("no column GESAMTE_ARBEIT_MWH");
    expect(() => parseMeasures([HEADER, row({ zone: "CET" })].join("\n"))).toThrow('in "CET", not UTC');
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
    const forDistributionGrids = [
      divideByFuel({ distributionCut: 0.21 * 2153, cut: { wind: 758, solar: 234 } }),
      { wind: 301, solar: 802 }, // published by fuel
      divideByFuel({ distributionCut: 0.41 * 2411, cut: { wind: 747, solar: 1157 } }),
      divideByFuel({ distributionCut: 0.29 * 2552, cut: { wind: 1194, solar: 145 } }),
    ];
    const sum = (fuel: "wind" | "solar") => forDistributionGrids.reduce((gwh, quarter) => gwh + quarter[fuel], 0);
    expect(LOSS_RATE.offshoreWind).toBeCloseTo(3351 / 26_100, 3);
    expect(LOSS_RATE.onshoreWind).toBeCloseTo((3225 - sum("wind")) / 106_500, 3);
    expect(LOSS_RATE.solar).toBeCloseTo((2704 - sum("solar")) / 74_100, 3);
  });
});

describe("buildGermanyRegions", () => {
  /** What a build three hours ago published. */
  const lastGood: Record<string, RegionData> = Object.fromEntries(
    Object.entries(buildGermanyRegions(OPERATORS.flatMap((o) => daily(o.name)), {}, PERIOD, NOW))
      .map(([id, region]) => [id, { ...region, lastSuccessAt: new Date(NOW.getTime() - 3 * HOUR).toISOString() }]),
  );
  const build = (measures: Measure[], output: Record<string, HourlyOutput> = {}, now = NOW) =>
    buildGermanyRegions(measures, output, PERIOD, now, lastGood);
  /** An order that cut no wind or solar. */
  const other = (operator: string, date: string): Measure =>
    ({ ...cut(operator, `${date}T08:00:00`, `${date}T09:00:00`, 0), renewableCut: false });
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

  it("shows the output of the same area and hours, and a share for wind only", () => {
    const { "germany-tennet-de-wind": wind, "germany-tennet-de-solar": solar } =
      build(daily("TenneT DE"), { "tennet-de": steadyOutput(1000, 4000, 6000) });
    expect(wind.generationTotalTWh).toBeCloseTo((30 * 24 * 5000) / 1e6, 10);
    expect(wind.generationProfile!.every((gw) => Math.abs(gw - 5) < 1e-9)).toBe(true);
    expect(curtailmentShare(wind)).toBeCloseTo(100 / (100 + 24 * 5000), 10);
    expect(solar.generationTotalTWh).toBeCloseTo((30 * 6 * 6000) / 1e6, 10);
    expect(solar.generationBasis).toBe("split-by-output");
    expect(curtailmentShare(solar)).toBeNull();
  });

  it("shows no share where the split gives wind less than nine tenths of the cuts", () => {
    // The cuts run from 05:00 to 07:00, before steadyOutput's sun is up.
    const atNoon = daily("TransnetBW").map((m) => ({ ...m, startMs: m.startMs + 5 * HOUR, endMs: m.endMs + 5 * HOUR }));
    const windOf = (measures: Measure[]) => build(measures, { transnetbw: steadyOutput(0, 1000, 8000) })["germany-transnetbw-wind"];
    expect(curtailmentShare(windOf(daily("TransnetBW")))).toBeGreaterThan(0);
    const mixed = windOf(atNoon);
    expect(mixed.totalTWh).toBeGreaterThan(0);
    expect(mixed.generationTotalTWh).toBeGreaterThan(0);
    expect(curtailmentShare(mixed)).toBeNull();
    // An operator that cut nothing lost nothing of its wind.
    expect(curtailmentShare(windOf(atNoon.map((m) => ({ ...m, renewableCut: false }))))).toBe(0);
  });

  it("brings an output with a gap up to the whole window, and shows none when most of a month is missing", () => {
    const withoutDays = (days: number) => {
      const output = steadyOutput(1000, 4000, 6000);
      for (let t = PERIOD.endMs - days * DAY; t < PERIOD.endMs; t += HOUR) (output.offshoreWind as Map<number, number>).delete(t);
      return build(daily("TenneT DE"), { "tennet-de": output });
    };
    expect(withoutDays(1)["germany-tennet-de-wind"].generationTotalTWh).toBeCloseTo((30 * 24 * 5000) / 1e6, 10);
    const { "germany-tennet-de-wind": wind, "germany-tennet-de-solar": solar } = withoutDays(3);
    expect(wind.generationTotalTWh).toBeUndefined();
    expect(wind.generationBasis).toBeUndefined();
    expect(wind.totalTWh).toBeGreaterThan(0);
    expect(solar.generationTotalTWh).toBeGreaterThan(0);
  });

  it("divides as in the last build when the output cannot be read", () => {
    const known = build(daily("TenneT DE"), { "tennet-de": steadyOutput(1000, 4000, 1000) });
    const unread = buildGermanyRegions(daily("TenneT DE"), {}, PERIOD, NOW, { ...lastGood, ...known });
    for (const id of ["germany-tennet-de-wind", "germany-tennet-de-solar"]) {
      expect(unread[id].totalTWh).toBeCloseTo(known[id].totalTWh, 12);
      expect(unread[id].sourceNote).toContain("as in the last build, because this month's output (SMARD) could not be read");
    }
    const without = buildGermanyRegions(OPERATORS.flatMap((o) => daily(o.name)), {}, PERIOD, NOW);
    expect(without["germany-tennet-de-wind"].sourceNote).toContain("by their output and loss rates in 2025, because");
    expect(without["germany-tennet-de-solar"].totalTWh).toBeGreaterThan(known["germany-tennet-de-solar"].totalTWh);
  });

  it("counts only the part of a measure that falls in the window", () => {
    const regions = build([
      cut("Amprion", "2026-11-22T18:00:00", "2026-11-23T06:00:00", 1200),
      cut("Amprion", "2026-12-22T18:00:00", "2026-12-23T06:00:00", 1200),
    ]);
    expect(regions["germany-amprion-wind"].totalTWh + regions["germany-amprion-solar"].totalTWh).toBeCloseTo(1200 / 1e6, 12);
  });

  it("calls an operator without cuts a measured zero while it reports other measures", () => {
    const regions = build([...daily("TenneT DE"), other("TransnetBW", "2026-12-20")]);
    for (const id of ["germany-transnetbw-wind", "germany-transnetbw-solar"]) {
      expect(regions[id]).toMatchObject({ totalTWh: 0, wasteStatus: "measured-zero", sourceStatus: "live" });
      expect(regions[id].sourceNote).toContain("The file lists none.");
      expect(isPublishedZero(regions[id])).toBe(true);
    }
  });

  it("calls solar a measured zero when the operator's cuts all fell at night", () => {
    const regions = build([...daily("TenneT DE"), cut("TransnetBW", "2026-12-20T01:00:00", "2026-12-20T02:00:00", 50)]);
    const [wind, solar] = [regions["germany-transnetbw-wind"], regions["germany-transnetbw-solar"]];
    expect(wind.totalTWh).toBeCloseTo(50 / 1e6, 12);
    expect(wind.wasteStatus).toBeUndefined();
    expect(solar).toMatchObject({ totalTWh: 0, wasteStatus: "measured-zero", sourceStatus: "live" });
    expect(isPublishedZero(solar)).toBe(true);
  });

  it("does not call the zero measured once the operator has been quiet for ten days, and shows no share", () => {
    const measures = [...daily("TenneT DE"), other("TransnetBW", "2026-12-05")];
    const wind = build(measures, { transnetbw: steadyOutput(0, 1000, 8000) })["germany-transnetbw-wind"];
    expect(wind).toMatchObject({ totalTWh: 0, sourceStatus: "degraded" });
    expect(wind.generationTotalTWh).toBeGreaterThan(0);
    expect(curtailmentShare(wind)).toBeNull();
    expect(wind.sourceNote).toContain("The file lists none. It has published no measure of any kind for 10 days");
    expect(isPublishedZero(wind)).toBe(false);
  });

  it("keeps the last good records of an operator without a row, and the others live", () => {
    const regions = build(daily("TenneT DE"));
    for (const id of ["germany-amprion-wind", "germany-amprion-solar"]) {
      expect(regions[id]).toEqual({ ...lastGood[id], sourceStatus: "cached" });
    }
    expect(regions["germany-tennet-de-wind"].sourceStatus).toBe("live");
    expect(() => buildGermanyRegions(daily("TenneT DE"), {}, PERIOD, NOW)).toThrow("no last-good record");
  });

  it("marks every region degraded when the file has cuts under a fifth name", () => {
    const measures = OPERATORS.flatMap((o) => (o.name === "TransnetBW" ? other(o.name, "2026-12-20") : daily(o.name)));
    const regions = build([...measures, cut("TenneT Germany", "2026-12-10T08:00:00", "2026-12-10T10:00:00", 2500)]);
    expect(Object.keys(regions)).toHaveLength(8);
    for (const region of Object.values(regions)) {
      expect(region.sourceStatus).toBe("degraded");
      expect(region.sourceNote).toContain("2.5 GWh of cuts under a name that is none of the four");
      expect(isPublishedZero(region)).toBe(false);
    }
  });

  it.each([
    { stray: "a few cuts", measure: cut("", "2026-12-10T08:00:00", "2026-12-10T10:00:00", 25) },
    { stray: "cuts from before the 30 days", measure: cut("TenneT Germany", "2026-11-22T08:00:00", "2026-11-22T10:00:00", 2500) },
  ])("lets $stray under a fifth name pass", ({ measure }) => {
    const regions = build([...daily("TenneT DE"), other("TransnetBW", "2026-12-20"), measure]);
    expect(regions["germany-tennet-de-wind"].sourceStatus).toBe("live");
    expect(regions["germany-transnetbw-wind"]).toMatchObject({ wasteStatus: "measured-zero", sourceStatus: "live" });
  });

  it("ends the window with the newest day in the file, and refuses a file that stops days before", () => {
    const upTo = (iso: string) => daily("TenneT DE").filter((m) => m.startMs < utc(iso));
    const late = build(upTo("2026-12-21T00:00:00"))["germany-tennet-de-wind"];
    expect(late.lastUpdated).toBe("2026-12-20T23:00:00.000Z");
    expect(late.sourceStatus).toBe("degraded");
    expect(checkWindow({ ...late })).toMatchObject({ status: "ok" });
    expect(() => build(upTo("2026-12-19T00:00:00"))).toThrow("a 30-day total needs 660");
  });
});

describe("when SMARD does not answer", () => {
  const csv = [
    HEADER,
    ...OPERATORS.map((o) => row({ operator: o.name, from: "20.12.2026;08:00", to: "20.12.2026;11:00", mwh: "900" })),
    row({ from: "22.12.2026;22:00", to: "22.12.2026;23:00", source: "Konventionell" }),
  ].join("\n");
  let hosts: string[];
  let fileTakesMs: number;

  beforeEach(() => {
    hosts = [];
    fileTakesMs = 0;
    vi.useFakeTimers({ now: NOW });
    vi.stubEnv("NETZTRANSPARENZ_CLIENT_ID", "test-dummy");
    vi.stubEnv("NETZTRANSPARENZ_CLIENT_SECRET", "test-dummy");
    vi.stubGlobal("fetch", async (url: string, { signal }: { signal: AbortSignal }) => {
      const { host, pathname } = new URL(url);
      hosts.push(host);
      if (pathname.endsWith("/token")) return Response.json({ access_token: "test-dummy" });
      return new Promise((resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
        if (pathname.includes("/redispatch/")) setTimeout(() => resolve(new Response(csv)), fileTakesMs);
      });
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    resetFetchDeadlineForTests();
  });

  it.each([
    { limit: "after a minute", deadlineMs: 180_000, seconds: 60 },
    { limit: "in time for the loader's own deadline", deadlineMs: 40_000, seconds: 36 },
  ])("serves the measured volumes, divided as before, $limit", async ({ deadlineMs, seconds }) => {
    const startedAt = Date.now();
    const running = run(NOW, { deadlineMs, startedAt });
    const finished = running.then(() => Date.now() - startedAt);
    await vi.advanceTimersByTimeAsync(deadlineMs);

    expect(await finished).toBe(seconds * 1000);
    const regions = await running;
    for (const { stem } of OPERATORS) {
      const [wind, solar] = [regions[`germany-${stem}-wind`], regions[`germany-${stem}-solar`]];
      expect(wind.totalTWh + solar.totalTWh).toBeCloseTo(900 / 1e6, 12);
      expect(wind.sourceStatus).toBe("live");
      expect(wind.sourceNote).toContain("because this month's output (SMARD) could not be read");
      expect(wind.generationTotalTWh).toBeUndefined();
    }
  });

  it("waits for a file of measures that takes longer than a build gives a request", async () => {
    vi.stubEnv("LOADER_FETCH_TIMEOUT_MS", "15000");
    vi.stubEnv("LOADER_FETCH_RETRIES", "1");
    fileTakesMs = 40_000;
    const running = run(NOW, { deadlineMs: 180_000, startedAt: Date.now() });
    await vi.advanceTimersByTimeAsync(180_000);
    expect((await running)["germany-tennet-de-wind"].sourceStatus).toBe("live");
    expect(hosts.filter((host) => host === "ds.netztransparenz.de")).toHaveLength(1);
  });

  it("asks SMARD only once the measures are in, so that stopping it cannot stop them", async () => {
    const running = run(NOW, { deadlineMs: 180_000, startedAt: Date.now() });
    await vi.advanceTimersByTimeAsync(180_000);
    await running;
    expect(hosts.slice(0, 2)).toEqual(["identity.netztransparenz.de", "ds.netztransparenz.de"]);
    expect(new Set(hosts.slice(2))).toEqual(new Set(["www.smard.de"]));
  });
});
