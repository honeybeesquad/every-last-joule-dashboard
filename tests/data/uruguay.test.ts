import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ADME_REQUEST_CAP_MS,
  admeRequestTimeoutMs,
  admeWalkDeadline,
  buildUruguayRegions,
  FALLBACK_RENEWABLE_PLANTS,
  hasLosses,
  isUnpublishedAdmeMonth,
  normalizePlantName,
  parseAdmeConsignaPlantNames,
  parseAdmeRestrictionsXlsx,
  splitAdmeWorkbookResponse,
} from "../../src/data/uruguay.json";
import { makeZip } from "../lib/make-zip";

// ADME's 2026-09 Restricciones Operativas workbook, fetched 2026-11-21 with the PHP warning prefix removed.
const SEPT_XLSX = new Uint8Array(readFileSync(join(__dirname, "../fixtures/adme/ro_2026-09.xlsx")));
const warnings = (variant: string, n: number) =>
  Array.from({ length: n }, () =>
    `<br />\n<b>Warning</b>:  ${variant} in <b>/home/uadme/public_html/panelControl/ro_excel.php</b> on line <b>80</b><br />\n`,
  ).join("");
const withPrefix = (prefix: string, body: Uint8Array) => {
  const head = new TextEncoder().encode(prefix);
  const out = new Uint8Array(head.length + body.length);
  out.set(head);
  out.set(body, head.length);
  return out;
};

/** A workbook of the same form, with its header and its rows as given. */
const workbook = (rows: string[][]) => {
  const strings = [...new Set(rows.flat())];
  const cell = (value: string, col: number, row: number) =>
    `<c r="${String.fromCharCode(65 + col)}${row + 1}" t="s"><v>${strings.indexOf(value)}</v></c>`;
  return new Uint8Array(makeZip([
    { name: "xl/sharedStrings.xml", data: `<sst>${strings.map((s) => `<si><t>${s}</t></si>`).join("")}</sst>` },
    {
      name: "xl/worksheets/sheet1.xml",
      data: `<worksheet><sheetData>${rows
        .map((row, r) => `<row r="${r + 1}">${row.map((value, c) => cell(value, c, r)).join("")}</row>`)
        .join("")}</sheetData></worksheet>`,
    },
  ]));
};
const fallbackPlants = () => new Set([...FALLBACK_RENEWABLE_PLANTS].map(normalizePlantName));

