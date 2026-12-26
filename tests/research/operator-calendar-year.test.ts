import { describe, expect, it, vi } from "vitest";
import { monthlyCuts, parseStateCuts, spanishSheets, sumStates, type OperatorYear } from "../../scripts/research/operator-calendar-year";
import { parseSpanishDay } from "../../src/data/spain-grid-cuts.json";
import { makeXls, type TestCell } from "../lib/make-xls";
import { makeZip } from "../lib/make-zip";

const DAY = "2025-05-02";
const QUARTERS = Array.from({ length: 96 }, (_, i) => i + 1);
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
/** 96 quarter hours that are all zero but the ones given, numbered from 1. */
const quarters = (values: Record<number, number>) => QUARTERS.map((n) => values[n] ?? 0);

/** One day as REE wrote it into a workbook. Until October 2025 sheet 08 had a name before the code. */
function workbook({ namedCodes = true, dayAhead = true }): Buffer {
  const name = (text: string) => (namedCodes ? [text] : []);
  return makeXls({
    I3DIA02: [
      [null, "Indicadores", "Programa (MWh)"],
      ["Concepto", "Cuarto de Hora del dia", "Total", ...QUARTERS],
      ["Eólica", null, 300.25, ...quarters({ 1: 300.25 })],
    ],
    I3DIA03: dayAhead
      ? [
          ["Redespacho", "Sentido", "Concepto", "Tipo Restricción", "Cuarto de Hora del dia", "Total", ...QUARTERS],
          ["UPLPVPV", "Bajar", "Eólica", "SOT", null, -1250.5, ...quarters({ 1: -1250.5 })],
          ["ECO", "Bajar", "Solar fotovoltaica", "N/A", null, -30, ...quarters({ 50: -30 })],
        ]
      : [["El informe no ha devuelto datos"]],
    I3DIA05: [[{ record: 0x06 }]],
    I3DIA08: [
      ["Redespacho", ...name("Tipo"), "Sentido", "Concepto", "Tipo Restricción", "Cuarto de Hora del dia", "Total", ...QUARTERS],
      [...name("Restricciones Técnicas"), "UPLTROR", "Bajar", "Eólica", "RSI", null, -7.125, ...quarters({ 96: -7.125 })],
    ],
  });
}

const read = (file: Uint8Array) => {
  const { dayAhead, realTime, balance, programme, unknown } = parseSpanishDay(DAY, spanishSheets(file));
  return { wind: sum(dayAhead.wind) + sum(realTime.wind), solar: sum(balance.solar), output: sum(programme.wind), unknown: sum(unknown.wind) + sum(unknown.solar) };
};

describe("one day of REE's file, in the forms it has had", () => {
  const whole = { wind: 1257.625, solar: 30, output: 300.25, unknown: 0 };

  it("reads the workbook, bare or in a zip", () => {
    expect(read(workbook({}))).toEqual(whole);
    expect(read(makeZip([{ name: "I3DIA_20250502.xls", data: workbook({}) }]))).toEqual(whole);
  });

  it("reads sheet 08 without the name before the code, as it is since October 2025", () => {
    expect(read(workbook({ namedCodes: false }))).toEqual(whole);
  });

  it("takes a sheet without data as a day without cuts", () => {
    expect(read(workbook({ dayAhead: false }))).toEqual({ ...whole, wind: 7.125, solar: 0 });
  });

  it("reads the CSV files that came after the workbooks", () => {
    const latin1 = (text: string) => Buffer.from(text, "latin1");
    const header = `Redespacho;Sentido;Concepto;Tipo Restricción;Cuarto de Hora del dia;Total;${QUARTERS.join(";")}`;
    const cut = `UPLPVPV;Bajar;Eólica;SOT;;-1.250,500;${quarters({ 1: -1 }).join(";").replace("-1", "-1.250,500")}`;
    const day = makeZip([
      { name: "I3DIA02_20250502.csv", data: latin1(`Concepto;Cuarto de Hora del dia;Total;${QUARTERS.join(";")}`) },
      { name: "I3DIA03_20250502.csv", data: latin1(`${header}\r\n${cut}`) },
      { name: "I3DIA08_20250502.csv", data: "Sin contenido" },
    ]);
    expect(read(day)).toEqual({ wind: 1250.5, solar: 0, output: 0, unknown: 0 });
  });

  it("names the sheets that a file lacks", () => {
    expect(() => spanishSheets(makeZip([{ name: "I3DIA02_20250502.csv", data: "Concepto;Total" }]))).toThrow("no sheet 03, 08");
  });
});

