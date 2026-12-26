import { describe, expect, it, vi } from "vitest";
import { archiveUrl, buildSpain, fetchArchive, parseSpanishDay, readArchive, type SpanishDay } from "../../src/data/spain-grid-cuts.json";
import { curtailmentShare } from "../../src/lib/generation-share";
import { addDays } from "../../src/lib/zoned-days";
import { makeZip } from "../lib/make-zip";

const NOW = new Date("2026-12-24T12:00:00Z");
const DAY = "2026-12-20";
const EMPTY = "Sin contenido";
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

type Row = [code: string, direction: "Bajar" | "Subir", technology: string, cuts: Record<number, string>];
type Output = [technology: string, output: Record<number, string>];

const upTo = (quarters: number) => Array.from({ length: quarters }, (_, i) => i + 1);

/** Sheet 02 as REE lays it out: units, dates and the programme's name, the header, then one row per technology. */
function programme(rows: Output[], quarters = 96): string {
  const numbers = upTo(quarters);
  return [
    `;Indicadores;Programa (MWh);${numbers.map(() => "Programa (MWh)").join(";")}`,
    `;Dia;20-dic-2026;${numbers.map(() => "20-dic-2026").join(";")}`,
    `;Programa;P48;${numbers.map(() => "P48").join(";")}`,
    `Concepto;Cuarto de Hora del dia;Total;${numbers.join(";")}`,
    ...rows.map(([technology, output]) => [technology, "", "0,000", ...numbers.map((n) => output[n] ?? "0,000")].join(";")),
    "",
  ].join("\r\n");
}

/** Sheet 03 or 08: units and dates, the header, then one row per code and technology. */
function sheet(rows: Row[], quarters = 96): string {
  const numbers = upTo(quarters);
  return [
    `;;;;Indicadores;${numbers.map(() => "MWh").join(";")}`,
    `;;;;Dia;${numbers.map(() => "20-dic-2026").join(";")}`,
    `Redespacho;Sentido;Concepto;Tipo Restricción;Cuarto de Hora del dia;Total;${numbers.join(";")};`,
    ...rows.map(([code, direction, technology, cuts]) =>
      [code, direction, technology, "RSI", "", "0,000", ...numbers.map((n) => cuts[n] ?? "0,000"), ""].join(";")),
    "",
  ].join("\r\n");
}

const day = (dayAhead: Row[], realTime: Row[] = [], output: Output[] = []) =>
  parseSpanishDay(DAY, { "02": programme(output), "03": sheet(dayAhead), "08": sheet(realTime) });

