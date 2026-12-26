import { describe, expect, it } from "vitest";
import { isXls, readXls } from "../../scripts/lib/xls";
import { makeXls } from "./make-xls";
import { makeZip } from "./make-zip";

const all = () => true;

describe("reading an old Excel workbook", () => {
  it("gives the text and the numbers of each sheet by row and column", () => {
    const sheets = {
      I3DIA02: [["Concepto", "Total", 1, 2], ["Eólica", null, 1865.25, -0.5], [], [null, "Łódź"]],
      I3DIA03: [["Redespacho", "Sentido"], ["ECO", "Bajar", 45688]],
    };
    const file = makeXls(sheets);
    expect(isXls(file)).toBe(true);
    expect(Object.fromEntries(readXls(file, all))).toEqual(sheets);
  });

  it("reads only the sheets that are asked for", () => {
    const file = makeXls({ Notes: [[{ record: 0x06 }]], Cuts: [["MWh", 12]] });
    expect([...readXls(file, (name) => name === "Cuts")]).toEqual([["Cuts", [["MWh", 12]]]]);
  });

  it("reads all four forms of a short number", () => {
    const oneAndAHalf = Buffer.alloc(8);
    oneAndAHalf.writeDoubleLE(1.5);
    const top = oneAndAHalf.readInt32LE(4);
    const cells = [{ rk: (-7 << 2) | 2 }, { rk: (1234 << 2) | 3 }, { rk: top }, { rk: top | 1 }];
    expect(readXls(makeXls({ Sheet: [cells] }), all).get("Sheet")).toEqual([[-7, 12.34, 1.5, 0.015]]);
  });

  it("follows the sector table through a file of many parts", () => {
    const rows = Array.from({ length: 250 }, (_, row) => [`row ${row}`, row, row / 8]);
    expect(readXls(makeXls({ Long: rows }), all).get("Long")).toEqual(rows);
  });

  it("takes a file that lies in the middle of a larger buffer", () => {
    const file = makeXls({ Cuts: [["MWh", 12]] });
    const within = Buffer.concat([Buffer.from("before"), file, Buffer.from("after")]).subarray(6, 6 + file.length);
    expect(readXls(within, all).get("Cuts")).toEqual([["MWh", 12]]);
  });

  it.each([
    ["a formula", 0x06],
    ["a row of short numbers", 0xbd],
    ["formatted text", 0xd6],
    ["a truth or error value", 0x205],
  ])("stops at %s instead of leaving the cell out", (what, record) => {
    expect(() => readXls(makeXls({ Cuts: [["MWh", { record }]] }), all)).toThrow(`sheet Cuts has ${what}`);
  });

  it("refuses other files, and a workbook that is cut short", () => {
    const zip = makeZip([{ name: "a.csv", data: "1;2" }]);
    expect(isXls(zip)).toBe(false);
    expect(() => readXls(zip, all)).toThrow("not an Excel 97 to 2003 workbook");
    expect(() => readXls(makeXls({ Cuts: [["MWh", 12]] }, "Book"), all)).toThrow("no Workbook stream");
    const long = makeXls({ Long: Array.from({ length: 250 }, (_, row) => [`row ${row}`, row]) });
    expect(() => readXls(long.subarray(0, 2_048), all)).toThrow("cut short");
  });
});
