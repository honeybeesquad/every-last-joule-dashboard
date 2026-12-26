import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { mergeFlows, parseCsv, parseFlows, saveFlows, toCsv, type FlowDay } from "../scripts/capture/hydro-quebec.js";

type Hours = Record<string, string | null>;

/** One series as the file has it. */
const series = (type_point_donnee: string, Donnees: Hours | null, more = {}) => ({
  Donnees,
  nom_unite_mesure: "m³/s",
  pas_temps: "Horaire",
  type_mesure: "Moyenne",
  type_point_donnee,
  ...more,
});

const site = (identifiant: string, nom: string, Composition: unknown[] | null) => ({ CodeRegionQC: "09", Composition, identifiant, nom, zcoord: null });

/** Enough other series for the file to look whole. */
const OTHERS = Array.from({ length: 80 }, (_, i) =>
  site(`9-${i}`, `Ouvrage ${i}`, [series(`Débit déversé - Ouvrage ${i}`, { "2026/12/15T15:00:00Z": "0.00" })]));

const payload = (...sites: unknown[]) => ({ Site: [...sites, ...OTHERS] });
const of = (days: FlowDay[], siteId: string) => days.filter((day) => day.siteId === siteId);

const ROMAINE = site("3-280", "Romaine-3", [
  series("Apport filtré", { "2026/12/15T05:00:00Z": "120.00" }, { pas_temps: "Journalier" }),
  series("Débit déversé - Romaine-3", { "2026/12/15T23:00:00Z": "0.00", "2026/12/16T00:00:00Z": "12.50" }),
  series("Débit total", { "2026/12/15T23:00:00Z": "300.10" }),
  series("Débit turbiné - Romaine-3", { "2026/12/15T23:00:00Z": "300.10", "2026/12/16T00:00:00Z": null }),
]);

describe("parseFlows", () => {
  it("keeps the hourly spilled and turbined flows, by UTC day", () => {
    const days = of(parseFlows(payload(ROMAINE)), "3-280");
    expect(days.map(({ date, site: name, flow, structure }) => [date, name, flow, structure])).toEqual([
      ["2026-12-15", "Romaine-3", "spilled", "Romaine-3"],
      ["2026-12-16", "Romaine-3", "spilled", "Romaine-3"],
      ["2026-12-15", "Romaine-3", "turbined", "Romaine-3"],
    ]);
    expect(days[0].hours[23]).toBe("0");
    expect(days[1].hours[0]).toBe("12.5");
    // Not published is blank, not zero.
    expect(days[0].hours.slice(0, 23)).toEqual(Array(23).fill(""));
  });

  it("refuses a file that is not what it was", () => {
    const broken = (type: string, donnees: Hours, more = {}) => () => parseFlows(payload(site("1", "X", [series(type, donnees, more)])));
    expect(() => parseFlows({ sites: [] })).toThrow("no Site list");
    expect(() => parseFlows({ Site: [ROMAINE] })).toThrow("only 2 spilled and turbined series");
    expect(broken("Débit déversé - X", { "2026/12/15T15:00:00Z": "0" }, { nom_unite_mesure: "hm³" })).toThrow("got Horaire hm³");
    expect(broken("Débit déversé - X", { "2026/12/15T15:00:00Z": "0" }, { pas_temps: "Journalier" })).toThrow("got Journalier m³/s");
    expect(broken("Débit déversé - X", { "2026/12/15T15:30:00Z": "0" })).toThrow("is not an hour");
    expect(broken("Débit déversé - X", { "2026/12/15T15:00:00Z": "n/d" })).toThrow("n/d is not a flow");
    expect(() => parseFlows(payload(ROMAINE, ROMAINE))).toThrow("two series are called Romaine-3, Débit déversé - Romaine-3");
  });
});

