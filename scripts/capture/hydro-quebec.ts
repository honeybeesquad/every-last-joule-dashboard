#!/usr/bin/env tsx
/**
 * Keep the hourly spilled and turbined flows that Hydro-Québec publishes.
 *
 * Its open data file holds about ten days and has no archive, so
 * `.github/workflows/hydro-quebec-capture.yml` runs this every second day. It
 * merges the file into data/historical/hydro-quebec/<YYYY-MM>.csv: one line per
 * series and UTC day, with the 24 hourly means in m³/s as published. A later
 * capture of an hour replaces an earlier one, because Hydro-Québec revises
 * them. An hour that the file does not have stays blank, which is not zero.
 *
 * No figure on the site uses these flows yet. What it takes to turn them into
 * lost energy is in docs/research/2026-11-18-hydro-quebec-spill-flows.md.
 *
 * Usage: hydro-quebec.ts [folder ...]
 *   Each folder holds captures from elsewhere, such as those on an automation
 *   branch whose PR has not merged yet. They fill the hours that nothing newer
 *   has, so a pending capture is never dropped.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { parseCsvLine } from "../../src/lib/csv.js";
import { fetchJSON } from "../../src/lib/fetch.js";

/** Données Québec, dataset "donnees-hydrometriques" (CC BY-NC 4.0). */
export const FLOWS_URL =
  "https://www.hydroquebec.com/data/documents-donnees/donnees-ouvertes/json/Donnees_VUE_CENTRALES_ET_OUVRAGES.json";
export const FLOWS_DIR = join("data", "historical", "hydro-quebec");

/** The two kinds of series that are kept. The file also has total flows and daily inflows. */
const KINDS = new Map([["Débit déversé", "spilled"], ["Débit turbiné", "turbined"]]);

/** The file had 98 spilled and 59 turbined series in November 2026. Far fewer means that it has changed. */
const MIN_SERIES = 80;

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const HEADER = ["date", "site_id", "site", "flow", "structure", ...HOURS.map((h) => `h${String(h).padStart(2, "0")}`)];

/** One series on one UTC day. An hour without a published value is "". */
export interface FlowDay {
  date: string;
  siteId: string;
  site: string;
  flow: string;
  structure: string;
  hours: string[];
}

interface FlowSeries {
  Donnees?: Record<string, string | number | null> | null;
  nom_unite_mesure?: string;
  pas_temps?: string;
  type_point_donnee?: string;
}

interface FlowSite {
  Composition?: FlowSeries[] | null;
  identifiant?: string;
  nom?: string;
}

const keyOf = ({ date, siteId, flow, structure }: FlowDay): string => [date, siteId, flow, structure].join("|");

/** "3.80" as "3.8" and "0.00" as "0": the same number in fewer characters. */
function flowText(raw: string | number, where: string): string {
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`hydro-quebec: ${raw} is not a flow (${where})`);
  return String(value);
}

/** The spilled and turbined series of one response, by UTC day. Throws when the file is not what it was. */
export function parseFlows(payload: unknown): FlowDay[] {
  const sites = (payload as { Site?: unknown } | null)?.Site;
  if (!Array.isArray(sites)) throw new Error("hydro-quebec: the file has no Site list");
  const days = new Map<string, FlowDay>();
  const series = new Set<string>();
  for (const { Composition, identifiant: siteId, nom: site } of sites as FlowSite[]) {
    for (const entry of Composition ?? []) {
      const point = (entry.type_point_donnee ?? "").normalize("NFC");
      const [label, ...rest] = point.split(" - ");
      const flow = KINDS.get(label);
      if (!flow || !entry.Donnees) continue;
      const structure = rest.join(" - ");
      const name = `${site}, ${point}`;
      if (!siteId || !site) throw new Error(`hydro-quebec: a site without a name or number (${name})`);
      if (entry.nom_unite_mesure !== "m³/s" || entry.pas_temps !== "Horaire") {
        throw new Error(`hydro-quebec: expected hourly m³/s, got ${entry.pas_temps} ${entry.nom_unite_mesure} (${name})`);
      }
      if (series.has(`${siteId}|${flow}|${structure}`)) throw new Error(`hydro-quebec: two series are called ${name}`);
      series.add(`${siteId}|${flow}|${structure}`);
      for (const [stamp, raw] of Object.entries(entry.Donnees)) {
        const at = /^(\d{4})[/-](\d{2})[/-](\d{2})T(\d{2}):00:00Z$/.exec(stamp);
        if (!at || Number(at[4]) > 23) throw new Error(`hydro-quebec: ${stamp} is not an hour (${name})`);
        if (raw === null || raw === "") continue;
        const day: FlowDay = { date: `${at[1]}-${at[2]}-${at[3]}`, siteId, site, flow, structure, hours: HOURS.map(() => "") };
        const kept = days.get(keyOf(day)) ?? day;
        kept.hours[Number(at[4])] = flowText(raw, `${name}, ${stamp}`);
        days.set(keyOf(kept), kept);
      }
    }
  }
  if (series.size < MIN_SERIES) throw new Error(`hydro-quebec: only ${series.size} spilled and turbined series in the file`);
  return [...days.values()];
}

