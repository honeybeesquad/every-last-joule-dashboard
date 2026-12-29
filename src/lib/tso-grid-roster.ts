import { regionIdFor } from "./chinaParse.js";
import { REGIONS } from "./regions.js";
import { PROVINCE_RIVERS } from "../data/china-hydro.json.js";
import { EIA_VRE_BA_CONFIGS, rowsOf } from "../data/eia-vre-bas.json.js";
import { COUNTED_IDS, OUTPUT_ONLY_IDS } from "../data/india.json.js";
import { PUBLISHED } from "../data/published-volumes.json.js";
import { FLEET_MARKER_IDS, TSO_GRID_MARKER_IDS } from "./tso-grid-markers.js";
import { UNPUBLISHED_WASTE_IDS } from "./unpublished-waste.js";

export type CollectStatus =
  | "live-tso"
  | "relay-tso"
  | "not-collecting"
  | "no-public-series"
  | "conflict-blocked";

export interface TsoGridRosterRow {
  operator: string;
  iso3: string;
  fuels: string;
  collectStatus: CollectStatus;
  loaderKey: string;
  wasteStatus: "measured" | "measured-zero" | "unpublished" | "legacy-unspecified";
  regionIds: string;
  notes: string;
}

const EIA_VRE_IDS = new Set(EIA_VRE_BA_CONFIGS.flatMap(rowsOf).map(([id]) => id));

const ENTSO_UNPUBLISHED = new Set([
  "malta",
  "albania",
  "bulgaria-wind",
  "bulgaria-solar",
  "czech-republic-wind",
  "czech-republic-solar",
  "estonia-wind",
  "estonia-solar",
  "hungary-wind",
  "luxembourg-wind",
  "luxembourg-solar",
  "moldova-wind",
  "moldova-solar",
  "north-macedonia-wind",
  "serbia-wind",
  "slovakia-wind",
  "slovakia-solar",
  "slovenia-wind",
  "slovenia-solar",
  "latvia-wind",
  "latvia-solar",
  "lithuania-wind",
  "lithuania-solar",
  "sweden-se1-solar",
  "sweden-se2-solar",
  "sweden-south-solar",
  "bosnia-wind",
  "bosnia-solar",
  "montenegro-wind",
  "montenegro-solar",
  "kosovo-wind",
  "kosovo-solar",
  "norway-no1-hydro",
  "norway-no2-hydro",
  "norway-no3-hydro",
  "norway-no4-hydro",
  "norway-no5",
]);

const RELAY_TSO = new Set([
  "mexico-wind",
  "mexico-solar",
  "puerto-rico-wind",
  "puerto-rico-solar",
]);

const EDF_SEI_IDS = new Set(["corsica", "reunion", "guadeloupe", "martinique", "french-guiana"]);

const INDIA_COUNTED = new Set<string>(COUNTED_IDS);
const INDIA_OUTPUT_ONLY = new Set<string>(OUTPUT_ONLY_IDS);

const CHINA_HYDRO_IDS = new Set(Object.keys(PROVINCE_RIVERS).map((province) => regionIdFor(province, "hydro")));

/** Rows on a volume from a named report, with the file that has it. */
const REPORTED_VOLUMES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(Object.keys(PUBLISHED).map((id) => [id, "published-volumes"])),
  "atacama-hydro": "statics",
  georgia: "statics",
  "hawaii-island": "statics",
  "hawaii-maui": "statics",
  "hawaii-oahu": "statics",
  honduras: "statics",
  "argentina-hydro": "statics",
  "greece-wind": "greece",
  "greece-solar": "greece",
  "india-grid-india": "india",
  "italy-hydro": "statics",
  "kenya-wind": "statics",
  "faroe-islands-wind": "statics",
  "cabo-verde-wind": "statics",
  "cyprus-wind": "statics",
  "orkney-wind": "statics",
  "new-caledonia": "statics",
  "pakistan-solar": "statics",
  "russia-murmansk-wind": "statics",
  nepal: "statics",
  "uruguay-hydro": "statics",
  zimbabwe: "statics",
};

