import { describe, expect, it, vi } from "vitest";
import {
  inQuarters,
  monthlyCuts,
  parseStateCuts,
  spanishSheets,
  sumSpanishDays,
  sumStates,
} from "../../scripts/research/operator-calendar-year";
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

  it("spreads the hours of the years before May 2022 over their quarters", () => {
    const hours = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`);
    const sheet = [`Redespacho;Sentido;Concepto;Tipo;Hora;Total;${hours.join(";")}`, `UPLPVPV;Bajar;Eólica;SOT;;-1.250,5;-1.250,5;${"0;".repeat(23)}`].join("\r\n");
    const { csv, whole } = inQuarters("2021-06-01", sheet);
    expect(whole).toBe(true);
    const sheets = { "02": inQuarters("2021-06-01", `Concepto;Hora;Total;${hours.join(";")}`).csv, "03": csv, "08": "Sin contenido" };
    const { wind } = parseSpanishDay("2021-06-01", sheets).dayAhead;
    expect(wind.slice(0, 5)).toEqual([312.625, 312.625, 312.625, 312.625, 0]);
    expect(wind).toHaveLength(96);
  });

  it("says when REE left out a part of the day", () => {
    const short = `Redespacho;Sentido;Concepto;Tipo;Hora;Total;${QUARTERS.slice(0, 88).join(";")}`;
    expect(inQuarters("2024-03-31", short)).toMatchObject({ whole: false });
    expect(inQuarters("2024-01-05", "El objeto ha devuelto un error")).toEqual({ csv: "Sin contenido", whole: false });
    expect(inQuarters("2024-01-05", "Sin contenido")).toEqual({ csv: "Sin contenido", whole: true });
    expect(() => inQuarters("2024-03-31", `Concepto;Total;${QUARTERS.join(";")}`)).toThrow("96 columns for 92 quarter hours");
  });

  it("names the sheets that a file lacks", () => {
    expect(() => spanishSheets(makeZip([{ name: "I3DIA02_20250502.csv", data: "Concepto;Total" }]))).toThrow("no sheet 03, 08");
  });
});

describe("REE's archives of a month", () => {
  const latin1 = (text: string) => Buffer.from(text, "latin1");
  const header = `Redespacho;Sentido;Concepto;Tipo Restricción;Cuarto de Hora del dia;Total;${QUARTERS.join(";")}`;
  const cut = (code: string, fuel: string, mwh: number) => `${header}\r\n${code};Bajar;${fuel};SOT;;${-mwh};${quarters({ 48: -mwh }).join(";")}`;
  const file = (day: string, sheets: { output?: string; dayAhead?: string; realTime?: string }) => {
    const {
      output = `Concepto;Cuarto de Hora del dia;Total;${QUARTERS.join(";")}`,
      dayAhead = "Sin contenido",
      realTime = "Sin contenido",
    } = sheets;
    const compact = day.replaceAll("-", "");
    const data = makeZip([
      { name: `I3DIA02_${compact}.csv`, data: latin1(output) },
      { name: `I3DIA03_${compact}.csv`, data: latin1(dayAhead) },
      { name: `I3DIA08_${compact}.csv`, data: latin1(realTime) },
    ]);
    return { name: `I3DIA_${compact}.zip`, data };
  };
  const archive = (...days: ReturnType<typeof file>[]) => makeZip(days);

  it("adds up the cuts of a day, the day before and in real time", () => {
    const { mwh, days } = sumSpanishDays([
      archive(file("2025-05-02", { dayAhead: cut("UPLPVPV", "Eólica", 100), realTime: cut("UPLTROR", "Eólica", 20) })),
      archive(file("2025-06-01", { dayAhead: cut("UPLPVPV", "Solar fotovoltaica", 7) })),
    ]);
    expect(mwh.get("spain-wind")).toEqual(new Map([["2025-05-02", 120], ["2025-06-01", 0]]));
    expect(mwh.get("spain-solar")).toEqual(new Map([["2025-05-02", 0], ["2025-06-01", 7]]));
    expect([...days]).toEqual(["2025-05-02", "2025-06-01"]);
  });

  it("counts what there is of a day that lacks a part, and leaves out a day without output", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { mwh, days } = sumSpanishDays([
      archive(
        file("2024-01-04", { dayAhead: cut("UPLPVPV", "Eólica", 50), realTime: "El objeto ha devuelto un error" }),
        file("2024-01-08", { output: "Sin contenido", realTime: cut("UPLTROR", "Eólica", 30) }),
      ),
    ]);
    expect(mwh.get("spain-wind")).toEqual(new Map([["2024-01-04", 50]]));
    expect(days.size).toBe(0);
    expect(warn.mock.calls.flat()).toEqual([
      "Spain, 2024-01-04: a part of the day is missing in sheet 08",
      "Spain, 2024-01-08: the file has no output, so the day is left out",
    ]);
    warn.mockRestore();
  });

  it("stops at a day that comes twice, and at a code that it does not know", () => {
    const day = file("2025-10-02", { dayAhead: cut("UPLPVPV", "Eólica", 100) });
    expect(() => sumSpanishDays([archive(day), archive(day)])).toThrow("Spain, 2025-10-02: the archive has two files");
    const unknown = file("2019-01-31", { realTime: cut("UPLTRT", "Eólica", 12) });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(() => sumSpanishDays([archive(unknown)])).toThrow("Spain, 2019-01-31: 12 MWh of wind under a code that the loader does not know");
    warn.mockRestore();
  });
});

describe("AEMO's dispatch by state", () => {
  const HEADER = "I,DISPATCH,REGIONSUM,9,SETTLEMENTDATE,RUNNO,REGIONID,INTERVENTION,SS_SOLAR_UIGF,SS_WIND_UIGF,SS_SOLAR_CLEAREDMW,SS_WIND_CLEAREDMW";
  const row = (ended: string, region: string, intervention: number, values: number[]) =>
    `D,DISPATCH,REGIONSUM,9,"${ended}",1,${region},${intervention},${values.join(",")}`;
  const csv = (...rows: string[]) => ["C,SETP.WORLD,DVD_DISPATCHREGIONSUM", HEADER, ...rows, `C,"END OF REPORT",${rows.length + 3}`].join("\r\n");

  it("takes what the weather allowed less what the plants were told to make", () => {
    expect(parseStateCuts(csv(row("2025/06/01 00:05:00", "SA1", 0, [100, 250.5, 60, 200])))).toEqual([
      { start: "2025-06-01T00:00:00", region: "SA1", cut: { wind: 50.5, solar: 40 } },
    ]);
  });

  it("puts the interval that ends at midnight on the day before", () => {
    const [interval] = parseStateCuts(csv(row("2026/01/01 00:00:00", "SA1", 0, [0, 0, 0, 0])));
    expect(interval.start).toBe("2025-12-31T23:55:00");
  });

  it("counts no cut where plants were told to make as much as they could, or more", () => {
    const [interval] = parseStateCuts(csv(row("2025/06/01 00:05:00", "SA1", 0, [10, 20, 10.001, 21])));
    expect(interval.cut).toEqual({ wind: 0, solar: 0 });
  });

  it("follows the run with the intervention, whichever comes first", () => {
    const market = row("2025/06/01 12:00:00", "SA1", 0, [100, 100, 100, 100]);
    const intervened = row("2025/06/01 12:00:00", "SA1", 1, [100, 100, 80, 70]);
    for (const rows of [[market, intervened], [intervened, market]]) {
      expect(parseStateCuts(csv(...rows))).toEqual([{ start: "2025-06-01T11:55:00", region: "SA1", cut: { wind: 30, solar: 20 } }]);
    }
  });

  it("reads wind and solar together where the table has one column for both", () => {
    const old = "I,DISPATCH,REGIONSUM,4,SETTLEMENTDATE,RUNNO,REGIONID,INTERVENTION,UIGF,SEMISCHEDULE_CLEAREDMW";
    const rows = [old, 'D,DISPATCH,REGIONSUM,4,"2020/06/01 00:05:00",1,SA1,0,900,870.5'].join("\r\n");
    expect(parseStateCuts(rows, { split: false })).toEqual([{ start: "2020-06-01T00:00:00", region: "SA1", cut: { mixed: 29.5 } }]);
    expect(() => parseStateCuts(rows)).toThrow("no column SS_WIND_UIGF");
  });

  it("stops when a column has gone", () => {
    expect(() => parseStateCuts(HEADER.replace("SS_WIND_UIGF", "WIND"))).toThrow("no column SS_WIND_UIGF");
  });

  it("takes a day as read only if no state lacks an interval", () => {
    const states = ["NSW1", "VIC1", "QLD1", "SA1", "TAS1"];
    const day = (date: string) =>
      states.flatMap((region) =>
        Array.from({ length: 288 }, (_, i) => ({ start: new Date(Date.parse(`${date}T00:00Z`) + i * 300_000).toISOString().slice(0, 19), region, cut: { wind: 12, solar: 0 } })),
      );
    const { mwh, days } = sumStates([...day("2025-06-01"), ...day("2025-06-02").slice(0, -1)]);
    expect([...days]).toEqual(["2025-06-01"]);
    expect(mwh.get("nem-sa-wind")!.get("2025-06-01")).toBeCloseTo(288, 9);
    expect(() => sumStates([{ start: "2025-06-01T00:00:00", region: "WA1", cut: { wind: 1 } }])).toThrow("unknown region WA1");
  });
});

describe("the table of a year by region and month", () => {
  type DailyCuts = Parameters<typeof monthlyCuts>[1];
  const year = (mwh: Record<string, Record<string, number>>): DailyCuts => ({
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

  it("has only the months in which the operator's file knows the region", () => {
    const together: DailyCuts = {
      regions: [
        { id: "nem-sa-wind", country: "AUS", kind: "wind", from: "2020-09" },
        { id: "nem-sa-mixed", country: "AUS", kind: "mixed", to: "2020-08" },
      ],
      mwh: new Map([
        ["nem-sa-wind", new Map(["09", "10", "11", "12"].map((month) => [`2020-${month}-01`, 1]))],
        ["nem-sa-mixed", new Map(["01", "02", "03", "04", "05", "06", "07", "08"].map((month) => [`2020-${month}-01`, 2]))],
      ]),
      days: new Set(),
    };
    expect(monthlyCuts(2020, together).map(({ kind, month, mwh }) => `${kind} ${month} ${mwh}`)).toEqual([
      ...["09", "10", "11", "12"].map((month) => `wind 2020-${month} 1`),
      ...["01", "02", "03", "04", "05", "06", "07", "08"].map((month) => `mixed 2020-${month} 2`),
    ]);
    expect(monthlyCuts(2021, { ...together, mwh: new Map([["nem-sa-wind", new Map([["2021-01-01", 3]])]]) }).every(({ kind }) => kind === "wind")).toBe(true);
  });

  it("throws when a region has no cut all year, but for Tasmania, which has no large solar plant", () => {
    expect(() => monthlyCuts(2025, year({ "poland-solar": { "2024-12-31": 7 } }))).toThrow("poland-solar: no cut in all of 2025");
    expect(monthlyCuts(2025, year({ "nem-tas-solar": { "2025-01-01": 0 } }))).toEqual([]);
  });
});
