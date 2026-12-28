import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { saveHours } from "../scripts/capture/ercot.js";
import { ERCOT_DIR, filesToRead, mergeHours, parseCsv, parseReport, toCsv, utcHour, type Hours } from "../src/lib/ercot-hours.js";

const HEADER = "DELIVERY_DATE,HOUR_ENDING,SYSTEM_WIDE_GEN,COP_HSL_SYSTEM_WIDE,SYSTEM_WIDE_HSL,DSTFlag";
const wind = (hour: string, gen: string, hsl: string): Hours =>
  new Map([[hour, { wind_gen: gen, wind_hsl: hsl, solar_gen: "", solar_hsl: "" }]]);

describe("the hours of ERCOT's reports", () => {
  it("are those of the clock in Texas, in UTC", () => {
    expect(utcHour("12/26/2026", "14", "N")).toBe("2026-12-26T19"); // 13:00 to 14:00, six hours behind
    expect(utcHour("12/26/2026", "24", "N")).toBe("2026-12-27T05");
    expect(utcHour("07/01/2026", "14", "N")).toBe("2026-07-01T18"); // five in summer
  });

  it("are right on the days the clocks change", () => {
    const back = [["1", "N"], ["2", "N"], ["2", "Y"], ["3", "N"], ["24", "N"]].map(([hour, flag]) => utcHour("11/01/2026", hour, flag));
    expect(back).toEqual(["2026-11-01T05", "2026-11-01T06", "2026-11-01T07", "2026-11-01T08", "2026-11-02T05"]);
    const forward = ["1", "2", "4", "24"].map((hour) => utcHour("03/08/2026", hour, "N"));
    expect(forward).toEqual(["2026-03-08T06", "2026-03-08T07", "2026-03-08T08", "2026-03-09T04"]);
  });

  it("leave out those ahead, which have only forecasts", () => {
    const text = `${HEADER}\r\n12/26/2026,14,21416.79,27982.1,27836.5,N\r\n12/29/2026,14,,6933.7,,N\r\n`;
    expect(parseReport(text, "wind")).toEqual(wind("2026-12-26T19", "21416.79", "27836.5"));
  });

  it("fail when the file is not what it was", () => {
    expect(() => parseReport("DELIVERY_DATE,HOUR_ENDING\n12/26/2026,14\n", "solar")).toThrow("no column SYSTEM_WIDE_GEN");
    expect(() => parseReport(`${HEADER}\n12/26/2026,14,n/a,1,1,N\n`, "solar")).toThrow("not a power");
    expect(() => parseReport(`${HEADER}\n12/29/2026,14,,6933.7,,N\n`, "solar")).toThrow("no hour with an output");
    expect(() => utcHour("12/26/2026", "25", "N")).toThrow("not an hour");
  });
});

describe("the files to read", () => {
  const file = (PublishDate: string, DocID: string, kind = "csv") => ({ Document: { ConstructedName: `x_${kind}.zip`, DocID, PublishDate } });

  it("are the first of each day and the newest, the newest last", () => {
    const list = [file("2026-12-28T13:55", "5"), file("2026-12-28T13:55", "6", "xml"), file("2026-12-28T12:55", "4"), file("2026-12-28T00:55", "3"),
      file("2026-12-27T23:55", "2"), file("2026-12-27T00:55", "1")];
    expect(filesToRead({ ListDocsByRptTypeRes: { DocumentList: list } })).toEqual(["1", "3", "5"]);
    expect(() => filesToRead({})).toThrow("no file on the list");
  });
});

describe("the month files", () => {
  it("read back what was written", () => {
    const hours = mergeHours(wind("2026-12-26T19", "1.5", "2"), wind("2026-12-26T18", "1", ""));
    expect(parseCsv(toCsv(hours))).toEqual(hours);
    expect([...hours.keys()]).toEqual(["2026-12-26T18", "2026-12-26T19"]);
    expect(() => parseCsv("date,mw\n")).toThrow("unexpected columns");
  });

  it("take a later value, and never a blank for a value", () => {
    const merged = mergeHours(wind("2026-12-26T19", "1", "2"), wind("2026-12-26T19", "3", ""));
    expect(merged).toEqual(wind("2026-12-26T19", "3", "2"));
  });

  it("change only for the months with something new, and keep a pending capture", () => {
    const root = mkdtempSync(join(tmpdir(), "ercot-"));
    const [dir, pending] = [join(root, "main"), join(root, "pending")];
    const both = mergeHours(wind("2026-12-31T23", "1", "2"), wind("2027-01-01T00", "1", "2"));
    expect(saveHours(both, dir)).toEqual(["2026-12.csv", "2027-01.csv"]);
    expect(saveHours(both, dir)).toEqual([]);
    mkdirSync(pending);
    writeFileSync(join(pending, "2026-12.csv"), toCsv(wind("2026-12-30T10", "7", "8")));
    expect(saveHours(new Map(), dir, [pending, join(root, "no such folder")])).toEqual(["2026-12.csv"]);
    expect(parseCsv(readFileSync(join(dir, "2026-12.csv"), "utf8")).size).toBe(2);
    expect(readdirSync(dir).sort()).toEqual(["2026-12.csv", "2027-01.csv"]);
  });

  it("kept so far have no output far above its limit", () => {
    const files = readdirSync(ERCOT_DIR).sort();
    const hours = mergeHours(...files.map((name) => parseCsv(readFileSync(join(ERCOT_DIR, name), "utf8"))));
    // Only the first days: the daily job adds hours without a look at them, and an odd one must not stop it.
    const first = [...hours].slice(0, 230);
    expect(first).toHaveLength(230);
    for (const [hour, { wind_gen, wind_hsl }] of first) expect(Number(wind_gen), hour).toBeLessThan(Number(wind_hsl) * 1.1 + 100);
  });
});

describe("relay-freshness.yml", () => {
  it("reads the age of the newest hour", () => {
    const text = readFileSync(join(__dirname, "../.github/workflows/relay-freshness.yml"), "utf8");
    const script = /python3 <<'PY'\n([\s\S]*?)\n {10}PY\n/.exec(text)![1].replace(/^ {10}/gm, "").replaceAll("/tmp/stuck-prs.txt", "stuck-prs.txt");
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 13);
    const check = (newest: string) => {
      const root = mkdtempSync(join(tmpdir(), "freshness-"));
      writeFileSync(join(root, "stuck-prs.txt"), "");
      saveHours(wind(newest, "1", "2"), join(root, ERCOT_DIR));
      return execFileSync("python3", ["-c", script], { cwd: root, env: { ...process.env, GITHUB_OUTPUT: join(root, "out") }, encoding: "utf8" });
    };
    expect(check(ago(2))).toContain(`${ERCOT_DIR}/${ago(2).slice(0, 7)}.csv is fresh`);
    expect(check(ago(6))).toContain(`${ERCOT_DIR}/${ago(6).slice(0, 7)}.csv is stale`);
  });
});