/** Three rows for the country and twelve for single plants, all from COES. */
const PERU_IDS = new Set(REGIONS.filter((r) => r.country === "PER").map((r) => r.id));

const LIVE_UNPUBLISHED_GEN = new Set([
  "bangladesh",
  "guatemala",
  "yukon",
  "el-salvador",
  "bolivia",
  "nicaragua",
  "philippines-solar",
  "philippines-wind",
  "dominican-republic",
  "dominican-republic-wind",
  "quebec",
  "quebec-wind",
  "gb-scotland-solar",
  "gb-england-wales-solar",
  "new-zealand-wind",
  "new-zealand-solar",
  "new-zealand-geo",
  "malaysia",
  ...PERU_IDS,
  "denmark-west-wind",
  "denmark-west-solar",
  "denmark-east-wind",
  "denmark-east-solar",
  "turkey-wind",
  "turkey-solar",
  "ontario-wind",
  "ontario-solar",
  "wa-swis-wind",
  "wa-swis-solar",
  ...EDF_SEI_IDS,
]);

/** Files named <start of the region's id>-output.json.ts. */
const OUTPUT_FILES = ["denmark", "malaysia", "new-zealand", "ontario", "turkey", "wa-swis"];

/** Waste from the operator's own measurements. */
const MEASURED_WASTE: Record<string, Pick<TsoGridRosterRow, "loaderKey" | "notes">> = {
  "spain-wind": { loaderKey: "spain-grid-cuts", notes: "REE I3DIA files: cuts for grid limits, and the final programme as generation, per quarter hour. Needs no token." },
  "spain-solar": { loaderKey: "spain-grid-cuts", notes: "REE I3DIA files: cuts for grid limits, and the final programme as generation, per quarter hour. Needs no token." },
  "poland-wind": { loaderKey: "poland-curtailment", notes: "PSE non-market redispatch report, per quarter hour, with PSE's own count of output." },
  "poland-solar": { loaderKey: "poland-curtailment", notes: "PSE non-market redispatch report, per quarter hour, with PSE's own count of output." },
  "gb-scotland-wind": { loaderKey: "gb-wind", notes: "NESO Wind BOA Volumes, per wind farm and half hour." },
  "gb-england-wales-wind": { loaderKey: "gb-wind", notes: "NESO Wind BOA Volumes, per wind farm and half hour." },
  cyprus: { loaderKey: "cyprus-curtailment", notes: "EAC monthly reports: the energy cut each day at the plants on its distribution grid, and at the rooftop systems that it switches off by remote control. Cuts on the transmission grid are not in them." },
};

/** Cuts that plants make themselves at low prices, with the loader that has them. */
const PRICE_CUTS: Readonly<Record<string, string>> = {
  "austria-low-prices-solar": "europe-low-prices",
  "belgium-wind": "belgium-low-prices",
  "belgium-solar": "belgium-low-prices",
  "finland-low-prices-wind": "europe-low-prices",
  "france-wind": "france-negative-prices",
  "france-solar": "france-negative-prices",
  "gb-low-prices-wind": "europe-low-prices",
  "germany-negative-prices-wind": "germany-negative-prices",
  "germany-negative-prices-solar": "germany-negative-prices",
  "hungary-solar": "europe-low-prices",
  "netherlands-wind": "europe-low-prices",
  "netherlands-solar": "europe-low-prices",
  "poland-low-prices-solar": "europe-low-prices",
  "spain-low-prices-wind": "europe-low-prices",
  "spain-low-prices-solar": "europe-low-prices",
  "sweden-north": "sweden-low-prices",
  "sweden-se1-wind": "sweden-low-prices",
  "sweden-se2-wind": "sweden-low-prices",
  "sweden-south-wind": "sweden-low-prices",
  switzerland: "europe-low-prices",
};