describe("one day of REE's redispatch file", () => {
  it("reads the cuts made for the grid, after the day-ahead market and in real time, by technology", () => {
    const { dayAhead, realTime, balance } = day(
      [
        ["UPLPVPV", "Bajar", "Eólica", { 1: "-1.250,500" }],
        ["UPLPVPCBN", "Bajar", "Eólica", { 1: "-49,500", 96: "-10,000" }],
        ["UPLPVPV", "Bajar", "Solar fotovoltaica", { 50: "-30,000" }],
        ["UPLPVPV", "Bajar", "Solar térmica", { 50: "-5,000" }],
      ],
      [["UPLTROR", "Bajar", "Eólica", { 1: "-100,000" }]],
    );
    expect(dayAhead.wind[0]).toBeCloseTo(1_300, 9);
    expect(dayAhead.wind[95]).toBeCloseTo(10, 9);
    expect(sum(dayAhead.wind)).toBeCloseTo(1_310, 9);
    expect(dayAhead.solar[49]).toBeCloseTo(35, 9);
    expect([realTime.wind[0], sum(realTime.wind), sum(realTime.solar)]).toEqual([100, 100, 0]);
    expect(sum(balance.wind) + sum(balance.solar)).toBe(0);
  });

  it("keeps what plants gave back for balance apart from the cuts for the grid", () => {
    const { dayAhead, balance } = day([
      ["ECO", "Bajar", "Eólica", { 3: "-400,000" }],
      ["ECOCB", "Bajar", "Eólica", { 3: "-50,000" }],
      ["ECOBSO", "Bajar", "Solar fotovoltaica", { 50: "-7,000" }],
    ]);
    expect(balance.wind[2]).toBeCloseTo(450, 9);
    expect(balance.solar[49]).toBeCloseTo(7, 9);
    expect(sum(dayAhead.wind) + sum(dayAhead.solar)).toBe(0);
  });

  it("counts no increase, no other technology and no other code", () => {
    const { dayAhead, realTime, balance } = day(
      [
        ["UPLPVPV", "Subir", "Eólica", { 1: "40,000" }],
        ["UPLPVPV", "Bajar", "Hidráulica", { 1: "-40,000" }],
        ["UPLPVPV", "Bajar", "Híbrida renovable-térmica no renovable", { 1: "-40,000" }],
        ["ECO", "Bajar", "Ciclo Combinado", { 1: "-40,000" }],
      ],
      [
        ["INDIS", "Bajar", "Eólica", { 1: "-40,000" }],
        ["DESCOM2", "Bajar", "Solar fotovoltaica", { 50: "-40,000" }],
      ],
    );
    expect([dayAhead, realTime, balance].flatMap(({ wind, solar }) => [...wind, ...solar]).every((mwh) => mwh === 0)).toBe(true);
  });

  it("keeps a cut under a code it does not know apart, and says so", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { dayAhead, realTime, balance, unknown } = day(
      [["NUEVO", "Bajar", "Eólica", { 1: "-40,000" }]],
      [["OTRO", "Bajar", "Solar térmica", { 1: "-3,000" }]],
    );
    expect([sum(unknown.wind), sum(unknown.solar)]).toEqual([40, 3]);
    expect([dayAhead, realTime, balance].flatMap(({ wind, solar }) => [...wind, ...solar]).every((mwh) => mwh === 0)).toBe(true);
    expect(warn.mock.calls.flat().join(" ")).toMatch(/sheet 03 has a new code, NUEVO.*sheet 08 has a new code, OTRO/);
    warn.mockRestore();
  });

  it("still finds wind and solar when a name gets longer", () => {
    const { dayAhead } = day([
      ["UPLPVPV", "Bajar", "Eólica terrestre", { 1: "-6,000" }],
      ["UPLPVPV", "Bajar", "Fotovoltaica", { 50: "-7,000" }],
    ]);
    expect([dayAhead.wind[0], dayAhead.solar[49]]).toEqual([6, 7]);
  });

  it("puts a renewable hybrid with solar if it has a battery, and with wind if not, by day and by night", () => {
    const { dayAhead } = day([
      ["UPLPVPV", "Bajar", "Solar fotovoltaica", { 50: "-30,000" }],
      ["UPLPVPV", "Bajar", "Híbrida renovable", { 2: "-4,000", 50: "-6,000" }],
      ["UPLPVPV", "Bajar", "Híbrida renovable-almacenamiento", { 50: "-2,000", 77: "-1,000" }],
      ["UPLPVPV", "Bajar", "Híbrida Renovable - Almacenamiento", { 78: "-3,000" }], // the spelling of 2025
    ]);
    expect([dayAhead.wind[1], dayAhead.wind[49], sum(dayAhead.wind)]).toEqual([4, 6, 10]);
    expect([dayAhead.solar[49], dayAhead.solar[76], dayAhead.solar[77], sum(dayAhead.solar)]).toEqual([32, 1, 3, 36]);
  });

  it("leaves what solar panels sold for hours after dark out of the cuts and of the output", () => {
    const { dayAhead, realTime, balance, programme: output } = day(
      [
        // Quarter hour 74 starts at 18:15, when the sun has just set in Galicia, and 77 at 19:00.
        ["UPLPVPV", "Bajar", "Solar fotovoltaica", { 50: "-30,000", 74: "-9,000", 77: "-20,000" }],
        ["UPLPVPV", "Bajar", "Solar térmica", { 77: "-5,000" }],
        ["UPLPVPV", "Bajar", "Híbrida renovable", { 77: "-4,000" }],
        ["ECO", "Bajar", "Solar fotovoltaica", { 77: "-7,000" }],
      ],
      [["UPLTROR", "Bajar", "Solar fotovoltaica", { 1: "-2,000", 50: "-8,000" }]],
      [["Solar fotovoltaica", { 50: "900,000", 77: "3,000" }], ["Solar térmica", { 77: "60,000" }]],
    );
    expect([dayAhead.solar[49], dayAhead.solar[73], dayAhead.solar[76], dayAhead.wind[76]]).toEqual([30, 9, 5, 4]);
    expect([realTime.solar[0], realTime.solar[49]]).toEqual([0, 8]);
    expect([output.solar[49], output.solar[76]]).toEqual([900, 60]);
    expect(balance.solar[76]).toBe(7); // not a loss, so all of it can be reported
  });

  it("reads the output of wind and solar from the final programme, not from the cuts", () => {
    const { programme: output, dayAhead } = day([["UPLPVPV", "Bajar", "Eólica", { 1: "-100,000" }]], [], [
      ["Hidráulica", { 1: "293,850" }],
      ["Eólica", { 1: "5.163,767" }],
      ["Solar fotovoltaica", { 50: "2.000,000" }],
      ["Solar térmica", { 50: "30,000" }],
      ["Híbrida renovable", { 1: "4,000", 50: "6,000" }],
      ["Híbrida renovable-térmica no renovable", { 1: "900,000" }],
      ["Total Generación", { 1: "9.000,000" }],
    ]);
    // A hybrid without a battery goes with wind, as it does for the cuts.
    expect(output.wind[0]).toBeCloseTo(5_167.767, 9);
    expect([output.wind[49], output.solar[49]]).toEqual([6, 2_030]);
    expect(sum(output.wind) + sum(output.solar)).toBeCloseTo(5_167.767 + 2_036, 9);
    expect(sum(dayAhead.wind)).toBeCloseTo(100, 9);
  });

  it("reads a sheet of cuts that says there is nothing in it as a day without cuts", () => {
    const { dayAhead, realTime } = parseSpanishDay(DAY, {
      "02": programme([]),
      "03": sheet([["UPLPVPV", "Bajar", "Eólica", { 1: "-8,000" }]]),
      "08": `${EMPTY}\r\n`,
    });
    expect([sum(dayAhead.wind), sum(realTime.wind)]).toEqual([8, 0]);
  });

  it("expects 100 quarter hours on the day the clocks go back, and 92 in spring", () => {
    for (const [date, quarters] of [["2026-10-25", 100], ["2026-03-29", 92]] as const) {
      const parsed = parseSpanishDay(date, { "02": programme([], quarters), "03": sheet([], quarters), "08": EMPTY });
      expect(parsed.realTime.wind).toHaveLength(quarters);
      expect(parsed.programme.solar).toHaveLength(quarters);
    }
  });

  it("throws when a sheet is laid out in another way, so that a change is not read as zero", () => {
    const good = { "02": programme([]), "03": sheet([]), "08": sheet([]) };
    const rejected = "<html>Request Rejected</html>";
    expect(() => parseSpanishDay(DAY, { ...good, "03": sheet([], 24) })).toThrow(/sheet 03: unexpected layout/);
    expect(() => parseSpanishDay(DAY, { ...good, "03": rejected })).toThrow(/sheet 03: unexpected layout/);
    expect(() => parseSpanishDay(DAY, { ...good, "02": programme([], 24) })).toThrow(/sheet 02: unexpected layout/);
    expect(() => parseSpanishDay(DAY, { ...good, "02": EMPTY })).toThrow(/sheet 02: unexpected layout/); // plants always run
  });
});

