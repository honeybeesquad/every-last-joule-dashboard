#!/usr/bin/env node
// Calendar-year Brazil ONS constrained-off reconciliation, per state/fuel.
//
// Curtailed energy follows ONS's own definition of frustrated generation
// (`val_geracaonaorealizadaapurada`, GNRa, in the ONS data dictionary):
//   max(0, val_geracaoreferencia - val_geracao) on intervals where ONS set a
//   generation limit (val_geracaolimitada non-null), times 0.5 h.
// Where a file carries GNRa as a column (all of them since December 2026) it is
// used directly, and the recomputed value is checked against it.
//
// ONS rewrites files of past years. Since December 2026 the reference of a group
// of plants takes in only the plants with valid wind (or sun) and availability
// data, which lowered 2025 by a quarter. The report therefore says how much of
// the plants' real output the reference covers in half hours without a limit,
// where the two should be about the same.
//
// `val_geracaoreferenciafinal` is NOT used for the lost energy: it is what ONS
// sends to CCEE for the settlement, cut to the declared availability and with a
// tolerance. Its result is in the report beside the other. `val_geracaolimitada`
// is the cap ONS imposed, not lost energy; its integral is not emitted.
//
// Usage: node scripts/research/brazil-ons-calendar-year.mjs 2025
// Env:   ONS_OUT_DIR overrides the output directory (default docs/research).
//        OPERATOR_FILES_DIR keeps the downloads, some 0.6 GB for a year.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { openKept } from "../lib/kept-files.mjs";

const ROOT = process.cwd();
const OUT_DIR = process.env.ONS_OUT_DIR ?? path.join(ROOT, "docs/research");
const STAMP = process.env.ONS_STAMP ?? "2026-12-26";
const YEAR = Number(process.argv[2] ?? "2025");
const HALF_HOUR = 0.5;

const WIND_BASE =
  "https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/restricao_coff_eolica_tm/RESTRICAO_COFF_EOLICA_";
const SOLAR_BASE =
  "https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/restricao_coff_fotovoltaica_tm/RESTRICAO_COFF_FOTOVOLTAICA_";

/** The first month of each dataset. */
const SINCE = { wind: "2021-10", solar: "2024-04" };

const STATE_TO_REGION = {
  RN: "brazil-rn", CE: "brazil-ce", BA: "brazil-bahia", PI: "brazil-piaui",
  PE: "brazil-pernambuco", PB: "brazil-paraiba", MA: "brazil-maranhao",
  MG: "brazil-mg", SP: "brazil-sp", MT: "brazil-mt", GO: "brazil-go",
  PR: "brazil-pr", RS: "brazil-rs",
};
const REASONS = ["ENE", "CNF", "REL", "PAR"];