/** Spain's island systems: REE's daily output and monthly figures of the loss (spain-island-losses.json.ts). */
const SPAIN_ISLANDS = new Set([
  "canary-islands-wind",
  "canary-islands-solar",
  "balearic-islands-solar",
]);
/**
 * Per-region corrections from the 2026-11-18 probe
 * (`docs/research/2026-11-18-no-public-series-probe.md`). These regions were
 * classified "no public series" or as a plain statics stub, but the operator
 * does publish something; the note says what and whether it reached us.
 */
const PROBE_2026_11_18: Record<string, Partial<Pick<TsoGridRosterRow, "collectStatus" | "notes" | "loaderKey">>> = {
  saskatchewan: { collectStatus: "no-public-series", notes: "SaskPower dashboard JSON is one by-fuel MW snapshot per day, no history; no series. Unpublished grid marker since 2026-11-18: the former ~0.15 TWh/yr shape came from a loader that never read SaskPower." },
  "nova-scotia": { collectStatus: "no-public-series", notes: "NS Power CurrentMix.json and CurrentLoad.json are 404. The OASIS report gives a 2-minute total-wind MW snapshot only, no history." },
  "new-brunswick": { collectStatus: "no-public-series", notes: "NB Power real-time page publishes load, demand and interchange only. No generation by fuel." },
  "prince-edward-island": { collectStatus: "not-collecting", notes: "Government of PEI wind-energy API (wdf.princeedwardisland.ca) answers 403 to a datacentre IP. Retry from a home IP before calling it dark." },
  "costa-rica": { collectStatus: "not-collecting", notes: "ICE/CENCE EnergiaHorariaFuentePlanta answers 403 to a datacentre IP. ICE publishes no waste series we have seen. Retry from a home IP." },
};