describe("the archive's zip of daily zips", () => {
  const contents: Record<string, string> = {
    "02": programme([["Eólica", { 1: "90,000" }]]),
    "03": sheet([["UPLPVPV", "Bajar", "Eólica", { 1: "-8,000" }]]),
    "08": EMPTY,
  };
  const daily = (compact: string, files = ["02", "03", "08"], encoding: BufferEncoding = "latin1") => ({
    name: `I3DIA_${compact}.zip`,
    streamed: true,
    data: makeZip([
      { name: `I3DIA01_${compact}.csv`, data: "not read" },
      ...files.map((number) => ({ name: `I3DIA${number}_${compact}.csv`, data: Buffer.from(contents[number], encoding) })),
    ]),
  });

  it("reads sheets 02, 03 and 08 of every day", () => {
    const days = readArchive(makeZip([daily("20261220"), daily("20261219")]));
    expect([...days.keys()].sort()).toEqual(["2026-12-19", "2026-12-20"]);
    expect(sum(days.get("2026-12-20")!.dayAhead.wind)).toBeCloseTo(8, 9);
    expect(sum(days.get("2026-12-20")!.programme.wind)).toBeCloseTo(90, 9);
  });

  it("finds the wind rows in Latin-1, which REE writes, and in UTF-8", () => {
    for (const encoding of ["latin1", "utf8"] as const) {
      const days = readArchive(makeZip([daily("20261220", ["02", "03", "08"], encoding)]));
      expect(sum(days.get("2026-12-20")!.dayAhead.wind)).toBeCloseTo(8, 9);
    }
  });

  it("reads the newest 30 days, not the older ones it asked for", () => {
    const days = readArchive(makeZip(Array.from({ length: 31 }, (_, i) => daily(addDays("2026-12-20", -i).replaceAll("-", "")))));
    expect(days.size).toBe(30);
    expect(days.has("2026-11-20")).toBe(false);
  });

  it("throws when a day lacks one of the sheets", () => {
    for (const files of [["02", "03"], ["02", "08"], ["03", "08"]]) {
      expect(() => readArchive(makeZip([daily("20261220", files)]))).toThrow(/I3DIA_20261220\.zip: sheet 02, 03 or 08 is missing/);
    }
  });
});