const day = (hours: Record<number, string>, more: Partial<FlowDay> = {}): FlowDay => ({
  date: "2026-12-15",
  siteId: "3-280",
  site: "Romaine-3",
  flow: "spilled",
  structure: "Romaine-3",
  hours: Array.from({ length: 24 }, (_, h) => hours[h] ?? ""),
  ...more,
});

describe("mergeFlows", () => {
  it("takes the later value of an hour, and never a blank for a value", () => {
    const [merged, ...rest] = mergeFlows([day({ 0: "5", 1: "6" })], [day({ 1: "7", 2: "0" })]);
    expect(rest).toEqual([]);
    expect(merged.hours.slice(0, 4)).toEqual(["5", "7", "0", ""]);
  });

  it("puts the days in order", () => {
    const days = mergeFlows([day({}, { date: "2026-12-16" }), day({}, { flow: "turbined" }), day({})]);
    expect(days.map(({ date, flow }) => `${date} ${flow}`)).toEqual(["2026-12-15 spilled", "2026-12-15 turbined", "2026-12-16 spilled"]);
  });
});

describe("the month files", () => {
  it("read back what was written, commas and quotes too", () => {
    const days = [day({ 0: "1.5" }, { site: 'Barrage "A", rive nord' })];
    expect(parseCsv(toCsv(days))).toEqual(days);
    expect(() => parseCsv("date,mw\n2026-12-15,1\n")).toThrow("unexpected columns");
  });

  it("change only for the months with something new, and keep a pending capture", () => {
    const root = mkdtempSync(join(tmpdir(), "hydro-quebec-"));
    const [dir, pending] = [join(root, "main"), join(root, "pending")];
    expect(saveFlows([day({ 0: "1" }), day({ 0: "2" }, { date: "2027-01-01" })], dir)).toEqual(["2026-12.csv", "2027-01.csv"]);
    expect(saveFlows([day({ 0: "1" }), day({ 0: "2" }, { date: "2027-01-01" })], dir)).toEqual([]);
    expect(saveFlows([day({ 1: "3" }, { date: "2027-01-01" })], dir)).toEqual(["2027-01.csv"]);

    mkdirSync(pending);
    writeFileSync(join(pending, "2026-12.csv"), toCsv([day({ 0: "9", 5: "4" })]));
    expect(saveFlows([], dir, [pending, join(root, "no such folder")])).toEqual(["2026-12.csv"]);
    expect(parseCsv(readFileSync(join(dir, "2026-12.csv"), "utf8"))[0].hours.slice(0, 6)).toEqual(["1", "", "", "", "", "4"]);
    expect(readdirSync(dir).sort()).toEqual(["2026-12.csv", "2027-01.csv"]);
  });
});

describe("relay-freshness.yml", () => {
  it("reads the age of the newest month's file", () => {
    const text = readFileSync(join(__dirname, "../.github/workflows/relay-freshness.yml"), "utf8");
    const script = /python3 <<'PY'\n([\s\S]*?)\n {10}PY\n/.exec(text)![1].replace(/^ {10}/gm, "").replaceAll("/tmp/stuck-prs.txt", "stuck-prs.txt");
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    const check = (newest: string) => {
      const root = mkdtempSync(join(tmpdir(), "freshness-"));
      writeFileSync(join(root, "stuck-prs.txt"), "");
      saveFlows([day({ 0: "1" }, { date: ago(60) }), day({ 0: "1" }, { date: newest })], join(root, "data/historical/hydro-quebec"));
      return execFileSync("python3", ["-c", script], { cwd: root, env: { ...process.env, GITHUB_OUTPUT: join(root, "out") }, encoding: "utf8" });
    };
    const file = (date: string) => `data/historical/hydro-quebec/${date.slice(0, 7)}.csv`;
    expect(check(ago(3))).toContain(`::notice::${file(ago(3))} is fresh: ${ago(3)}`);
    expect(check(ago(9))).toContain(`::warning::${file(ago(9))} is stale: ${ago(9)}`);
  });
});