/** Operators with no dashboard region, or honesty overlays. */
const EXTRA_OPERATORS: TsoGridRosterRow[] = [
  { operator: "KPX", iso3: "KOR", fuels: "wind,solar", collectStatus: "not-collecting", loaderKey: "published-volumes", wasteStatus: "legacy-unspecified", regionIds: "south-korea-wind;south-korea-solar;jeju", notes: "KPX counts the cuts; they become public when the National Assembly asks. Its hourly solar output (PvAmountByLocHr) needs a key tied to a Korean identity." },
  { operator: "OC SENI", iso3: "DOM", fuels: "mixed", collectStatus: "live-tso", loaderKey: "dominicanRepublic", wasteStatus: "unpublished", regionIds: "dominican-republic;dominican-republic-wind", notes: "GetGeneracionReprogramadaJSon has the hourly output of the whole system. The wind and solar output that is lost is only in OC's monthly reports, so the served volume is typed in from the press." },
  { operator: "Noga / IEC", iso3: "ISR", fuels: "solar", collectStatus: "not-collecting", loaderKey: "israel", wasteStatus: "unpublished", regionIds: "israel", notes: "noga-iso.co.il 403 from this IP. Waste unpublished since October 2026." },
  { operator: "NEPCO", iso3: "JOR", fuels: "solar,wind", collectStatus: "not-collecting", loaderKey: "jordan", wasteStatus: "unpublished", regionIds: "jordan", notes: "No hourly dashboard. PDF commentary is not a TSO series." },
  { operator: "Taipower", iso3: "TWN", fuels: "mixed", collectStatus: "not-collecting", loaderKey: "tso-grid-markers", wasteStatus: "unpublished", regionIds: "taiwan", notes: "genary.txt geo-blocked from this IP. Relay from in-region IP required." },
  { operator: "EMA / SP PowerGrid", iso3: "SGP", fuels: "solar", collectStatus: "not-collecting", loaderKey: "", wasteStatus: "unpublished", regionIds: "singapore", notes: "EMA TES / wholesale half-hourly not a public JSON from this IP." },
  { operator: "IEMOP / NGCP", iso3: "PHL", fuels: "solar,wind", collectStatus: "live-tso", loaderKey: "philippines", wasteStatus: "unpublished", regionIds: "philippines-solar;philippines-wind", notes: "WESM RTD SCHED_MW ZIP is public. No available-capacity column. Waste unpublished." },
  { operator: "EVN / NSMO / NLDC", iso3: "VNM", fuels: "solar", collectStatus: "not-collecting", loaderKey: "vietnam", wasteStatus: "unpublished", regionIds: "vietnam", notes: "nldc.evn.vn timed out from this IP. Waste unpublished since October 2026. 365 GWh 2020 is not T2." },
  { operator: "NTDC / NPCC", iso3: "PAK", fuels: "wind,solar", collectStatus: "not-collecting", loaderKey: "published-volumes", wasteStatus: "legacy-unspecified", regionIds: "pakistan-wind;pakistan-solar", notes: "The regulator (NEPRA) publishes the wind farms' missed volume by quarter, and the solar farms' by year." },
  { operator: "PGCB / BPDB", iso3: "BGD", fuels: "solar", collectStatus: "live-tso", loaderKey: "bangladesh", wasteStatus: "unpublished", regionIds: "bangladesh", notes: "PGCB hourly solar generation collected. Waste unpublished. Invented 0.1 TWh dropped." },
  { operator: "PREPA / LUMA / Genera", iso3: "PRI", fuels: "wind,solar", collectStatus: "relay-tso", loaderKey: "puerto-rico", wasteStatus: "unpublished", regionIds: "puerto-rico-wind;puerto-rico-solar", notes: "operationdata.prepa.pr.gov dataSource.js utility-scale PPOA SiteTotal MW. abed NordVPN on 403 → relay CSV. EIA-930 has no PR BA. Waste unpublished. Not T1a. Lake needs ≥24 snapshots before a diurnal is emitted." },
  { operator: "Landsnet", iso3: "ISL", fuels: "hydro", collectStatus: "not-collecting", loaderKey: "", wasteStatus: "unpublished", regionIds: "iceland", notes: "No public Landsnet time series. The served 2.5 TWh/yr of spill is an estimate from Landsvirkjun's 2010 utilisation figure; replace it when a TSO series exists." },
  { operator: "Grid-India / RLDCs", iso3: "IND", fuels: "solar,wind", collectStatus: "relay-tso", loaderKey: "india", wasteStatus: "measured", regionIds: "india-gujarat;india-maharashtra;india-rajasthan;india-grid-india", notes: "Daily report on renewables (DAILY_VRE_REPORT), first table, by state. The emergency table is not read yet; its volumes are in the national totals that others publish." },
  { operator: "SGCC North", iso3: "CHN", fuels: "wind,solar,hydro", collectStatus: "no-public-series", loaderKey: "", wasteStatus: "unpublished", regionIds: "", notes: "No machine-readable dispatch. Provincial Ember×NEA is not this TSO." },
  { operator: "SGCC Central", iso3: "CHN", fuels: "wind,solar,hydro", collectStatus: "no-public-series", loaderKey: "", wasteStatus: "unpublished", regionIds: "", notes: "No machine-readable dispatch." },
  { operator: "SGCC East", iso3: "CHN", fuels: "wind,solar,hydro", collectStatus: "no-public-series", loaderKey: "", wasteStatus: "unpublished", regionIds: "", notes: "No machine-readable dispatch." },
  { operator: "SGCC Northeast", iso3: "CHN", fuels: "wind,solar,hydro", collectStatus: "no-public-series", loaderKey: "", wasteStatus: "unpublished", regionIds: "", notes: "No machine-readable dispatch." },
  { operator: "CSG", iso3: "CHN", fuels: "wind,solar,hydro", collectStatus: "no-public-series", loaderKey: "", wasteStatus: "unpublished", regionIds: "", notes: "No machine-readable dispatch." },
  { operator: "Mengxi", iso3: "CHN", fuels: "wind,solar", collectStatus: "no-public-series", loaderKey: "", wasteStatus: "unpublished", regionIds: "", notes: "No machine-readable dispatch." },
  { operator: "SEC", iso3: "SAU", fuels: "solar", collectStatus: "no-public-series", loaderKey: "tso-grid-markers", wasteStatus: "unpublished", regionIds: "saudi-solar", notes: "Structural dark. 5.2% June audit figure is irradiance, not curtailment. Partnership email." },
  { operator: "EWEC/TRANSCO", iso3: "ARE", fuels: "solar", collectStatus: "no-public-series", loaderKey: "tso-grid-markers", wasteStatus: "unpublished", regionIds: "uae", notes: "Structural dark. Partnership email." },
  { operator: "DEWA", iso3: "ARE", fuels: "solar", collectStatus: "no-public-series", loaderKey: "", wasteStatus: "unpublished", regionIds: "", notes: "Structural dark." },
  { operator: "OETC", iso3: "OMN", fuels: "solar", collectStatus: "no-public-series", loaderKey: "tso-grid-markers", wasteStatus: "unpublished", regionIds: "oman", notes: "Structural dark." },
  { operator: "Kahramaa", iso3: "QAT", fuels: "solar", collectStatus: "no-public-series", loaderKey: "tso-grid-markers", wasteStatus: "unpublished", regionIds: "qatar", notes: "Structural dark." },
  { operator: "MEW Kuwait", iso3: "KWT", fuels: "solar", collectStatus: "no-public-series", loaderKey: "tso-grid-markers", wasteStatus: "unpublished", regionIds: "kuwait", notes: "Structural dark." },
  { operator: "EETC", iso3: "EGY", fuels: "solar,wind", collectStatus: "no-public-series", loaderKey: "tso-grid-markers", wasteStatus: "unpublished", regionIds: "egypt", notes: "Structural dark." },
  { operator: "ONEE", iso3: "MAR", fuels: "solar,wind", collectStatus: "no-public-series", loaderKey: "tso-grid-markers", wasteStatus: "unpublished", regionIds: "morocco", notes: "Structural dark." },
  { operator: "STEG", iso3: "TUN", fuels: "solar,wind", collectStatus: "no-public-series", loaderKey: "", wasteStatus: "unpublished", regionIds: "tunisia", notes: "Structural dark." },
  { operator: "GRTE/Sonelgaz", iso3: "DZA", fuels: "solar", collectStatus: "no-public-series", loaderKey: "", wasteStatus: "unpublished", regionIds: "", notes: "Structural dark." },
  { operator: "SO UPS Siberia/Far East/Kaliningrad", iso3: "RUS", fuels: "hydro,wind", collectStatus: "no-public-series", loaderKey: "", wasteStatus: "unpublished", regionIds: "", notes: "Monthly reports on wind and solar by region, with the hours in which plants were held back and no lost energy. No figure for spilled water. The former figure for European Russia had no source and was dropped on 2026-12-25." },
  { operator: "Ukrenergo", iso3: "UKR", fuels: "wind,solar", collectStatus: "conflict-blocked", loaderKey: "", wasteStatus: "unpublished", regionIds: "ukraine;ukraine-wind", notes: "ENTSO absent post-war. Ember is not Ukrenergo." },
  { operator: "SEV", iso3: "FRO", fuels: "wind,hydro", collectStatus: "not-collecting", loaderKey: "", wasteStatus: "unpublished", regionIds: "faroe-islands-wind;faroe-islands-hydro", notes: "The loss of wind is the Environment Agency's yearly figure. sev.fo realtimemap and elproduction APIs answer 403 to a datacentre IP. Retry from a home IP." },
  { operator: "DPRK", iso3: "PRK", fuels: "hydro", collectStatus: "no-public-series", loaderKey: "", wasteStatus: "unpublished", regionIds: "north-korea", notes: "Dark. Roster row so every grid is honest about darkness." },
];