describe("AEMO's dispatch by state", () => {
  const HEADER = "I,DISPATCH,REGIONSUM,9,SETTLEMENTDATE,RUNNO,REGIONID,INTERVENTION,SS_SOLAR_UIGF,SS_WIND_UIGF,SS_SOLAR_CLEAREDMW,SS_WIND_CLEAREDMW";
  const row = (ended: string, region: string, intervention: number, values: number[]) =>
    `D,DISPATCH,REGIONSUM,9,"${ended}",1,${region},${intervention},${values.join(",")}`;
  const csv = (...rows: string[]) => ["C,SETP.WORLD,DVD_DISPATCHREGIONSUM", HEADER, ...rows, `C,"END OF REPORT",${rows.length + 3}`].join("\r\n");

  it("takes what the weather allowed less what the plants were told to make", () => {
    expect(parseStateCuts(csv(row("2025/06/01 00:05:00", "SA1", 0, [100, 250.5, 60, 200])))).toEqual([
      { start: "2025-06-01T00:00:00", region: "SA1", wind: 50.5, solar: 40 },
    ]);
  });

  it("puts the interval that ends at midnight on the day before", () => {
    const [interval] = parseStateCuts(csv(row("2026/01/01 00:00:00", "SA1", 0, [0, 0, 0, 0])));
    expect(interval.start).toBe("2025-12-31T23:55:00");
  });

  it("counts no cut where plants were told to make as much as they could, or more", () => {
    const [interval] = parseStateCuts(csv(row("2025/06/01 00:05:00", "SA1", 0, [10, 20, 10.001, 21])));
    expect([interval.wind, interval.solar]).toEqual([0, 0]);
  });

  it("follows the run with the intervention, whichever comes first", () => {
    const market = row("2025/06/01 12:00:00", "SA1", 0, [100, 100, 100, 100]);
    const intervened = row("2025/06/01 12:00:00", "SA1", 1, [100, 100, 80, 70]);
    for (const rows of [[market, intervened], [intervened, market]]) {
      expect(parseStateCuts(csv(...rows))).toEqual([{ start: "2025-06-01T11:55:00", region: "SA1", wind: 30, solar: 20 }]);
    }
  });

  it("stops when a column has gone", () => {
    expect(() => parseStateCuts(HEADER.replace("SS_WIND_UIGF", "WIND"))).toThrow("no column SS_WIND_UIGF");
  });

  it("takes a day as read only if no state lacks an interval", () => {
    const states = ["NSW1", "VIC1", "QLD1", "SA1", "TAS1"];
    const day = (date: string) =>
      states.flatMap((region) =>
        Array.from({ length: 288 }, (_, i) => ({ start: new Date(Date.parse(`${date}T00:00Z`) + i * 300_000).toISOString().slice(0, 19), region, wind: 12, solar: 0 })),
      );
    const { mwh, days } = sumStates([...day("2025-06-01"), ...day("2025-06-02").slice(0, -1)]);
    expect([...days]).toEqual(["2025-06-01"]);
    expect(mwh.get("nem-sa-wind")!.get("2025-06-01")).toBeCloseTo(288, 9);
    expect(() => sumStates([{ start: "2025-06-01T00:00:00", region: "WA1", wind: 1, solar: 0 }])).toThrow("unknown region WA1");
  });
});

describe("the table of a year by region and month", () => {
  const year = (mwh: Record<string, Record<string, number>>): OperatorYear => ({
    regions: Object.keys(mwh).map((id) => ({ id, country: "AUS", kind: "solar" })),
    mwh: new Map(Object.entries(mwh).map(([id, days]) => [id, new Map(Object.entries(days))])),
    days: new Set(["2024-12-31", "2025-01-01", "2025-01-02"]),
  });

  it("adds up the days of each month, and none of another year", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const months = monthlyCuts(2025, year({ "nem-sa-solar": { "2024-12-31": 7, "2025-01-01": 10, "2025-01-02": 5, "2025-12-31": 1 } }));
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ id: "nem-sa-solar", country: "AUS", kind: "solar", month: "2025-01", mwh: 15, daysRead: 2 });
    expect(months[11]).toMatchObject({ month: "2025-12", mwh: 1, daysRead: 0 });
    expect(warn.mock.calls.flat().join()).toMatch(/nem-sa-solar: no cut in 2025-02, 2025-03/);
    warn.mockRestore();
  });

  it("throws when a region has no cut all year, but for Tasmania, which has no large solar plant", () => {
    expect(() => monthlyCuts(2025, year({ "poland-solar": { "2024-12-31": 7 } }))).toThrow("poland-solar: no cut in all of 2025");
    expect(monthlyCuts(2025, year({ "nem-tas-solar": { "2025-01-01": 0 } }))).toEqual([]);
  });
});