describe("uruguay loader", () => {
  it("gives the September workbook's losses of the wind farms and of the solar farms a row each", () => {
    const regions = buildUruguayRegions(
      parseAdmeRestrictionsXlsx(SEPT_XLSX, fallbackPlants()),
      "2026-09",
      new Date("2026-11-22T00:00:00Z"),
    );
    expect(Object.keys(regions)).toEqual(["uruguay", "uruguay-solar"]);
    const { uruguay: wind, "uruguay-solar": solar } = regions;
    // Every positive cell in the workbook sums to 13,176 MWh (the -11000 sentinel cells are dropped).
    expect((wind.totalTWh + solar.totalTWh) * 1e6).toBeCloseTo(13_176, 0);
    expect(solar.totalTWh * 1e6).toBeCloseTo(517, 0);
    for (const [regionId, region] of Object.entries(regions)) {
      expect(region).toMatchObject({ regionId, wasteStatus: "measured", sourceStatus: "live" });
      expect(region.lastUpdated).toBe("2026-10-01T02:00:00.000Z"); // the hour that ends at 01-10 00:00 local
    }
    // The panels' hours, 8:00 to 18:00 local time, lie evenly round solar noon (15:48 UTC). The wind farms also lost some at night.
    expect(solar.profile.flatMap((gw, hour) => (gw > 0 ? [hour] : []))).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(wind.profile[5]).toBeGreaterThan(0);
  });

  it("takes the label of a row as the end of its hour", () => {
    const { wind } = parseAdmeRestrictionsXlsx(
      workbook([["Fecha", "Pampa", "PF NUEVA"], ["01-09-2026 01:00", "12", "0"], ["01-10-2026 00:00", "3", "0"]]),
      new Set(["pampa", "nueva"]),
    );
    expect(wind).toEqual([
      { utcTimestamp: "2026-09-01T03:00:00.000Z", mw: 12 },
      { utcTimestamp: "2026-10-01T02:00:00.000Z", mw: 3 },
    ]);
  });

  it("knows a new solar farm by the PF, FV or Solar in its name", () => {
    const { wind, solar } = parseAdmeRestrictionsXlsx(
      workbook([
        ["Fecha", "P.E. Pampa", "PF NUEVA", "P.F. Otra", "UTE TERCERA FV", "Cuarta Solar", "UPM"],
        ["01-09-2026 13:00", "100", "1", "2", "4", "8", "50"],
      ]),
      new Set(["pampa", "nueva", "otra", "ute tercera fv", "cuarta"]),
    );
    expect(wind.map(({ mw }) => mw)).toEqual([100]);
    expect(solar.map(({ mw }) => mw)).toEqual([15]);
  });

  it("stops when a workbook has no column of one of the two", () => {
    expect(() => parseAdmeRestrictionsXlsx(
      workbook([["Fecha", "Pampa", "UPM"], ["01-09-2026 01:00", "12", "0"]]),
      new Set(["pampa"]),
    )).toThrow("1 wind and 0 solar columns");
  });

  it("calls a month's figures old when no newer month has come for 90 days", () => {
    const points = parseAdmeRestrictionsXlsx(SEPT_XLSX, fallbackPlants());
    const statusOn = (now: string) => buildUruguayRegions(points, "2026-09", new Date(now)).uruguay.sourceStatus;
    // October 2026 came about 13 December.
    expect(statusOn("2026-12-14T00:00:00Z")).toBe("live");
    expect(statusOn("2026-12-31T00:00:00Z")).toBe("degraded");
  });

  it("extracts renewable plant names from the ADME consigna HTML table", () => {
    const names = parseAdmeConsignaPlantNames(`
      <table>
        <tr><td><b>Central</b></td><td>Potencia Autorizada</td></tr>
        <tr><td><span title="-">P. E. Sol&iacute;s de Mataojo</span></td><td>10</td></tr>
        <tr><td><span title="-">La Jacinta Solar</span></td><td>50</td></tr>
      </table>
    `);

    expect(names.has("solis de mataojo")).toBe(true);
    expect(names.has("la jacinta")).toBe(true);
  });

  it("finds the xlsx behind ADME's PHP warning prefix", () => {
    const response = withPrefix(warnings("Undefined array key 7", 500), SEPT_XLSX);
    const { xlsx, prefix } = splitAdmeWorkbookResponse(response);
    expect(xlsx).toEqual(SEPT_XLSX);
    expect(isUnpublishedAdmeMonth(prefix)).toBe(false);
  });

  it("reads the $valores warning as a month ADME has not published", () => {
    // As on 2026-10: megabytes of other warnings can come first.
    const prefix0 = warnings("Undefined array key 3", 40_000) + warnings("Undefined variable $valores", 5);
    expect(prefix0.length).toBeGreaterThan(5_000_000);
    const { prefix } = splitAdmeWorkbookResponse(withPrefix(prefix0, SEPT_XLSX));
    expect(isUnpublishedAdmeMonth(prefix)).toBe(true);
  });

  it("fails clearly when the response holds no workbook at all", () => {
    expect(() => splitAdmeWorkbookResponse(new TextEncoder().encode(warnings("pg_exec()", 3)))).toThrow(/no xlsx/);
  });

  it("keeps the Pe of Peralta and Petilcoran while dropping a P.E. prefix", () => {
    expect(normalizePlantName("Peralta I GCEE")).toBe("peralta i gcee");
    expect(normalizePlantName("PETILCORAN")).toBe("petilcoran");
    expect(normalizePlantName("P. E. Solís de Mataojo")).toBe("solis de mataojo");
    expect(normalizePlantName("PE Valentines")).toBe("valentines");
    expect(normalizePlantName("P.F. Menafra Solar")).toBe("menafra");
    expect(normalizePlantName("P.E.Valentines")).toBe("valentines");
  });

  it("tells an unpublished month's workbook from a published one", () => {
    // 2026-10 as served on 2026-11-21: all 127 plants zero for all 744 hours.
    const oct = new Uint8Array(readFileSync(join(__dirname, "../fixtures/adme/ro_2026-10_unpublished.xlsx")));
    expect(hasLosses(parseAdmeRestrictionsXlsx(oct, fallbackPlants()))).toBe(false);
    expect(hasLosses(parseAdmeRestrictionsXlsx(SEPT_XLSX, fallbackPlants()))).toBe(true);
    // The -11000 of a farm without data and the output of a thermal plant are no loss.
    const noLoss = workbook([["Fecha", "Pampa", "La Jacinta", "UPM"], ["01-11-2026 01:00", "-11000", "0", "50"]]);
    expect(hasLosses(parseAdmeRestrictionsXlsx(noLoss, new Set(["pampa", "la jacinta"])))).toBe(false);
  });
});

describe("ADME month-walk time budget", () => {
  it("stops at the loader's soft stop, counted from when withFallback started it", () => {
    // 180 s deadline, soft stop at 90% = 162 s after start.
    expect(admeWalkDeadline({ deadlineMs: 180_000, startedAt: 1_000 }, 50_000)).toBe(163_000);
    // No deadline: 150 s from now.
    expect(admeWalkDeadline({ deadlineMs: 0, startedAt: 1_000 }, 50_000)).toBe(200_000);
  });

  it("caps each request, shrinks with the time left, and stops when none is left", () => {
    expect(admeRequestTimeoutMs(200_000, 0)).toBe(ADME_REQUEST_CAP_MS);
    expect(admeRequestTimeoutMs(200_000, 170_000)).toBe(30_000);
    expect(admeRequestTimeoutMs(200_000, 200_000)).toBeNull();
  });
});
