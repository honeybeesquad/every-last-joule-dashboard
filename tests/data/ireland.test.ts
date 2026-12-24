import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import {
  buildIrelandRegions,
  parseEirgridDispatchDownSheet,
  parseEirgridRenewablesPage,
} from "../../src/data/ireland.json";
import { checkWindow } from "../../scripts/lib/window-ratio";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = readFileSync(join(__dirname, "../fixtures/ireland-sample.html"), "utf8");

describe("ireland parser (EirGrid page)", () => {
  it("extracts the page title", () => {
    const result = parseEirgridRenewablesPage(fixture);
    expect(result.title).toContain("Renewable");
    expect(result.dispatchDownWorkbookUrl).toContain("DD-HH-");
  });
});

const HEADERS = ["UT_TYPE", "JURISDICTION", "HH_TIMESTAMP", "GMT_OFFSET", "Sum of DD_MWH"];
type Row = [type: string, jurisdiction: string, serial: number, offset: number, mwh: number];

/** The sheet's XML, with text as shared strings the way Excel writes it. */
function parseSheet(rows: Row[], headers = HEADERS) {
  const strings: string[] = [];
  const cell = (value: string | number, column: number, row: number) => {
    const ref = `${"ABCDE"[column]}${row}`;
    if (typeof value === "number") return `<c r="${ref}"><v>${value}</v></c>`;
    if (!strings.includes(value)) strings.push(value);
    return `<c r="${ref}" t="s"><v>${strings.indexOf(value)}</v></c>`;
  };
  const sheet = [headers, ...rows]
    .map((values, i) => `<row r="${i + 1}">${values.map((value, column) => cell(value, column, i + 1)).join("")}</row>`)
    .join("");
  return parseEirgridDispatchDownSheet(`<worksheet><sheetData>${sheet}</sheetData></worksheet>`, strings);
}

describe("EirGrid dispatch-down sheet", () => {
  // 1 January 2026, 00:00.
  const serial = 46023;

  it("keeps wind and solar, and Ireland and Northern Ireland, apart", () => {
    const series = parseSheet([
      ["WIND", "ROI", serial, 0, 12.5],
      ["SOLAR", "ROI", serial, 0, 2],
      ["WIND", "NI", serial, 0, 5],
      ["SOLAR", "NI", serial, 0, 0],
      ["WIND", "ROI", serial + 0.5, 1, 1],
    ]);
    const at = (utcTimestamp: string, mw: number) => ({ utcTimestamp, mw, intervalHours: 0.5 });
    expect(series).toEqual({
      // The half hour from 12:00 on summer time (GMT_OFFSET 1) starts at 11:00 UTC.
      "ireland-republic-wind": [at("2026-01-01T00:00:00.000Z", 25), at("2026-01-01T11:00:00.000Z", 2)],
      "ireland-republic-solar": [at("2026-01-01T00:00:00.000Z", 4)],
      "northern-ireland-wind": [at("2026-01-01T00:00:00.000Z", 10)],
      "northern-ireland-solar": [at("2026-01-01T00:00:00.000Z", 0)],
    });
  });

  it("names a type, a jurisdiction or a column it does not know", () => {
    expect(() => parseSheet([["BATTERY", "NI", serial, 0, 1]])).toThrow(/unknown UT_TYPE "BATTERY"/);
    expect(() => parseSheet([["WIND", "GB", serial, 0, 1]])).toThrow(/unknown JURISDICTION "GB"/);
    expect(() => parseSheet([], ["UT_TYPE", "JURISDICTION", "HH_TIMESTAMP", "GMT_OFFSET", "DD_MWH"]))
      .toThrow(/no Sum of DD_MWH column in UT_TYPE, JURISDICTION, HH_TIMESTAMP, GMT_OFFSET, DD_MWH/);
  });

  it("totals and averages 30 days of each region's own half hours", () => {
    // Until December 2026 the four rows of a half hour were averaged together,
    // which made the hourly profile four times too low for the total.
    const halfHours = Array.from({ length: 40 * 48 }, (_, i) => serial + i / 48);
    const series = parseSheet(halfHours.flatMap((time): Row[] => [
      ["WIND", "ROI", time, 0, 40], ["SOLAR", "ROI", time, 0, 4], ["WIND", "NI", time, 0, 20], ["SOLAR", "NI", time, 0, 0],
    ]));
    const url = "https://cms.eirgrid.ie/sites/default/files/publications/DD-HH-2026-V4.xlsx";
    const regions = buildIrelandRegions(series, url, new Date("2026-02-20T00:00:00Z"));
    expect(regions["ireland-republic-wind"]).toMatchObject({
      totalTWh: expect.closeTo(0.0576, 9),
      peakGW: expect.closeTo(0.08, 9),
      wasteStatus: "measured",
      sourceStatus: "live",
      sourceNote: expect.stringContaining("DD-HH-2026-V4.xlsx"),
    });
    expect(regions["ireland-republic-solar"].totalTWh).toBeCloseTo(0.00576, 9);
    expect(regions["northern-ireland-wind"].totalTWh).toBeCloseTo(0.0288, 9);
    expect(regions["northern-ireland-solar"].wasteStatus).toBe("measured-zero");
    expect(checkWindow({ ...regions["ireland-republic-wind"] })).toEqual({ status: "ok", days: expect.closeTo(30, 6) });

    // The page went without a new workbook for two months.
    expect(buildIrelandRegions(series, url, new Date("2026-04-20T00:00:00Z"))["northern-ireland-wind"].sourceStatus).toBe("degraded");
  });
});
