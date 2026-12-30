#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const YEAR = Number(process.argv[2] ?? "2025");
const OUT_DIR = path.join(ROOT, "data/source-verified-floor");
const RESEARCH_DIR = path.join(ROOT, "docs/research");
const BRAZIL_VALIDATION_DOC = "docs/validation/brazil-ons-annual-floor-2025.md";
const URUGUAY_ANNUAL_CSV = path.join(RESEARCH_DIR, "2026-05-08-uruguay-adme-annual-floor.csv");

// Produced by scripts/research/brazil-ons-calendar-year.mjs from ONS's final figure
// (GNRaf). The tables of 2026-09-10 and 2026-12-26 have ONS's first estimate (GNRa):
// 37.2 TWh for 2025, and 28.5 after ONS rewrote its files.
const BRAZIL_STAMP = "2026-12-30";
const BRAZIL_ANNUAL_CSV = path.join(
  RESEARCH_DIR,
  `${BRAZIL_STAMP}-brazil-ons-calendar-year-${YEAR}.csv`,
);
/** The first whole year in ONS's files. */
const BRAZIL_SINCE = { wind: 2022, solar: 2025 };
/** The day the table of spill was made. It holds 2018 up to that day. */
const BRAZIL_HYDRO_STAMP = "2026-12-24";
const BRAZIL_HYDRO_CSV = path.join(RESEARCH_DIR, `${BRAZIL_HYDRO_STAMP}-brazil-ons-usable-hydro-spill.csv`);
const FLOOR_VALIDATION_DOC = `docs/validation/annual-floor-${YEAR}.md`;
/** The day the tables below were made. */
const TABLES_STAMP = "2026-12-26";
const OPERATOR_CSV = path.join(RESEARCH_DIR, `${TABLES_STAMP}-operator-calendar-year-${YEAR}.csv`);
const PUBLISHED_CSV = path.join(RESEARCH_DIR, `${TABLES_STAMP}-published-volumes-${YEAR}.csv`);
const CYPRUS_CSV = path.join(RESEARCH_DIR, `${TABLES_STAMP}-cyprus-curtailment-days-${YEAR}.csv`);
/** The day of the newest table. */
const GENERATED_AT = [BRAZIL_STAMP, BRAZIL_HYDRO_STAMP, TABLES_STAMP].sort().at(-1);
const OUTSIDE_CSV = path.join(OUT_DIR, `${YEAR}-outside.csv`);
const BRAZIL_FORMULA =
  "sum(val_geracaonaorealizadaapuradafinal * 0.5h) over half-hours where val_geracaolimitada is non-null; ONS defines the field as max(val_geracaoreferenciafinal - val_geracao, 0)";

function parseCsvLine(line) {
  const cells = [];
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
  return cells;
}

function readCsv(file) {
  const lines = fs.readFileSync(file, "utf8").trim().split(/\r?\n/);
  const header = parseCsvLine(lines.shift() ?? "");
  return lines.map((line) => {
    const cells = parseCsvLine(line);
    return Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""]));
  });
}

/** The rows of an input table. Without the table its rows are missing from the count, and the run says so. */
function readInput(file) {
  if (fs.existsSync(file)) return readCsv(file);
  console.warn(`No ${path.relative(ROOT, file)}: its rows are missing from the count`);
  return [];
}