const csvEscape = (v) => (/[",\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
const fmt = (v, d = 6) => (Number.isFinite(v) ? v.toFixed(d) : "");
const num = (v) => { const s = (v ?? "").trim(); if (s === "") return null; const n = Number(s.replace(",", ".")); return Number.isFinite(n) ? n : null; };
const monthUrl = (base, y, m) => `${base}${y}_${String(m).padStart(2, "0")}.csv`;

/** The files of a year: one for each fuel and month that ONS has. */
export const filesOf = (year) =>
  Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, "0")}`;
    return [["wind", WIND_BASE], ["solar", SOLAR_BASE]]
      .filter(([fuel]) => month >= SINCE[fuel])
      .map(([fuel, base]) => ({ fuel, month, url: monthUrl(base, year, i + 1) }));
  }).flat();

function row(totals, regionId, fuel) {
  const key = `${regionId}-${fuel}`;
  let r = totals.get(key);
  if (!r) {
    r = { regionId: key, stateRegion: regionId, fuel, curtailedTWh: 0, refMinusCapTWh: 0,
      byReason: Object.fromEntries(REASONS.map((k) => [k, 0])), otherReasonTWh: 0,
      constrainedRows: 0, positiveRows: 0, gnraRows: 0, gnraAbsDiffMW: 0 };
    totals.set(key, r);
  }
  return r;
}

/** Per fuel, over the half hours without a limit: what the plants made, and what ONS's reference has for them. */
const withoutLimit = { wind: { outputTWh: 0, referenceTWh: 0 }, solar: { outputTWh: 0, referenceTWh: 0 } };
/** Per fuel, ONS's figure for the settlement. */
const settledTWh = { wind: 0, solar: 0 };

/** The fields of a record. A description can hold a semicolon, inside quotes. */
const fieldsOf = (record) =>
  (record.includes('"') ? record.replace(/"[^"]*"/g, (text) => text.replaceAll(";", ",")) : record).split(";");

/**
 * Adds one month's file to `totals`. Stops at a file that is missing, lacks a half hour or ends within a record.
 * `onRecord` gets each record: the region, the start of the half hour as the file has it (Brasília time), and the
 * MWh lost, which are zero without a limit.
 * @param {(region: string, halfHour: string, mwh: number) => void} [onRecord]
 */
export async function parseRemoteCsv(url, fuel, month, totals, files, onRecord = () => {}) {
  const body = await openKept(url);
  if (!body) throw new Error(`HTTP 404 for ${url}`);
  const info = { url, rows: 0, plants: NaN, gnra: false };
  const halfHours = new Set();
  files.push(info);
  const decoder = new TextDecoder("utf-8");
  const reader = body.getReader();
  let carry = "", idx = null, columns = 0, open = "";
  const handle = (line) => {
    // A description can hold a line break too. An odd number of quotes means that the record goes on.
    const record = open ? `${open} ${line}` : line;
    open = record.split('"').length % 2 === 0 ? record : "";
    if (open) return;
    if (!idx) {
      const h = record.replace(/^﻿/, "").split(";");
      columns = h.length;
      idx = Object.fromEntries(h.map((name, i) => [name, i]));
      for (const req of ["id_estado", "din_instante", "val_geracao", "val_geracaolimitada", "val_geracaoreferencia"]) {
        if (!(req in idx)) throw new Error(`ONS CSV missing ${req}: ${url}`);
      }
      info.gnra = "val_geracaonaorealizadaapurada" in idx;
      return;
    }
    const c = fieldsOf(record);
    if (c.length !== columns) throw new Error(`${c.length} of ${columns} fields in ${url}: ${record.slice(0, 200)}`);
    const region = STATE_TO_REGION[c[idx.id_estado].trim().toUpperCase()] ?? "brazil-other";
    info.rows++;
    halfHours.add(c[idx.din_instante]);
    const lim = num(c[idx.val_geracaolimitada]);
    const gen = num(c[idx.val_geracao]);
    const ref = num(c[idx.val_geracaoreferencia]);
    if (lim === null) { // no ONS limit in this interval => not curtailment
      withoutLimit[fuel].outputTWh += (gen ?? 0) * HALF_HOUR / 1e6;
      withoutLimit[fuel].referenceTWh += (ref ?? 0) * HALF_HOUR / 1e6;
      onRecord(`${region}-${fuel}`, c[idx.din_instante], 0);
      return;
    }
    settledTWh[fuel] += (num(c[idx.val_geracaonaorealizadaapuradafinal]) ?? 0) * HALF_HOUR / 1e6;
    const gnra = info.gnra ? num(c[idx.val_geracaonaorealizadaapurada]) : null;
    const recomputed = gen !== null && ref !== null ? Math.max(0, ref - gen) : Math.max(0, (ref ?? 0) - lim);
    const mw = gnra ?? recomputed;
    const r = row(totals, region, fuel);
    r.constrainedRows++;
    if (gnra !== null) { r.gnraRows++; r.gnraAbsDiffMW += Math.abs(gnra - recomputed); }
    const twh = mw * HALF_HOUR / 1e6;
    r.curtailedTWh += twh;
    r.refMinusCapTWh += Math.max(0, (ref ?? 0) - lim) * HALF_HOUR / 1e6;
    if (twh > 0) r.positiveRows++;
    onRecord(r.regionId, c[idx.din_instante], mw * HALF_HOUR);
    const reason = (c[idx.cod_razaorestricao] ?? "").trim().toUpperCase();
    if (REASONS.includes(reason)) r.byReason[reason] += twh; else r.otherReasonTWh += twh;
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    carry += decoder.decode(value, { stream: true });
    const lines = carry.split(/\r?\n/);
    carry = lines.pop() ?? "";
    for (const line of lines) if (line) handle(line);
  }
  if (carry.trim()) handle(carry);
  if (open) throw new Error(`An open quote at the end of ${url}: ${open.slice(0, 200)}`);
  const [year, monthOfYear] = month.split("-").map(Number);
  const expected = new Date(Date.UTC(year, monthOfYear, 0)).getUTCDate() * 48;
  if (halfHours.size !== expected) throw new Error(`${halfHours.size} of ${expected} half hours in ${url}`);
  info.plants = info.rows / expected;
}

/**
 * Stops when the number of plants moves by more than 5% from one month to the next. `files` are one fuel's, month by
 * month. A plant has a row in every half hour, limited or not. From 2022 to 2025 new plants and new groups never moved
 * their number by more than 4.2%, so a smaller gap in a file cannot be told from that: the report has the numbers.
 */
export function checkPlants(files) {
  files.forEach(({ url, plants }, i) => {
    const before = files[i - 1]?.plants ?? plants;
    if (Math.abs(plants / before - 1) > 0.05) throw new Error(`${plants.toFixed(1)} plants in ${url}, ${before.toFixed(1)} the month before`);
  });
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const totals = new Map();
  const files = [];
  for (const { url, fuel, month } of filesOf(YEAR)) {
    await parseRemoteCsv(url, fuel, month, totals, files);
    console.error(`${fuel} ${month} done`);
  }
  files.sort((a, b) => a.url.localeCompare(b.url));
  for (const base of [WIND_BASE, SOLAR_BASE]) checkPlants(files.filter((f) => f.url.startsWith(base)));
  const rows = [...totals.values()].sort((a, b) => b.curtailedTWh - a.curtailedTWh || a.regionId.localeCompare(b.regionId));
  const header = ["region_id", "state_region", "fuel", "curtailed_energy_twh", "ref_minus_cap_twh",
    ...REASONS.map((k) => `${k.toLowerCase()}_twh`), "other_reason_twh",
    "constrained_half_hour_rows", "positive_half_hour_rows", "gnra_column_rows", "gnra_mean_abs_diff_mw"];
  const csv = [header.join(","), ...rows.map((r) => [
    r.regionId, r.stateRegion, r.fuel, fmt(r.curtailedTWh), fmt(r.refMinusCapTWh),
    ...REASONS.map((k) => fmt(r.byReason[k])), fmt(r.otherReasonTWh),
    r.constrainedRows, r.positiveRows, r.gnraRows, fmt(r.gnraRows ? r.gnraAbsDiffMW / r.gnraRows : NaN, 3),
  ].map(csvEscape).join(","))].join("\n") + "\n";
  fs.writeFileSync(path.join(OUT_DIR, `${STAMP}-brazil-ons-calendar-year-${YEAR}.csv`), csv);

  const sum = (f) => rows.reduce((s, r) => s + f(r), 0);
  const byFuel = (fuel, f) => rows.filter((r) => r.fuel === fuel).reduce((s, r) => s + f(r), 0);
  const md = [];
  md.push(`# Brazil ONS calendar-year constrained-off reconciliation - ${YEAR}`, "");
  md.push(`Generated by \`node scripts/research/brazil-ons-calendar-year.mjs ${YEAR}\` on ${STAMP}.`, "");
  for (const [fuel, since] of Object.entries(SINCE)) {
    if (since > `${YEAR}-01`) md.push(`**Not a whole year of ${fuel}:** ONS's files begin in ${since}.`, "");
  }
  md.push("## Definition", "");
  md.push("Curtailed energy is ONS's own frustrated-generation definition (`val_geracaonaorealizadaapurada`, GNRa, per the ONS data dictionary published with the dataset): `max(0, val_geracaoreferencia - val_geracao)` on half-hour intervals where ONS set a generation limit (`val_geracaolimitada` non-null), times 0.5 h. Where a file carries the GNRa column it is used directly and the recomputation is checked against it.", "");
  md.push("`val_geracaoreferenciafinal` is not used: it is what ONS sends to CCEE for the settlement, cut to the declared availability and with a tolerance. `val_geracaolimitada` is the limit ONS imposed, not lost energy.", "");
  md.push("`ref_minus_cap_twh` is `max(0, val_geracaoreferencia - val_geracaolimitada)` on the same intervals - the dashboard loader's formula before the GNRa alignment - kept for reconciliation.", "");
  md.push("## Annual Totals", "");
  md.push("| Fuel | Curtailed TWh (GNRa definition) | ref − cap TWh | ENE | CNF | REL |", "|---|---:|---:|---:|---:|---:|");
  for (const fuel of ["wind", "solar"]) md.push(`| ${fuel} | ${fmt(byFuel(fuel, (r) => r.curtailedTWh), 3)} | ${fmt(byFuel(fuel, (r) => r.refMinusCapTWh), 3)} | ${fmt(byFuel(fuel, (r) => r.byReason.ENE), 3)} | ${fmt(byFuel(fuel, (r) => r.byReason.CNF), 3)} | ${fmt(byFuel(fuel, (r) => r.byReason.REL), 3)} |`);
  md.push(`| **Total** | **${fmt(sum((r) => r.curtailedTWh), 3)}** | ${fmt(sum((r) => r.refMinusCapTWh), 3)} | ${fmt(sum((r) => r.byReason.ENE), 3)} | ${fmt(sum((r) => r.byReason.CNF), 3)} | ${fmt(sum((r) => r.byReason.REL), 3)} |`, "");
  md.push("## How much of the plants the reference covers", "");
  md.push("In half hours without a limit the reference should be about what the plants really made. For a group of plants ONS adds up only those with valid wind (or sun) and availability data, so where it comes to less, the lost energy above is too low.", "");
  md.push("| Fuel | Output without a limit, TWh | ONS's reference for it, TWh | Covered | ONS's figure for the settlement (GNRaf), TWh |", "|---|---:|---:|---:|---:|");
  for (const fuel of ["wind", "solar"]) {
    const { outputTWh, referenceTWh } = withoutLimit[fuel];
    const covered = outputTWh > 0 ? `${Math.round((referenceTWh / outputTWh) * 100)}%` : "";
    md.push(`| ${fuel} | ${fmt(outputTWh, 3)} | ${fmt(referenceTWh, 3)} | ${covered} | ${fmt(settledTWh[fuel], 3)} |`);
  }
  md.push("", "## Regions", "");
  md.push("| Rank | Region | Fuel | Curtailed TWh | ref − cap TWh | ENE | CNF | REL | Positive rows |", "|---:|---|---|---:|---:|---:|---:|---:|---:|");
  rows.forEach((r, i) => md.push(`| ${i + 1} | \`${r.regionId}\` | ${r.fuel} | ${fmt(r.curtailedTWh, 3)} | ${fmt(r.refMinusCapTWh, 3)} | ${fmt(r.byReason.ENE, 3)} | ${fmt(r.byReason.CNF, 3)} | ${fmt(r.byReason.REL, 3)} | ${r.positiveRows} |`));
  md.push("", "## Files", "", "| File | Rows | Plants, on average | GNRa column |", "|---|---:|---:|---|");
  for (const f of files) md.push(`| ${f.url.split("/").pop()} | ${f.rows} | ${f.plants.toFixed(1)} | ${f.gnra ? "yes" : "no"} |`);
  md.push("");
  fs.writeFileSync(path.join(OUT_DIR, `${STAMP}-brazil-ons-calendar-year-${YEAR}.md`), md.join("\n"));
  console.log(`total ${fmt(sum((r) => r.curtailedTWh), 3)} TWh (ref-cap ${fmt(sum((r) => r.refMinusCapTWh), 3)})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
