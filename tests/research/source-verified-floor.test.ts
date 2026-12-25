import { afterEach, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "../..");

function parseCsv(text: string): Record<string, string>[] {
  const [headerLine, ...lines] = text.trim().split(/\r?\n/);
  const headers = headerLine.split(",");
  return lines.map((line) => {
    const cells: string[] = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && quoted && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = !quoted;
      } else if (ch === "," && !quoted) {
        cells.push(cell);
        cell = "";
      } else {
        cell += ch;
      }
    }
    cells.push(cell);
    return Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""]));
  });
}

const FLOOR = "data/source-verified-floor";
const OPERATOR_FILE = "docs/research/2026-12-26-operator-calendar-year-2025.csv";
const SPILL_FILE = "docs/research/2026-12-24-brazil-ons-usable-hydro-spill.csv";
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const sum = (rows: Record<string, string>[], column: string) =>
  rows.reduce((total, row) => total + Number(row[column]), 0);

describe("source-verified annual floor", () => {
  const rows = parseCsv(read(`${FLOOR}/2025.csv`));
  const twh = (match: (row: Record<string, string>) => boolean) => sum(rows.filter(match), "curtailed_energy_twh");

  it("has only positive, sourced rows for 2025, each region once", () => {
    expect(rows).toHaveLength(71);
    expect([...new Set(rows.map((row) => row.country))].sort()).toEqual([
      "AUS", "BRA", "CAN", "CHL", "CYP", "DEU", "ESP", "FRA", "GBR", "IRL", "ITA", "KEN", "NLD", "POL", "PRY", "USA",
    ]);
    expect(new Set(rows.map((row) => row.region_id)).size).toBe(rows.length);
    for (const row of rows) {
      expect(row.year, row.region_id).toBe("2025");
      expect(Number(row.curtailed_energy_twh), row.region_id).toBeGreaterThan(0);
      expect(Number(row.curtailed_energy_mwh), row.region_id).toBeCloseTo(Number(row.curtailed_energy_twh) * 1e6, 3);
      expect(row.source_tier, row.region_id).toBe("source_verified_annual_floor");
      expect(row.source_url, row.region_id).toMatch(/^https:\/\//);
      expect(row.source_field_formula, row.region_id).not.toBe("");
      expect(existsSync(join(ROOT, row.validation_doc)), row.validation_doc).toBe(true);
      expect(existsSync(join(ROOT, row.research_artifact)), row.research_artifact).toBe(true);
    }
  });

  it("uses ONS's GNRa definition for Brazil's wind and solar, never referenciafinal or the cap as energy", () => {
    const brazilRows = rows.filter((row) => row.source_type === "direct_constrained_off" && row.country === "BRA");
    expect(brazilRows).toHaveLength(16);
    expect(brazilRows.every((row) => row.source_field_formula.includes("val_geracaoreferencia - val_geracao"))).toBe(true);
    expect(brazilRows.every((row) => !row.source_field_formula.includes("val_geracaoreferenciafinal"))).toBe(true);
    expect(brazilRows.every((row) => !row.region_id.startsWith("brazil-other"))).toBe(true);
    expect(brazilRows.every((row) => row.research_artifact.includes("2026-09-10-brazil-ons-calendar-year"))).toBe(true);
    // The rows must equal the calendar-year research artifact they are derived
    // from (minus the brazil-other residual bucket), and sit where ONS's
    // definition puts 2025 — ~37 TWh, not the 3.8 TWh of the REL-only column.
    const research = parseCsv(read("docs/research/2026-09-10-brazil-ons-calendar-year-2025.csv"))
      .filter((row) => !row.region_id.startsWith("brazil-other"));
    expect(sum(brazilRows, "curtailed_energy_twh")).toBeCloseTo(sum(research, "curtailed_energy_twh"), 6);
    expect(sum(brazilRows, "curtailed_energy_twh")).toBeCloseTo(37.18, 1);
  });

  it("counts Brazil's usable hydro spill once, with Itaipu in halves", () => {
    const spill = rows.filter((row) => row.source_field_formula.includes("val_energiavertidaturbinavel"));
    const research = parseCsv(read(SPILL_FILE))
      .filter((row) => row.month.startsWith("2025-"));
    expect(sum(spill, "curtailed_energy_twh")).toBeCloseTo(sum(research, "usable_spill_twh"), 6);
    expect(twh((row) => row.region_id === "paraguay")).toBeCloseTo(twh((row) => row.region_id === "brazil-itaipu-hydro"), 9);
    expect(twh((row) => row.region_id === "paraguay") * 2)
      .toBeCloseTo(sum(research.filter((row) => row.region === "itaipu"), "usable_spill_twh"), 6);
    // ONS's file lacks two plants on the lower Amazon from 23 to 29 October 2025. The row has to say so.
    const coverage = Object.fromEntries(spill.map((row) => [row.region_id, row.calendar_coverage]));
    expect(coverage["brazil-lower-amazon-hydro"]).toContain("without 336 plant hours that the file lacks (0.0071 TWh");
    expect(coverage["brazil-madeira-hydro"]).toBe("every day of 2025, Brasília time");
  });

  it("uses Chile CEN hourly MWh reductions without a proxy multiplier", () => {
    const chileRows = rows.filter((row) => row.country === "CHL");
    expect(chileRows).toHaveLength(2);
    expect(chileRows.every((row) => row.source_field_formula.includes("plant-level hourly MWh reductions"))).toBe(true);
    expect(chileRows.every((row) => row.calendar_coverage.includes("12 monthly CEN workbooks"))).toBe(true);
    expect(chileRows.every((row) => !row.notes.toLowerCase().includes("proxy"))).toBe(true);
    expect(sum(chileRows, "curtailed_energy_twh")).toBeCloseTo(6.025218, 6);
  });

  it("adds up what the four operators' files hold", () => {
    const files = parseCsv(read(OPERATOR_FILE));
    expect(files.every((row) => row.days_read === row.days_in_month)).toBe(true);
    // Great Britain 10.2 (Montel), Poland 1.38 (Forum Energii), Australia about 7 (Rystad): the counts of others.
    for (const [country, expected] of [["GBR", 10.226], ["ESP", 14.733], ["POL", 1.377], ["AUS", 7.432]] as const) {
      const file = sum(files.filter((row) => row.country === country), "curtailed_mwh") / 1e6;
      expect(file, country).toBeCloseTo(expected, 3);
      expect(twh((row) => row.country === country && row.source_type === "operator_interval_files"), country).toBeCloseTo(file, 6);
    }
  });

  it("adds up Cyprus's daily reports", () => {
    const days = parseCsv(read("docs/research/2026-12-26-cyprus-curtailment-days-2025.csv"));
    expect(days).toHaveLength(356);
    expect(new Set(days.map((row) => row.day)).size).toBe(days.length);
    for (const row of days) {
      expect(row.day).toMatch(/^2025-\d\d-\d\d$/);
      // Both numbers come from the same report, so a misread digit gives a day with an impossible output.
      const expectedOutput = Number(row.curtailed_mwh) / (Number(row.percent_of_expected_output) / 100);
      expect(expectedOutput, row.day).toBeGreaterThan(400);
      expect(expectedOutput, row.day).toBeLessThan(2_600);
    }
    expect(twh((row) => row.region_id === "cyprus")).toBeCloseTo(sum(days, "curtailed_mwh") / 1e6, 9);
    expect(twh((row) => row.region_id === "cyprus")).toBeCloseTo(0.306873, 6);
  });

  it("takes the published totals as they are printed", () => {
    const published = parseCsv(read("docs/research/2026-12-26-published-volumes-2025.csv"));
    expect(published).toHaveLength(25);
    for (const row of published) {
      expect(twh((floor) => floor.region_id === row.region_id), row.region_id).toBeCloseTo(Number(row.curtailed_gwh) / 1_000, 9);
      expect(row.counted_as, row.region_id).toMatch(/^(regulator|grid operator|market monitor|plant owner, for the regulator's account)$/);
      if (!row.sum_of) continue;
      const parts = row.sum_of.split("+").map(Number);
      expect(parts.reduce((a, b) => a + b, 0), row.region_id).toBeCloseTo(Number(row.curtailed_gwh), 2);
    }
  });

  it("says why everything that it leaves out is outside", () => {
    const outside = parseCsv(read(`${FLOOR}/2025-outside.csv`));
    expect(outside.map((row) => row.place)).toContain("Uruguay");
    expect(rows.some((row) => row.region_id === "uruguay")).toBe(false);
    for (const row of outside) {
      expect(Number(row.twh), row.place).toBeGreaterThan(0);
      expect(row.source_url, row.place).toMatch(/^https:\/\//);
      expect(row.why_outside, row.place).not.toBe("");
    }
  });

  it("has the same total in all three files", () => {
    const total = twh(() => true);
    expect(total).toBeCloseTo(121.299055, 6);
    expect(JSON.parse(read(`${FLOOR}/2025.json`)).total_twh).toBeCloseTo(total, 6);
    expect(read(`${FLOOR}/2025.md`)).toContain("**121.3 TWh in 16 countries, 99.1 of it wind and solar.**");
  });
});

describe("source-verified-floor.mjs", () => {
  const made: string[] = [];
  afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

  /** Runs the script on a copy of its inputs. */
  function make(change?: (dir: string) => void, year = "2025"): string {
    const dir = mkdtempSync(join(tmpdir(), "floor-"));
    made.push(dir);
    mkdirSync(join(dir, FLOOR), { recursive: true });
    cpSync(join(ROOT, FLOOR, "2025-outside.csv"), join(dir, FLOOR, "2025-outside.csv"));
    cpSync(join(ROOT, "docs/research"), join(dir, "docs/research"), { recursive: true });
    change?.(dir);
    execFileSync(process.execPath, [join(ROOT, "scripts/research/source-verified-floor.mjs"), year], { cwd: dir, stdio: "pipe" });
    return dir;
  }

  it("makes the committed files again from their inputs", () => {
    const dir = make();
    for (const file of ["2025.csv", "2025.json", "2025.md"]) {
      expect(readFileSync(join(dir, FLOOR, file), "utf8") === read(`${FLOOR}/${file}`), file).toBe(true);
    }
  });

  it("refuses a year with a missing day or a missing month", () => {
    const edit = (change: (lines: string[]) => string[], file = OPERATOR_FILE) => (dir: string) => {
      const lines = read(file).trimEnd().split("\n");
      writeFileSync(join(dir, file), `${change(lines).join("\n")}\n`);
    };
    const header = read(OPERATOR_FILE).split("\n", 1)[0].split(",");
    const oneDayShort = (line: string) => {
      const cells = line.split(",");
      cells[header.indexOf("days_read")] = String(Number(cells[header.indexOf("days_read")]) - 1);
      return cells.join(",");
    };
    expect(() => make(edit(([head, first, ...rest]) => [head, oneDayShort(first), ...rest]))).toThrow(/of 31 days/);
    expect(() => make(edit(([head, , ...rest]) => [head, ...rest]))).toThrow(/11 months/);
    const withoutJune = (lines: string[]) => lines.filter((line) => !line.includes("2025-06"));
    expect(() => make(edit(withoutJune, SPILL_FILE))).toThrow(/11 months of spill/);
  });

  it("refuses a basin whose missing hours may hide much of its spill", () => {
    const lines = read(SPILL_FILE).trimEnd().split("\n");
    const missed = lines[0].split(",").indexOf("missed_spill_twh");
    const changed = lines.map((line) => {
      const cells = line.split(",");
      if (line.startsWith("brazil-xingu-hydro,2025-03")) cells[missed] = "0.5";
      return cells.join(",");
    });
    expect(() => make((dir) => writeFileSync(join(dir, SPILL_FILE), `${changed.join("\n")}\n`))).toThrow(/xingu.*may hide 11%/);
  });

  it("refuses a year that was not over when the table of spill was made", () => {
    expect(() => make(undefined, "2026")).toThrow(/before the end of 2026/);
  });
});