function csvEscape(value) {
  const s = value == null ? "" : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function fmt(value, digits = 6) {
  return Number.isFinite(value) ? value.toFixed(digits) : "";
}

function brazilRows() {
  const sourceRows = readInput(BRAZIL_ANNUAL_CSV);
  return sourceRows
    // brazil-other-* is the residual bucket for unmapped state codes, not a region.
    .filter((row) => !row.region_id.startsWith("brazil-other"))
    .filter((row) => YEAR >= BRAZIL_SINCE[row.fuel])
    .map((row) => {
      const curtailedTWh = num(row.curtailed_energy_twh);
      return {
        year: YEAR,
        region_id: row.region_id,
        country: "BRA",
        kind: row.fuel,
        curtailed_energy_twh: curtailedTWh,
        curtailed_energy_mwh: curtailedTWh * 1_000_000,
        source_tier: "source_verified_annual_floor",
        source_type: "direct_constrained_off",
        source_name: `ONS Brazil ${row.fuel} constrained-off *_tm open data`,
        source_url: "https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/",
        source_dataset: row.fuel === "wind"
          ? "restricao_coff_eolica_tm"
          : "restricao_coff_fotovoltaica_tm",
        source_field_formula: BRAZIL_FORMULA,
        interval_hours: 0.5,
        calendar_coverage: `${YEAR}-01-01 through ${YEAR}-12-31 monthly ONS *_tm CSV files`,
        definition_status: "source_fields_locked",
        validation_doc: BRAZIL_VALIDATION_DOC,
        research_artifact: `docs/research/${BRAZIL_STAMP}-brazil-ons-calendar-year-${YEAR}.md`,
        notes: `ONS's final figure (GNRaf). Reason split: ENE ${fmt(num(row.ene_twh), 3)} / CNF ${fmt(num(row.cnf_twh), 3)} / REL ${fmt(num(row.rel_twh), 3)} TWh. ONS's first estimate (GNRa) is ${fmt(num(row.first_estimate_twh), 3)} TWh. ONS's reference leaves out plants without valid wind, sun or availability data, so both are low. The limit itself (val_geracaolimitada) is not used.`,
      };
    })
    .filter((row) => row.curtailed_energy_twh > 0)
    .sort((a, b) => b.curtailed_energy_twh - a.curtailed_energy_twh || a.region_id.localeCompare(b.region_id));
}

function uruguayRows() {
  return readInput(URUGUAY_ANNUAL_CSV)
    .filter((row) => Number(row.year) === YEAR)
    .filter((row) => row.production_ready === "yes")
    .map((row) => {
      const curtailedTWh = num(row.curtailed_energy_twh);
      return {
        year: YEAR,
        region_id: row.region_id,
        country: row.country,
        kind: row.kind,
        curtailed_energy_twh: curtailedTWh,
        curtailed_energy_mwh: curtailedTWh * 1_000_000,
        source_tier: "source_verified_annual_floor",
        source_type: "direct_operator_workbook",
        source_name: "ADME Uruguay hourly Restricciones Operativas workbook",
        source_url: row.source_url,
        source_dataset: "panelControl/ro_excel.php",
        source_field_formula: row.source_field_formula,
        interval_hours: 1,
        calendar_coverage: `${YEAR}-01-01 through ${YEAR}-12-31 ADME query; ${row.hourly_rows} hourly rows, UTC ${row.first_utc} to ${row.last_utc}`,
        definition_status: "source_fields_locked",
        validation_doc: row.validation_doc,
        research_artifact: "docs/research/2026-05-08-uruguay-adme-annual-floor.md",
        notes: row.notes,
      };
    })
    .filter((row) => row.curtailed_energy_twh > 0);
}

function chileRows() {
  const files = fs.readdirSync(RESEARCH_DIR)
    .filter((name) => /^2026-05-08-chile-cen-annual-floor-\d{4}\.csv$/.test(name))
    .sort();
  return files.flatMap((file) => readCsv(path.join(RESEARCH_DIR, file)))
    .filter((row) => Number(row.year) === YEAR)
    .filter((row) => row.production_ready === "yes")
    .map((row) => {
      const curtailedTWh = num(row.curtailed_energy_twh);
      return {
        year: YEAR,
        region_id: row.region_id,
        country: row.country,
        kind: row.kind,
        curtailed_energy_twh: curtailedTWh,
        curtailed_energy_mwh: curtailedTWh * 1_000_000,
        source_tier: row.source_tier,
        source_type: row.source_type,
        source_name: row.source_name,
        source_url: row.source_url,
        source_dataset: row.source_dataset,
        source_field_formula: row.source_field_formula,
        interval_hours: row.interval_hours,
        calendar_coverage: row.calendar_coverage,
        definition_status: row.definition_status,
        validation_doc: row.validation_doc,
        research_artifact: row.research_artifact,
        notes: row.notes,
      };
    })
    .filter((row) => row.curtailed_energy_twh > 0);
}

/** The four operators that scripts/research/operator-calendar-year.ts adds up. */
const OPERATORS = {
  GBR: {
    source_name: "NESO: bids and offers accepted from wind farms",
    source_url: "https://www.neso.energy/data-portal/wind-bmu-boa-volumes",
    source_dataset: "wind-bmu-boa-volumes, one CSV per April-to-March year",
    source_field_formula: "sum(max(-sum(BOA_Volume per farm and half hour), 0) * 0.5h)",
    interval_hours: 0.5,
    notes: "Farms in the balancing mechanism. Cuts by the local networks and stops at negative prices are not in it.",
  },
  ESP: {
    source_name: "REE: redispatch by technology (I3DIA)",
    source_url: "https://www.esios.ree.es/en/downloads",
    source_dataset: "ESIOS archive 32, sheets I3DIA03 and I3DIA08",
    source_field_formula: "sum(MWh turned down for limits in the grid, after the day-ahead market or in real time), without solar panels after dark",
    interval_hours: 0.25,
    notes: "Mainland Spain. What plants gave back for balance is not in it, nor are offers that found no buyer in the day-ahead market.",
  },
  POL: {
    source_name: "PSE: non-market redispatch of wind farms and solar plants",
    source_url: "https://raporty.pse.pl/",
    source_dataset: "poze-redoze",
    source_field_formula: "sum(max(-(balance + network), 0) * 0.25h)",
    interval_hours: 0.25,
    notes: "Cuts by the distribution companies and stops at negative prices are not in it.",
  },
  AUS: {
    source_name: "AEMO: dispatch by state",
    source_url: "https://nemweb.com.au/Data_Archive/Wholesale_Electricity/MMSDM/",
    source_dataset: "MMSDM DISPATCHREGIONSUM",
    source_field_formula: "sum(max(SS_*_UIGF - SS_*_CLEAREDMW, 0) * 5min)",
    interval_hours: 5 / 60,
    notes: "What the weather allowed less what the plants were told to make, for limits in the grid and at offers above the price. The eastern market, without Western Australia and the Northern Territory.",
  },
};

function operatorRows() {
  const regions = new Map();
  for (const row of readInput(OPERATOR_CSV)) {
    const region = regions.get(row.region_id) ?? { ...row, months: 0, mwh: 0 };
    if (row.days_read !== row.days_in_month) throw new Error(`${row.region_id} ${row.month}: ${row.days_read} of ${row.days_in_month} days`);
    region.months += 1;
    region.mwh += num(row.curtailed_mwh);
    regions.set(row.region_id, region);
  }
  return [...regions.values()].map(({ region_id, country, kind, months, mwh }) => {
    if (months !== 12) throw new Error(`${region_id}: ${months} months`);
    return {
      year: YEAR,
      region_id,
      country,
      kind,
      curtailed_energy_twh: mwh / 1_000_000,
      curtailed_energy_mwh: mwh,
      source_tier: "source_verified_annual_floor",
      source_type: "operator_interval_files",
      ...OPERATORS[country],
      calendar_coverage: `every day of ${YEAR}, in the operator's own time`,
      definition_status: "source_fields_locked",
      validation_doc: FLOOR_VALIDATION_DOC,
      research_artifact: path.relative(ROOT, OPERATOR_CSV),
    };
  });
}

/**
 * What ONS's files are known to lack. `brazil-ons-hydro-spill.ts` lists the plants without rows:
 * look at that list before a year is added.
 */
const BRAZIL_HYDRO_GAPS = {
  2025: {
    "brazil-lower-amazon-hydro": "The files have no rows for Santo Antônio do Jari and Cachoeira Caldeirão from 23 to 29 October.",
    "brazil-teles-pires-hydro": "The files have rows for Juruena only from 3 September.",
    "brazil-east-hydro": "The files have no rows for Nilo Peçanha on 161 days, and none at all for Fontes. Both hardly spill.",
    "brazil-upper-parana-hydro": "The files have no rows for Henry Borden, which hardly spills.",
  },
};

/** Spill that idle turbines could have used, by river basin. Itaipu belongs to Brazil and Paraguay in equal halves. */
function brazilHydroRows() {
  if (BRAZIL_HYDRO_STAMP <= `${YEAR}-12-31`) throw new Error(`The table of spill is from ${BRAZIL_HYDRO_STAMP}, before the end of ${YEAR}: make it again`);
  const mwh = new Map();
  const basins = new Map();
  const add = (region, value) => mwh.set(region, (mwh.get(region) ?? 0) + value);
  for (const row of readInput(BRAZIL_HYDRO_CSV)) {
    if (!row.month.startsWith(`${YEAR}-`)) continue;
    const basin = basins.get(row.region) ?? { months: 0, hours: 0 };
    basins.set(row.region, { months: basin.months + 1, hours: basin.hours + num(row.hours) });
    const spill = num(row.usable_spill_twh) * 1_000_000;
    if (row.region === "itaipu") {
      add("brazil-itaipu-hydro", spill / 2);
      add("paraguay", spill / 2);
    } else {
      add(row.region, spill);
    }
  }
  const hoursOfYear = (Date.UTC(YEAR + 1, 0, 1) - Date.UTC(YEAR, 0, 1)) / 3_600_000;
  for (const [region, { months, hours }] of basins) {
    if (months !== 12) throw new Error(`${region}: ${months} months of spill`);
    // Two days are allowed for: in 2018 the files lack the hour that summer time took out, and a day at Itaipu.
    if (hours < hoursOfYear - 48) throw new Error(`${region}: ${hours} hours of spill in ${hoursOfYear}`);
  }
  return [...mwh].map(([region_id, value]) => ({
    year: YEAR,
    region_id,
    country: region_id === "paraguay" ? "PRY" : "BRA",
    kind: "hydro",
    curtailed_energy_twh: value / 1_000_000,
    curtailed_energy_mwh: value,
    source_tier: "source_verified_annual_floor",
    source_type: "operator_interval_files",
    source_name: "ONS Brazil usable hydro spill (energia vertida turbinável)",
    source_url: "https://dados.ons.org.br/dataset/energia-vertida-turbinavel",
    source_dataset: "energia-vertida-turbinavel",
    source_field_formula: /itaipu|paraguay/.test(region_id)
      ? "sum(val_energiavertidaturbinavel * 1h) * 50%"
      : "sum(val_energiavertidaturbinavel * 1h)",
    interval_hours: 1,
    calendar_coverage: `every hour of ${YEAR} in ONS's files, Brasília time`,
    definition_status: "source_fields_locked",
    validation_doc: FLOOR_VALIDATION_DOC,
    research_artifact: "docs/research/2026-12-24-brazil-ons-usable-hydro-spill.md",
    notes: /itaipu|paraguay/.test(region_id)
      ? "Half of Itaipu. The 1973 treaty divides the plant's energy equally."
      : ["Water that full turbines could not have used is not in it.", BRAZIL_HYDRO_GAPS[YEAR]?.[region_id]].filter(Boolean).join(" "),
  }));
}

/** EAC has a report for every day with a cut. A day without one counts as zero. */
function cyprusRows() {
  const days = readInput(CYPRUS_CSV);
  if (days.length === 0) return [];
  const mwh = days.reduce((sum, day) => sum + num(day.curtailed_mwh), 0);
  return [{
    year: YEAR,
    region_id: "cyprus",
    country: "CYP",
    kind: "solar",
    curtailed_energy_twh: mwh / 1_000_000,
    curtailed_energy_mwh: mwh,
    source_tier: "source_verified_annual_floor",
    source_type: "operator_interval_files",
    source_name: "EAC, distribution system operator: PV generation curtailment reports",
    source_url: "https://www.eac.com.cy/EL/RegulatedActivities/Distribution/DistributionSystemOperation/Pages/res-e_curtailments.aspx",
    source_dataset: "one report for every day with a cut",
    source_field_formula: "sum(Total Estimated Curtailed Energy)",
    interval_hours: 24,
    calendar_coverage: `${days.length} daily reports; the other days of ${YEAR} have none and count as zero`,
    definition_status: "source_fields_locked",
    validation_doc: FLOOR_VALIDATION_DOC,
    research_artifact: path.relative(ROOT, CYPRUS_CSV),
    notes: "Solar plants on the distribution grid. Rooftop systems that were switched off are not in it.",
  }];
}

/** Totals for the whole year that an official body printed, typed from its report. */
function publishedRows() {
  return readInput(PUBLISHED_CSV).map((row) => ({
    year: YEAR,
    region_id: row.region_id,
    country: row.country,
    kind: row.kind,
    curtailed_energy_twh: num(row.curtailed_gwh) / 1_000,
    curtailed_energy_mwh: num(row.curtailed_gwh) * 1_000,
    source_tier: "source_verified_annual_floor",
    source_type: "official_published_total",
    source_name: `${row.counted_by}: ${row.source_name}`,
    source_url: row.source_url,
    source_dataset: row.page ? `page ${row.page}` : "",
    source_field_formula: row.sum_of ? `${row.sum_of} GWh` : "as printed",
    interval_hours: "",
    calendar_coverage: `calendar year ${YEAR}`,
    definition_status: "published_total",
    validation_doc: FLOOR_VALIDATION_DOC,
    research_artifact: path.relative(ROOT, PUBLISHED_CSV),
    notes: row.counts,
  }));
}

/** TWh by the value of one column, largest first. */
function sumsBy(rows, key) {
  const sums = new Map();
  for (const row of rows) sums.set(row[key], (sums.get(row[key]) ?? 0) + row.curtailed_energy_twh);
  return [...sums].sort(([, a], [, b]) => b - a);
}

const COUNTRIES = new Intl.DisplayNames(["en"], { type: "region" });
const ISO2 = {
  AUS: "AU", BRA: "BR", CAN: "CA", CHL: "CL", CYP: "CY", DEU: "DE", ESP: "ES", FRA: "FR", GBR: "GB",
  IRL: "IE", ITA: "IT", KEN: "KE", NLD: "NL", POL: "PL", PRY: "PY", URY: "UY", USA: "US",
};

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const rows = [
    ...brazilRows(),
    ...brazilHydroRows(),
    ...chileRows(),
    ...uruguayRows(),
    ...operatorRows(),
    ...cyprusRows(),
    ...publishedRows(),
  ].sort((a, b) => b.curtailed_energy_twh - a.curtailed_energy_twh || a.region_id.localeCompare(b.region_id));
  const header = [
    "year",
    "region_id",
    "country",
    "kind",
    "curtailed_energy_twh",
    "curtailed_energy_mwh",
    "source_tier",
    "source_type",
    "source_name",
    "source_url",
    "source_dataset",
    "source_field_formula",
    "interval_hours",
    "calendar_coverage",
    "definition_status",
    "validation_doc",
    "research_artifact",
    "notes",
  ];
  const csv = [
    header.join(","),
    ...rows.map((row) => header.map((key) => csvEscape(row[key])).join(",")),
  ].join("\n") + "\n";

  const totalTWh = rows.reduce((sum, row) => sum + row.curtailed_energy_twh, 0);
  const windAndSolarTWh = rows
    .filter((row) => ["wind", "solar", "mixed"].includes(row.kind))
    .reduce((sum, row) => sum + row.curtailed_energy_twh, 0);

  const json = {
    generated_at: GENERATED_AT,
    year: YEAR,
    release_rule:
      "Energy lost over the whole calendar year, counted by the grid operator, the regulator or the official market monitor, or reported to the regulator: output turned down or switched off for a limit in the grid, for balance or because of the price, and water that idle turbines could have used.",
    total_twh: totalTWh,
    rows,
  };

  const SOURCE_TYPES = {
    direct_constrained_off: "Added up from the operator's files",
    direct_operator_workbook: "Added up from the operator's files",
    operator_interval_files: "Added up from the operator's files",
    official_published_total: "Yearly total, as an official body printed it",
  };
  const KINDS = { wind: "Wind", solar: "Solar", mixed: "Wind and solar, not split", hydro: "Hydro", geo: "Geothermal" };
  const table = (title, sums, label = (key) => key) => [
    `| ${title} | TWh |`,
    "|---|---:|",
    ...sums.map(([key, twh]) => `| ${label(key)} | ${fmt(twh, twh < 0.1 ? 3 : 1)} |`),
    "",
  ];
  const outside = fs.existsSync(OUTSIDE_CSV) ? readCsv(OUTSIDE_CSV) : [];

  const md = [
    `# Renewable energy lost in ${YEAR}, as counted by grid operators and regulators`,
    "",
    `**${fmt(totalTWh, 1)} TWh in ${new Set(rows.map((row) => row.country)).size} countries, ${fmt(windAndSolarTWh, 1)} of it wind and solar.** This is a floor: a country that is not here has no such count, which does not mean that it lost nothing.`,
    "",
    `Generated by \`node scripts/research/source-verified-floor.mjs ${YEAR}\`. The rule for what counts is in [README.md](README.md), and each source with its checks in [\`${FLOOR_VALIDATION_DOC}\`](../../${FLOOR_VALIDATION_DOC}).`,
    "",
    "## Totals",
    "",
    ...table("Country", sumsBy(rows, "country"), (code) => COUNTRIES.of(ISO2[code])),
    ...table("Kind", sumsBy(rows, "kind"), (kind) => KINDS[kind]),
    ...table("Source", sumsBy(rows.map((row) => ({ ...row, source: SOURCE_TYPES[row.source_type] })), "source")),
    "## Rows",
    "",
    "| Region | Kind | TWh | Counted by |",
    "|---|---|---:|---|",
    ...rows.map((row) => `| \`${row.region_id}\` | ${row.kind} | ${fmt(row.curtailed_energy_twh, 4)} | [${row.source_name}](${row.source_url}) |`),
    "",
  ];
  if (outside.length > 0) {
    md.push(
      "## Known, but not counted here",
      "",
      "Do not add these up: the periods and the definitions differ, and some are estimates.",
      "",
      "| Place | Kind | TWh | Period | Counted by | Why it is outside |",
      "|---|---|---:|---|---|---|",
      ...outside.map((row) => `| ${row.place} | ${row.kind} | ${row.twh} | ${row.period} | [${row.counted_by}](${row.source_url}) | ${row.why_outside} |`),
      "",
    );
  }

  fs.writeFileSync(path.join(OUT_DIR, `${YEAR}.csv`), csv);
  fs.writeFileSync(path.join(OUT_DIR, `${YEAR}.json`), JSON.stringify(json, null, 2) + "\n");
  fs.writeFileSync(path.join(OUT_DIR, `${YEAR}.md`), md.join("\n"));

  console.log(`Wrote ${rows.length} source-verified annual-floor rows (${fmt(totalTWh, 6)} TWh)`);
  console.log(path.join(OUT_DIR, `${YEAR}.csv`));
  console.log(path.join(OUT_DIR, `${YEAR}.json`));
  console.log(path.join(OUT_DIR, `${YEAR}.md`));
}

main();
