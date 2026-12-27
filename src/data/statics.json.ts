import type { RegionData } from "../lib/types.js";
import {
  solarProfile,
  hydroSeasonalProfile,
  seasonalScaleFactor,
  HYDRO_SEASONAL_SHARES,
} from "../lib/typical-profiles.js";
import { applyUncertainty } from "../lib/uncertainty.js";
import { coerceLastSuccessAt } from "../lib/freshness.js";
import { REGIONS } from "../lib/regions.js";
import { stampRegionSourceProvenance } from "../lib/source-provenance.js";
import { withYearlyOutput } from "../lib/yearly-output.js";
import { pathToFileURL } from "url";

/**
 * StaticSpec profile kinds. Drives the diurnal-profile builder selected in
 * `buildStaticRegion`. Tier routing is determined by the region's canonical
 * `tier` field in regions.ts (anchored → T2, estimated → T3).
 */
type ProfileKind = "flat" | "solar" | "hydro" | "hydro-seasonal";

export interface StaticSpec {
  annualTWh: number;
  source: string;
  reportDate: string;
  /** Profile shape. Drives both the diurnal-shape generator and (for the
   *  uncertainty engine) the confidenceTier landing — see `applyUncertainty`
   *  in `src/lib/uncertainty.ts::deriveTier` for the static→tier rules.
   *
   *   "flat"            24/7 base load. Used for grid-bottleneck statics
   *                     with no diurnal signature. Routes to
   *                     T2-annual-calibrated (±20%).
   *   "solar"           cos-shape centred on local noon. Requires
   *                     `localSolarPeakUTC`. Routes to T3-modelled (±40%).
   *   "hydro"           flat 24/7 profile (hydro is monthly-seasonal, not
   *                     hourly) but routes to T3-modelled (±40%) because
   *                     the choice of "flat-as-typical" is itself a
   *                     modelling assumption when no curated seasonal-share
   *                     array is available for the basin.
   *   "hydro-seasonal"  monthly share array × flat diurnal. Requires
   *                     `seasonalSharesKey`. Routes to T3-modelled (±40%).
   */
  kind?: ProfileKind;
  /** UTC hour of local solar noon, for "solar" kind: 12 − lon/15, from
   *  the region's longitude, not its clock. `tests/data/solar-noon.test.ts` holds
   *  every solar row to within an hour of it. */
  localSolarPeakUTC?: number;
  /** The wind's part of a "solar" row whose figure is of both fuels, by their output in
   *  the same year. It is spread evenly over the day, and only the rest follows the sun. */
  windShare?: number;
  /** Key into HYDRO_SEASONAL_SHARES for "hydro-seasonal" kind. */
  seasonalSharesKey?: keyof typeof HYDRO_SEASONAL_SHARES;
}