describe("30 days of Spanish cuts", () => {
  const first = (mwh: number) => [mwh, ...Array<number>(95).fill(0)];
  const nothing = first(0);
  /**
   * `count` days up to 20 December, with everything in the first quarter hour. Cut for the grid: wind 10 GWh, one of
   * them in real time, and solar 2. Given back for balance: wind 30 GWh. Output: wind 100 GWh, solar 50.
   */
  const days = (count: number, change: (date: string) => Partial<SpanishDay> = () => ({})): Map<string, SpanishDay> =>
    new Map(Array.from({ length: count }, (_, i) => {
      const date = addDays(DAY, -i);
      const day: SpanishDay = {
        dayAhead: { wind: first(9_000), solar: first(2_000) },
        realTime: { wind: first(1_000), solar: nothing },
        balance: { wind: first(30_000), solar: nothing },
        unknown: { wind: nothing, solar: nothing },
        programme: { wind: first(100_000), solar: first(50_000) },
        ...change(date),
      };
      return [date, day];
    }));

  it("counts the cuts for the grid, and says how much plants gave back for balance", () => {
    const { "spain-wind": wind, "spain-solar": solar } = buildSpain(days(30), NOW);
    expect(wind.totalTWh).toBeCloseTo((30 * 10) / 1e3, 12);
    // 10 GWh in a quarter hour is 40 GW, for one quarter hour in four at 23:00 UTC.
    expect(wind.profile[23]).toBeCloseTo(10, 9);
    expect(wind.sourceNote).toContain("2026-11-21 to 2026-12-20. Not counted: 900 GWh that plants gave back for balance");
    expect(wind).toMatchObject({ sourceStatus: "live", wasteStatus: "measured", lastUpdated: "2026-12-20T22:45:00.000Z" });
    expect(solar.totalTWh).toBeCloseTo((30 * 2) / 1e3, 12);
    expect(solar.sourceNote).toContain("Not counted: 0 GWh that plants gave back for balance");
  });

  it("gives the output of the same days, so that the share lost can be shown", () => {
    const { "spain-wind": wind, "spain-solar": solar } = buildSpain(days(30), NOW);
    expect(wind.generationTotalTWh).toBeCloseTo((30 * 100) / 1e3, 12);
    expect(wind.generationProfile![23]).toBeCloseTo(100, 9);
    expect(solar.generationTotalTWh).toBeCloseTo((30 * 50) / 1e3, 12);
    expect(curtailmentShare(wind)).toBeCloseTo(10 / 110, 9);
    expect(curtailmentShare(solar)).toBeCloseTo(2 / 52, 9);
  });

  it("throws when a day has hardly any output of one of the two", () => {
    const thin = (mwh: number) => (date: string): Partial<SpanishDay> =>
      date === DAY ? { programme: { wind: first(mwh), solar: first(50_000) } } : {};
    expect(() => buildSpain(days(30, thin(30_000)), NOW)).not.toThrow(); // the least on any day of 2025 and 2026
    expect(() => buildSpain(days(30, thin(11_400)), NOW)).toThrow(/hardly any wind in the final programme of 2026-12-20/); // the most that hybrid plants make in a day
  });

  it("allows two missing days, not three", () => {
    expect(buildSpain(days(28), NOW)["spain-wind"].totalTWh).toBeCloseTo((28 * 10) / 1e3, 12);
    expect(() => buildSpain(days(27), NOW)).toThrow(/27 daily files, need 28/);
  });

  it("throws on the second day with hardly anything turned down of one of the two, for the grid or for balance", () => {
    const quiet = (count: number) => (date: string): Partial<SpanishDay> =>
      date > addDays(DAY, -count) ? { dayAhead: { wind: nothing, solar: nothing } } : {};
    expect(() => buildSpain(days(30, quiet(1)), NOW)).not.toThrow(); // as on the day after the blackout
    expect(() => buildSpain(days(30, quiet(2)), NOW)).toThrow(/hardly any solar was turned down on 2026-12-19, 2026-12-20/);
  });

  it("leaves out a small volume under new codes, and throws on a large one", () => {
    const unknown = (mwh: number, cut: Partial<SpanishDay> = {}) => (date: string): Partial<SpanishDay> =>
      ({ ...cut, ...(date === DAY && { unknown: { wind: first(mwh), solar: nothing } }) });
    expect(buildSpain(days(30, unknown(2_900)), NOW)["spain-wind"].totalTWh).toBeCloseTo((30 * 10) / 1e3, 12);
    // Against the wind that is counted, not against what was given back for balance or against the solar.
    expect(() => buildSpain(days(30, unknown(3_100)), NOW)).toThrow(/3100 MWh of wind turned down under codes that are not known, against 300000 cut for the grid/);
    // After a month with few cuts, 500 MWh can still be left out.
    const few = { dayAhead: { wind: first(300), solar: first(2_000) }, realTime: { wind: first(100), solar: nothing } };
    expect(() => buildSpain(days(30, unknown(490, few)), NOW)).not.toThrow();
    expect(() => buildSpain(days(30, unknown(510, few)), NOW)).toThrow(/510 MWh of wind turned down under codes that are not known, against 12000/);
  });

  it("throws when one part of the cuts for the grid has been gone for 14 days, though all others go on", () => {
    const none = { wind: nothing, solar: nothing };
    const parts: Record<string, Partial<SpanishDay>> = {
      wind: { dayAhead: { wind: nothing, solar: first(2_000) }, realTime: { wind: nothing, solar: first(1_000) } },
      solar: { dayAhead: { wind: first(9_000), solar: nothing } },
      "day-ahead": { dayAhead: none, realTime: { wind: first(1_000), solar: first(1_000) } },
      "real time": { realTime: none },
    };
    for (const [part, change] of Object.entries(parts)) {
      const gone = (count: number) => (date: string): Partial<SpanishDay> =>
        date > addDays(DAY, -count) ? { balance: { wind: first(30_000), solar: first(5_000) }, ...change } : {};
      expect(() => buildSpain(days(30, gone(13)), NOW)).not.toThrow();
      expect(() => buildSpain(days(30, gone(14)), NOW)).toThrow(`only 0 MWh cut for the grid (${part}) in the 14 days from 2026-12-07`);
    }
  });

  it("is not live once the newest file is more than ten days old", () => {
    expect(buildSpain(days(30), new Date("2027-01-02T12:00:00Z"))["spain-wind"].sourceStatus).toBe("degraded");
  });
});