/** The same series and day in several captures become one line, hour by hour. A later capture wins, and a blank never does. */
export function mergeFlows(...captures: FlowDay[][]): FlowDay[] {
  const merged = new Map<string, FlowDay>();
  for (const day of captures.flat()) {
    const earlier = merged.get(keyOf(day));
    merged.set(keyOf(day), earlier ? { ...day, hours: day.hours.map((value, h) => value || earlier.hours[h]) } : day);
  }
  return [...merged.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, day]) => day);
}

const csvField = (text: string): string => (/[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);

export function toCsv(days: FlowDay[]): string {
  const lines = days.map(({ date, siteId, site, flow, structure, hours }) =>
    [date, siteId, site, flow, structure, ...hours].map(csvField).join(","));
  return [HEADER.join(","), ...lines].join("\n") + "\n";
}

export function parseCsv(text: string): FlowDay[] {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  if (header !== HEADER.join(",")) throw new Error(`hydro-quebec: unexpected columns ${header.slice(0, 80)}`);
  return lines.map((line) => {
    const [date, siteId, site, flow, structure, ...hours] = parseCsvLine(line);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || hours.length !== 24) throw new Error(`hydro-quebec: cannot read the line ${line.slice(0, 80)}`);
    return { date, siteId, site, flow, structure, hours };
  });
}

/** The captures in a folder, by file name. */
function readFolder(dir: string): Map<string, string> {
  if (!existsSync(dir)) return new Map();
  const names = readdirSync(dir).filter((name) => /^\d{4}-\d{2}\.csv$/.test(name));
  return new Map(names.map((name) => [name, readFileSync(join(dir, name), "utf8")]));
}

/** Merges a response into the month files of `dir` and returns the names of those that changed. */
export function saveFlows(flows: FlowDay[], dir: string, pendingDirs: string[] = []): string[] {
  const saved = readFolder(dir);
  const pending = pendingDirs.map(readFolder);
  const fileOf = ({ date }: FlowDay): string => `${date.slice(0, 7)}.csv`;
  const names = new Set([...flows.map(fileOf), ...pending.flatMap((files) => [...files.keys()])]);
  const changed: string[] = [];
  for (const name of [...names].sort()) {
    const before = saved.get(name);
    const captures = [...pending.map((files) => files.get(name)), before].map((text) => (text ? parseCsv(text) : []));
    const after = toCsv(mergeFlows(...captures, flows.filter((day) => fileOf(day) === name)));
    if (after === before) continue;
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), after);
    changed.push(name);
  }
  return changed;
}

async function main(pendingDirs: string[]): Promise<void> {
  const flows = parseFlows(await fetchJSON<unknown>(FLOWS_URL, { timeoutMs: 60_000, retries: 3 }));
  const dates = flows.map(({ date }) => date).sort();
  const changed = saveFlows(flows, FLOWS_DIR, pendingDirs);
  console.log(`hydro-quebec capture: ${flows.length} series-days from ${dates[0]} to ${dates.at(-1)}; changed: ${changed.join(", ") || "nothing"}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((err) => {
    console.error("hydro-quebec capture failed:", err);
    process.exit(1);
  });
}