// One yearly figure per region, from a document that counts or estimates the loss.
// See docs/data-source-log.md for per-source notes. A country's capacity or output
// is no such figure: the anchors that rested on one were dropped in 2026, and their
// rows are grid markers without a waste figure (src/lib/tso-grid-markers.ts). Do not
// add another one here.
//
// Shape: "hydro-seasonal" where the season of the spill is known, "flat" or "hydro"
// where no months are given.
export const STATIC_REGIONS: Record<string, StaticSpec> = {
  // NEA: 20.2 TWh spilled on Sichuan's main rivers in 2020, 53% of it on the Dadu. Each part
  // moves with (1 - u) / u, u being NEA's utilisation of the river. Dadu 86.81% (2020) to
  // 92.58% (2025): 10.7 to 5.6 TWh. The rest at the Yalong's 93.54% to 96.90%: 9.5 to 4.4.
  // Checks and range: docs/methodology/china-provinces.md, "Sichuan".
  sichuan: { annualTWh: 10, kind: "hydro-seasonal", seasonalSharesKey: "sichuan", source: "Estimate: about 10 TWh/yr of hydro spill, likely 7 to 13. The energy regulator (NEA) put the spill on Sichuan's main rivers at 20.2 TWh in 2020, the last full-year volume found. Scaled by its later river rates: in 2025 the Dadu left 7.4% of its usable water power unused and the Yalong 3.1%, against 13.2% and 6.5% in 2020. Spread over a typical wet season (NEA's volumes for 2020 and 2021), not measured.", reportDate: "2025" },
  // Landsvirkjun, which runs most of Iceland's hydro, puts the runoff it uses at 84%
  // with a production capacity of 13 TWh/yr: 13 × 16/84 ≈ 2.5 TWh/yr passes its
  // stations unused. As a check, Heimildin (31 March 2022) reports up to about 1.3
  // TWh passing Kárahnjúkar alone in a normal year, and 1.6 in 2021. The 5.3 TWh/yr
  // served until 2026-12-24 was 0.6 GW of "stranded" output running all year
  // (2026-04-22 plan), not a spill figure.
  iceland: { annualTWh: 2.5, kind: "hydro-seasonal", seasonalSharesKey: "iceland", source: "Landsvirkjun, CES conference 2010: 84% of the runoff is used at a production capacity of 13 TWh/yr, so about 2.5 TWh/yr passes its stations unused. No operator publishes a spill series; spread over a typical melt season, peaking May-Aug", reportDate: "2010" },
  // Hawaiian Electric's curtailment workbook has one figure per island and year,
  // read on 2026-05-09. It replaced 0.08, 0.04 and 0.05 TWh, which were guesses.
  // Wind farms made 293, 223 and 151 GWh in 2024 on Oahu, in Maui County and on Hawaii Island, and large solar
  // plants 516, 65 and 65 (Hawaiian Electric, report on the renewable portfolio standard for 2024).
  "hawaii-oahu":   { annualTWh: 0.0252, kind: "solar", localSolarPeakUTC: 22.5, windShare: 0.36, source: "Hawaiian Electric, curtailment workbook: 25.2 GWh of curtailable renewables not used on Oahu in 2024. It has no split, so 36% count as wind, as in the output of that year", reportDate: "2024" },
  "hawaii-maui":   { annualTWh: 0.0364, kind: "solar", localSolarPeakUTC: 22.5, windShare: 0.77, source: "Hawaiian Electric, curtailment workbook: 36.4 GWh of curtailable renewables not used on Maui in 2024. It has no split, so 77% count as wind, as in the output of that year", reportDate: "2024" },
  "hawaii-island": { annualTWh: 0.0019, kind: "solar", localSolarPeakUTC: 22.5, windShare: 0.70, source: "Hawaiian Electric, curtailment workbook: 1.9 GWh of curtailable renewables not used on Hawaii Island in 2024. It has no split, so 70% count as wind, as in the output of that year", reportDate: "2024" },
  // Kariba South is Zimbabwe's only large hydro station. The 0.3 TWh/yr served until
  // 2026-12-25 had no source, and the lake is far too low to spill.
  zimbabwe: { annualTWh: 0, kind: "hydro", source: "Zambezi River Authority, daily table: no water spilled at Lake Kariba, which was 27% full on 6 December 2026", reportDate: "2026-12-06" },
  "kenya-wind": { annualTWh: 0.01158, kind: "flat", source: "EPRA, Energy and Petroleum Statistics Report 2026: 11.58 GWh of wind curtailed in the year to June 2026, when plants reached the yearly energy in their contracts. No months are given, so it is spread evenly", reportDate: "2026-06" },
  "italy-hydro": { annualTWh: 0.052, kind: "hydro", source: "ARERA, report 301/2026: 52 GWh of run-of-river output turned down by Terna in 2025, 48 of them because the grid had too much power. No months are given, so it is spread evenly", reportDate: "2025" },
  // Salto Grande's commission (CTM) gives the usable energy that went over the dam's
  // spillway in each year's report: 437 GWh in 2017, 132 in 2019, 7 in 2020, about
  // 230 in 2022 and about 1,200 in 2024. The mean, 401, is halved between the two
  // countries that own the dam. The reports of 2018 and 2023 could not be read.
  "uruguay-hydro": { annualTWh: 0.2006, kind: "hydro", source: "Salto Grande's commission (CTM), yearly reports: usable water spilled, 437 GWh in 2017, 132 in 2019, 7 in 2020, 230 in 2022 and 1,200 in 2024. This is half of their mean, 401 GWh a year, spread evenly: no months are given after 2017", reportDate: "2024" },
  "argentina-hydro": { annualTWh: 0.2006, kind: "hydro", source: "Salto Grande's commission (CTM), yearly reports: usable water spilled, 437 GWh in 2017, 132 in 2019, 7 in 2020, 230 in 2022 and 1,200 in 2024. This is half of their mean, 401 GWh a year, spread evenly: no months are given after 2017", reportDate: "2024" },
  // Broker & Trader Energy Chile counts 6,205 GWh of solar, wind and hydro cuts in 2025. The
  // operator's workbooks have 4,405 of solar and 1,620 of wind, which leaves 180 for hydro.
  // The workbooks' own hydro sheet is not read yet. The 0.8 TWh/yr served until December 2026
  // was credited to the operator's report for 2024, but no such figure was found.
  "atacama-hydro": { annualTWh: 0.18, kind: "hydro", source: "Estimate from two counts of 2025: solar, wind and hydro plants lost 6,205 GWh (Broker & Trader Energy Chile), of which 4,405 were solar and 1,620 wind (the operator's workbooks, CEN). That leaves about 180 GWh for hydro, which can be off by half. No months are given, so it is spread evenly", reportDate: "2025" },
  // The only months named are May to July. The 0.2 TWh/yr of wind, solar and hydro served
  // until December 2026 came from IRENA's capacity statistics.
  georgia: { annualTWh: 0.5, kind: "hydro-seasonal", seasonalSharesKey: "georgia", source: "Galt & Taggart, 20 October 2026: about 0.5 TWh of hydro output not made from May to July 2026, for lack of demand. It is spread evenly over the three months", reportDate: "2026-10-20" },
  // The count is from the operator's quarterly tables of spilled energy for 2023, which were
  // not found again in December 2026. Its daily report for 1 May 2023 has 103 MWh at nine
  // plants (https://cnd.enee.hn/wp-content/uploads/informes/RLGRV_01052023.pdf).
  // Wind made 0.69 TWh in 2023 and solar 1.09 (Ember).
  honduras: { annualTWh: 0.20187, kind: "solar", localSolarPeakUTC: 17.7, windShare: 0.39, source: "The grid operator's quarterly reports (ODS): 201.87 GWh of wind and solar output limited in 2023. The reports were not found again in December 2026, so the figure is unchecked. It has no split, so 39% count as wind, as in the output of that year", reportDate: "2023" },
  // An audit of the fiscal year 2018-19, when Nepal had under a third of today's hydro capacity.
  // The utility says that the loss falls in the monsoon. The 0.5 TWh/yr served until December
  // 2026 was credited to the World Bank's Nepal Development Update 2024, and neither of its two
  // editions of that year has it.
  nepal: { annualTWh: 0.09561, kind: "hydro-seasonal", seasonalSharesKey: "nepal", source: "Nepal's Auditor General: 95.61 GWh from 18 private hydro plants not delivered in the fiscal year 2018-19, for want of power lines. The only official count found, and low for today: hydro capacity has more than tripled since. Spread over a typical monsoon season", reportDate: "2020-07" },
  // The agency's figure is for 2023. In 2024 the utility took in 153 GWh of wind power, which it
  // puts at 68% of what there was: 72 GWh again. No count for a later year was found.
  "faroe-islands-wind": { annualTWh: 0.072, kind: "flat", source: "Faroese Environment Agency: about 72 GWh of wind power not used in 2023, because the grid could not take it. The utility's share for 2024 gives the same volume. No months are given, so it is spread evenly", reportDate: "2023" },
  // The report does not say why the wind farms made less. It names limits of the grid, above all
  // on Sal. In 2017 the utility took 75% of what they could have made, and 54% on Sal (Island
  // Studies Journal 14(1), 2019, p. 46). The turbines were ready 97% of the time in 2024.
  "cabo-verde-wind": { annualTWh: 0.02714, kind: "flat", source: "Cabeólica, yearly report 2025: its wind farms had 116.3 GWh available and made 89.2. The 27.1 GWh between them are counted as lost: a study of 2019 put such a gap in 2017 down to wind power that the islands' grids did not take. No months are given, so it is spread evenly", reportDate: "2025" },
  // Table 6.1 (p. 46) has the mean power held back and delivered, from 2014 to 2019: 3.7, 2.6,
  // 2.7, 1.7, 2.5 and 2.2 MW held back, and 7.8 delivered in 2019. NESO's file of cuts has none
  // of it, because the network's own control stops these turbines, not the national operator.
  "orkney-wind": { annualTWh: 0.0193, kind: "flat", source: "Heat Smart Orkney, final report: the grid's automatic control held 2.2 MW back on average from 23 wind turbines in 2019, while they delivered 7.8. No later year and no hours were found, so it is spread evenly", reportDate: "2019" },
  // Wind farms on the distribution grid are in the row for Cyprus (cyprus-curtailment.json.ts).
  "cyprus-wind": { annualTWh: 0.0095, kind: "flat", source: "CyprusGrid, a private platform that analyses the market: wind farms on the transmission grid lost 9.5 GWh in 2025. No count by the grid operator was found. No months are given, so it is spread evenly", reportDate: "2025" },
  "new-caledonia": { annualTWh: 0.016, kind: "solar", localSolarPeakUTC: 1.0, source: "Enercal, report 2024-2025: 16 GWh of solar output made and not used in the year to June 2025. No months are given, and the hours follow a typical solar day", reportDate: "2025-06" },
  // The regulator's Performance Evaluation Report prints 18.4 GWh for the same ten farms, 15.2 of it
  // for one farm of 18 MW at a fiftieth of the others' price. That is taken as a misprint.
  "pakistan-solar": { annualTWh: 0.0039, kind: "solar", localSolarPeakUTC: 7.2, source: "NEPRA, Pakistan's regulator, State of Industry Report 2025, as charted by Renewables First: 3.9 GWh that ten solar farms could not deliver in the year to June 2025, because the grid did not take it. They delivered 1,186 (its Performance Evaluation Report). Rooftops are not in it. No months are given, and the hours follow a typical solar day", reportDate: "2025-06" },
  // V. V. Elistratov and V. A. Antonov, SOK 9/2025, pp. 76-79. They also put the output since January
  // 2023 at 17.6% below plan, which would be a larger loss, so this is the lower reading. The hours are
  // those of the central control system; dispatchers held the farm back in 57 more.
  "russia-murmansk-wind": { annualTWh: 0.078, kind: "flat", source: "Estimate: 78 GWh a year. A study at St Petersburg's Polytechnic University (September 2025) finds that the Kola wind farm would have made 17.6% more without the limits of the power lines to Karelia, and the system operator (SO UPS) counts 442.7 GWh for 2025. Its control system held the farm back in 2,248 hours of that year. No months are given, so it is spread evenly", reportDate: "2025" },
  // Candidates without a row of their own, for research checks only (includeCandidates).
  moldova: { annualTWh: 0.05, kind: "solar", localSolarPeakUTC: 9.0, source: "IRENA Moldova 2024 (Moldelectrica); solar+gas; ENTSO-E continental sync 2022)", reportDate: "2024" },
  croatia: { annualTWh: 0.1, kind: "solar", localSolarPeakUTC: 9.0, source: "IRENA Croatia 2024 (HOPS); solar+wind+hydro; HOPS publishes monthly wind PDF reports, not machine-readable A75; ENTSO-E A75 verification pending)", reportDate: "2024" },
  slovakia: { annualTWh: 0.1, kind: "solar", localSolarPeakUTC: 8.0, source: "IRENA Slovakia 2024 (SEPS); solar+wind; SEPS dashboard has generation data but no published curtailment rate; ENTSO-E A75 verification pending)", reportDate: "2024" },
  slovenia: { annualTWh: 0.05, kind: "solar", localSolarPeakUTC: 8.0, source: "IRENA Slovenia 2024 (ELES); solar+hydro+wind; ELES publishes generation data but no published curtailment rate; ENTSO-E A75 verification pending)", reportDate: "2024" },
};