function classify(id: string, tier: string, provenance: string | undefined): Pick<TsoGridRosterRow, "collectStatus" | "loaderKey" | "wasteStatus" | "notes"> {
  if (EIA_VRE_IDS.has(id)) {
    const base = { collectStatus: "live-tso", loaderKey: "eia-vre-bas" } as const;
    return UNPUBLISHED_WASTE_IDS.has(id)
      ? { ...base, wasteStatus: "unpublished", notes: "EIA-930 generation; BA publishes no curtailment rate." }
      : { ...base, wasteStatus: "legacy-unspecified", notes: "EIA-930 generation × the share turned down in its region of the Western Energy Imbalance Market." };
  }
  if (ENTSO_UNPUBLISHED.has(id)) {
    const loaderKey = id.startsWith("norway") ? "norway" : "entsoe";
    return { collectStatus: "live-tso", loaderKey, wasteStatus: "unpublished", notes: "ENTSO-E A75 generation; waste unpublished." };
  }
  if (CHINA_HYDRO_IDS.has(id)) {
    return { collectStatus: "not-collecting", loaderKey: "chinaHydro", wasteStatus: "unpublished", notes: "Ember's monthly output by province, after the statistics bureau. No operator publishes a series. A spill figure, where there is one, is estimated from the regulator's yearly utilisation of a river." };
  }
  if (FLEET_MARKER_IDS.has(id)) {
    return { collectStatus: "not-collecting", loaderKey: "tso-grid-markers", wasteStatus: "unpublished", notes: "A country's whole fleet of one fuel, with its yearly output. Its operator may publish more; nothing else is read." };
  }
  if (TSO_GRID_MARKER_IDS.has(id)) {
    return { collectStatus: "no-public-series", loaderKey: "tso-grid-markers", wasteStatus: "unpublished", notes: "Grid present; no public ops series wired." };
  }
  if (INDIA_COUNTED.has(id)) {
    return { collectStatus: "relay-tso", loaderKey: "india", wasteStatus: "measured", notes: "Grid-India's daily report, first table: cuts for the limits of the grid in real time, by state. Emergency cuts are not in it." };
  }
  if (INDIA_OUTPUT_ONLY.has(id)) {
    return { collectStatus: "relay-tso", loaderKey: "india", wasteStatus: "unpublished", notes: "CEA's daily output by state. Cuts are only published for the country, or by state for a few months." };
  }
  if (RELAY_TSO.has(id)) {
    const loaderKey = id.startsWith("mexico")
      ? "mexico"
      : id.startsWith("colombia")
        ? "colombia"
        : "puerto-rico";
    return { collectStatus: "relay-tso", loaderKey, wasteStatus: "unpublished", notes: "Relay CSV / geoblocked live path. Waste unpublished unless operator publishes restricciones." };
  }
  if (SPAIN_ISLANDS.has(id)) {
    return { collectStatus: "live-tso", loaderKey: "spainIslandLosses", wasteStatus: "legacy-unspecified", notes: "REE's output by the day, without hours (REData, no token). The waste is REE's own monthly figure of what the islands' grids could not take: the share of the same month in the latest year with a figure for the Canaries, the newest month's count for the Balearics." };
  }
  if (LIVE_UNPUBLISHED_GEN.has(id)) {
    const outputFile = OUTPUT_FILES.find((start) => id.startsWith(start));
    const loaderKey = outputFile
      ? `${outputFile}-output`
      : id.startsWith("philippines")
        ? "philippines"
        : id.startsWith("dominican")
          ? "dominicanRepublic"
          : id.startsWith("quebec")
            ? "quebec"
            : id.startsWith("gb-")
              ? "gb-solar"
              : PERU_IDS.has(id)
                ? "peru-output"
                : EDF_SEI_IDS.has(id)
                  ? "edf-sei"
                  : id;
    return { collectStatus: "live-tso", loaderKey, wasteStatus: "unpublished", notes: "TSO generation collected; waste unpublished." };
  }
  if (id === "paraguay" || /^brazil-.+-hydro$/.test(id)) {
    return { collectStatus: "live-tso", loaderKey: "brazil-hydro", wasteStatus: "measured", notes: "ONS hourly usable hydro spill (energia vertida turbinável) and generation by plant. Itaipu is split equally between Brazil and Paraguay." };
  }
  const measured = MEASURED_WASTE[id];
  if (measured) {
    return { collectStatus: "live-tso", wasteStatus: "measured", ...measured };
  }
  const priceCuts = PRICE_CUTS[id];
  if (priceCuts) {
    return { collectStatus: "live-tso", loaderKey: priceCuts, wasteStatus: "legacy-unspecified", notes: "Day-ahead prices by the hour. The cuts are a published volume, spread over the hours with a low price." };
  }
  if (tier === "live" || tier === "live-domestic-anchored" || tier === "live-neighbour-anchored") {
    return { collectStatus: "live-tso", loaderKey: "", wasteStatus: "legacy-unspecified", notes: "Existing live waste or Path-B generation×rate." };
  }
  if (id === "new-zealand-hydro") {
    return { collectStatus: "not-collecting", loaderKey: "new-zealand-hydro-spill", wasteStatus: "measured", notes: "Energy Link's weekly report: average spill and output on four rivers. A consultancy's figures, not the operator's." };
  }
  if (id === "argentina") {
    return { collectStatus: "relay-tso", loaderKey: "argentina", wasteStatus: "legacy-unspecified", notes: "CAMMESA's output by 5 minutes, from a relay CSV: its feed answers only in Argentina. The loss is a yearly volume, typed in. CAMMESA has it by month in public files (cammesaweb.cammesa.com, Informe Mensual de Generación Renovable Variable)." };
  }
  const reportedIn = REPORTED_VOLUMES[id];
  if (reportedIn) {
    return { collectStatus: "not-collecting", loaderKey: reportedIn, wasteStatus: "legacy-unspecified", notes: "A named report has the volume; it is typed in. No feed." };
  }
  if (tier === "anchored") {
    return { collectStatus: "not-collecting", loaderKey: "statics", wasteStatus: "legacy-unspecified", notes: "T2 annual waste anchor. Not hourly TSO collection." };
  }
  if (provenance === "official-lead") {
    return { collectStatus: "not-collecting", loaderKey: "", wasteStatus: "unpublished", notes: "Authoritative operator exists; live path not producing usable waste." };
  }
  return { collectStatus: "not-collecting", loaderKey: "statics", wasteStatus: "unpublished", notes: "Country/T3 stub — Ember/IRENA is not TSO collection." };
}