describe("the download", () => {
  it("asks for 40 days in Spanish time", () => {
    const url = new URL(archiveUrl(new Date("2026-12-23T23:30:00Z"))); // already the 24th in Madrid
    expect(url.pathname).toBe("/archives/32/download");
    expect(url.searchParams.get("start_date")).toBe("2026-11-14T00:00:00+00:00");
    expect(url.searchParams.get("end_date")).toBe("2026-12-24T23:59:59+00:00");
  });

  it("asks again when the firewall refuses, which it does at random", async () => {
    const body = new Uint8Array([1]);
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error("HTTP 403 for https://api.esios.ree.es/"))
      .mockRejectedValueOnce(new Error("HTTP 403 for https://api.esios.ree.es/"))
      .mockResolvedValue(body);
    expect(await fetchArchive("u", fetcher, 0)).toBe(body);
    expect(fetcher).toHaveBeenCalledTimes(3);
    // The build's limit of 15 seconds is short for 2 MB from a slow server.
    expect(fetcher).toHaveBeenLastCalledWith("u", { retries: 0, timeoutMs: 60_000 });
  });

  it("gives up after seven refusals, or two of any other failure", async () => {
    const refused = vi.fn().mockRejectedValue(new Error("HTTP 403 for https://api.esios.ree.es/"));
    await expect(fetchArchive("u", refused, 0)).rejects.toThrow("HTTP 403");
    expect(refused).toHaveBeenCalledTimes(7);
    const down = vi.fn().mockRejectedValue(new Error("HTTP 503 for https://api.esios.ree.es/"));
    await expect(fetchArchive("u", down, 0)).rejects.toThrow("HTTP 503");
    expect(down).toHaveBeenCalledTimes(2);
  });
});