/** Pure builder: spec in, RegionData out. Exported for tests. */
export function buildStaticRegion(id: string, spec: StaticSpec, now: Date = new Date()): RegionData {
  let profile: number[];
  let scaledTotalTWh = spec.annualTWh * (30 / 365);
  let annualWasteTWh: number | undefined;
  let bothFuels: Pick<RegionData, "fuelShare" | "fuelProfiles"> | undefined;
  let sourceNote = spec.source;
  const flatGW = (spec.annualTWh * 1000) / 8760;

  if (spec.kind === "solar" && spec.localSolarPeakUTC != null) {
    const windShare = spec.windShare ?? 0;
    const solar = solarProfile(spec.localSolarPeakUTC, spec.annualTWh * (1 - windShare));
    const wind = Array<number>(24).fill(flatGW * windShare);
    profile = solar.map((gw, hour) => gw + wind[hour]);
    if (windShare > 0) bothFuels = { fuelShare: { solar: 1 - windShare, wind: windShare }, fuelProfiles: { solar, wind } };
  } else if (spec.kind === "hydro-seasonal" && spec.seasonalSharesKey) {
    const shares = HYDRO_SEASONAL_SHARES[spec.seasonalSharesKey];
    profile = hydroSeasonalProfile(spec.annualTWh, shares, now);
    const factor = seasonalScaleFactor(shares, now);
    scaledTotalTWh = spec.annualTWh * (30 / 365) * factor;
    annualWasteTWh = spec.annualTWh;
    sourceNote = `${spec.source} — current 30-day seasonal factor ${factor.toFixed(2)}×`;
  } else {
    // "flat" and "hydro" both emit a flat 24/7 profile here. The tier
    // is determined by the region's canonical tier in regions.ts (anchored →
    // T2, estimated → T3), not the profile shape.
    profile = Array(24).fill(flatGW);
  }
  const base: RegionData = {
    regionId: id,
    profile,
    latestProfile: null,
    totalTWh: scaledTotalTWh,
    ...(annualWasteTWh !== undefined && { annualWasteTWh }),
    peakGW: Math.max(...profile),
    lastUpdated: spec.reportDate,
    lastSuccessAt: coerceLastSuccessAt(spec.reportDate),
    sourceNote,
    ...bothFuels,
  };
  const region = REGIONS.find((r) => r.id === id);
  const regionTier = region?.tier ?? "estimated";
  const profileKind = spec.kind === "hydro" || bothFuels ? "mixed" : (spec.kind ?? "flat");
  return withYearlyOutput(stampRegionSourceProvenance(
    applyUncertainty(
      base,
      { regionTier, profileKind },
    ),
  ));
}

const CANONICAL_REGION_IDS = new Set(REGIONS.map((region) => region.id));

interface BuildAllStaticsOptions {
  /** Include non-canonical audit candidates for research checks, not dashboard output. */
  includeCandidates?: boolean;
}

/** Build the static-region map emitted to the dashboard by default. */
export function buildAllStatics(options: BuildAllStaticsOptions = {}): Record<string, RegionData> {
  const out: Record<string, RegionData> = {};
  for (const [id, spec] of Object.entries(STATIC_REGIONS)) {
    if (!options.includeCandidates && !CANONICAL_REGION_IDS.has(id)) continue;
    out[id] = buildStaticRegion(id, spec);
  }
  return out;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const data = buildAllStatics();
  process.stdout.write(JSON.stringify(data));
}