export function buildTsoGridRoster(): TsoGridRosterRow[] {
  const fromRegions: TsoGridRosterRow[] = REGIONS.map((r) => {
    const base = classify(r.id, r.tier, r.sourceProvenance);
    // A probe note describes an unwired grid. Once a region is collected
    // (live-tso / relay-tso), the classification wins and the note is stale.
    const collected = base.collectStatus === "live-tso" || base.collectStatus === "relay-tso";
    const c = collected ? base : { ...base, ...PROBE_2026_11_18[r.id] };
    return {
      operator: r.name,
      iso3: r.country,
      fuels: r.kind,
      collectStatus: c.collectStatus,
      loaderKey: c.loaderKey,
      wasteStatus: c.wasteStatus,
      regionIds: r.id,
      notes: c.notes,
    };
  });
  return [...fromRegions, ...EXTRA_OPERATORS];
}

export const TSO_GRID_ROSTER_COLUMNS = [
  "operator",
  "iso3",
  "fuels",
  "collect_status",
  "loader_key",
  "waste_status",
  "region_ids",
  "notes",
] as const;

export function rosterToCsv(rows: TsoGridRosterRow[]): string {
  const header = TSO_GRID_ROSTER_COLUMNS.join(",");
  const body = rows.map((r) =>
    [
      r.operator,
      r.iso3,
      r.fuels,
      r.collectStatus,
      r.loaderKey,
      r.wasteStatus,
      r.regionIds,
      r.notes,
    ].map(csvEscape).join(","),
  );
  return [header, ...body].join("\n") + "\n";
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
  return value;
}
