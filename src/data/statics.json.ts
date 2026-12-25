import type { RegionData } from "../lib/types.js";
import {
  solarProfile,
  windProfile,
  hydroSeasonalProfile,
  seasonalScaleFactor,
  HYDRO_SEASONAL_SHARES,
} from "../lib/typical-profiles.js";
import { applyUncertainty } from "../lib/uncertainty.js";
import { coerceLastSuccessAt } from "../lib/freshness.js";
import { REGIONS } from "../lib/regions.js";
import { stampRegionSourceProvenance } from "../lib/source-provenance.js";
import { pathToFileURL } from "url";

/**
 * StaticSpec profile kinds. Drives the diurnal-profile builder selected in
 * `buildStaticRegion`. Tier routing is determined by the region's canonical
 * `tier` field in regions.ts (anchored → T2, estimated → T3).
 */
type ProfileKind = "flat" | "solar" | "wind" | "hydro" | "mixed" | "hydro-seasonal";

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
   *   "wind"            weak diurnal shape (overnight bias). Requires
   *                     `localSolarPeakUTC` to set the trough/peak phase.
   *                     Routes to T3-modelled (±40%).
   *   "hydro"           flat 24/7 profile (hydro is monthly-seasonal, not
   *                     hourly) but routes to T3-modelled (±40%) because
   *                     the choice of "flat-as-typical" is itself a
   *                     modelling assumption when no curated seasonal-share
   *                     array is available for the basin.
   *   "mixed"           flat 24/7 profile when fuel mix is genuinely
   *                     indeterminate; `buildTypicalMixedRegion` is reserved
   *                     for the fuel-share-known case. Routes to T3-modelled
   *                     (±40%).
   *   "hydro-seasonal"  monthly share array × flat diurnal. Requires
   *                     `seasonalSharesKey`. Routes to T3-modelled (±40%).
   */
  kind?: ProfileKind;
  /** UTC hour of local solar noon, for "solar" or "wind" kind: 12 − lon/15, from
   *  the region's longitude, not its clock. `tests/data/solar-noon.test.ts` holds
   *  every solar row to within an hour of it. */
  localSolarPeakUTC?: number;
  /** Key into HYDRO_SEASONAL_SHARES for "hydro-seasonal" kind. */
  seasonalSharesKey?: keyof typeof HYDRO_SEASONAL_SHARES;
}

// Values sourced from research/energy_arithmetic.md in the book project.
// See docs/data-source-log.md for per-source notes.
//
// Shape choice per region:
// - Hydro and geothermal (Sichuan, Iceland) stay flat - their waste is
//   monthly-seasonal (wet-season reservoir spill) rather than diurnal.
// - Solar curtailment regions without a public hourly feed (Xinjiang) use a
//   typical-shape profile centred on local solar noon, scaled to the
//   published annual total. See docs/known-limitations.md for labelling.
export const STATIC_REGIONS: Record<string, StaticSpec> = {
  // NEA: 20.2 TWh spilled on Sichuan's main rivers in 2020, 53% of it on the Dadu. Each part
  // moves with (1 - u) / u, u being NEA's utilisation of the river. Dadu 86.81% (2020) to
  // 92.58% (2025): 10.7 to 5.6 TWh. The rest at the Yalong's 93.54% to 96.90%: 9.5 to 4.4.
  // Checks and range: docs/methodology/china-provinces.md, "Sichuan".
  sichuan: { annualTWh: 10, kind: "hydro-seasonal", seasonalSharesKey: "sichuan", source: "Estimate: about 10 TWh/yr of hydro spill, likely 7 to 13. The energy regulator (NEA) put the spill on Sichuan's main rivers at 20.2 TWh in 2020, the last full-year volume found. Scaled by its later river rates: in 2025 the Dadu left 7.4% of its usable water power unused and the Yalong 3.1%, against 13.2% and 6.5% in 2020. Spread over a typical wet season (NEA's volumes for 2020 and 2021), not measured.", reportDate: "2025" },
  // xinjiang moved to src/data/xinjiang.json.ts (fuel-split: wind + solar, 2026-06-16)
  // china-hebei moved to src/data/china-hebei.json.ts (fuel-split: wind + solar, 2026-06-16)
  // china-heilongjiang moved to src/data/china-heilongjiang.json.ts (fuel-split: wind + solar, 2026-06-16)
  // china-jilin moved to src/data/china-jilin.json.ts (fuel-split: wind + solar, 2026-06-16)
  // Landsvirkjun, which runs most of Iceland's hydro, puts the runoff it uses at 84%
  // with a production capacity of 13 TWh/yr: 13 × 16/84 ≈ 2.5 TWh/yr passes its
  // stations unused. As a check, Heimildin (31 March 2022) reports up to about 1.3
  // TWh passing Kárahnjúkar alone in a normal year, and 1.6 in 2021. The 5.3 TWh/yr
  // served until 2026-12-24 was 0.6 GW of "stranded" output running all year
  // (2026-04-22 plan), not a spill figure.
  iceland: { annualTWh: 2.5, kind: "hydro-seasonal", seasonalSharesKey: "iceland", source: "Landsvirkjun, CES conference 2010: 84% of the runoff is used at a production capacity of 13 TWh/yr, so about 2.5 TWh/yr passes its stations unused. No operator publishes a spill series; spread over a typical melt season, peaking May-Aug", reportDate: "2010" },
  // norway-no5 reverted live→estimated 2026-06-07: Statnett does not publish
  // per-zone A75 data for the NO5 bidding zone (all psrTypes return code 999
  // going back 12+ months). 0.11 TWh/yr from existing synthetic snapshot
  // (2.5% rate × NO1-scaled profile); Iceland seasonal shares are the best
  // available Nordic spring-snowmelt proxy.
  "norway-no5": { annualTWh: 0.11, kind: "hydro-seasonal", seasonalSharesKey: "iceland", source: "Statnett/NVE 2024 (NO5 Bergen/West reservoir hydro; spring-spill curtailment only; ENTSO-E A75 not submitted for this bidding zone; 0.11 TWh/yr anchored to existing synthetic profile; Iceland hydro-seasonal shares as Nordic snowmelt proxy)", reportDate: "2024" },
  // Colombia: promoted to T1b-CSV loader (src/data/colombia.json.ts).
  // The loader reads the committed daily XM API CSV (Britta relay) and
  // computes a trailing-365-day annualised TWh figure. Removed from statics
  // 2026-04-30; the entry in regionData in index.md takes precedence via
  // object spread order (explicit `colombia` key before `...statics`).
  // colombia: SUPERSEDED BY LOADER — do not add back here.
  // Ukraine: ENTSO-E Ukrenergo returns empty A75 data post-2022 synchronisation.
  // Solar-dominant fallback at 1.2 TWh/yr; Ukrainian renewables are ~60% solar
  // (southern steppes: Nikopol, Zaporizhzhia, Kherson), ~40% wind (southern coast).
  // Anchor sourced from Ember Ukraine 2024 report (pre-war capacity adjusted for
  // infrastructure damage, 1.1-1.4 TWh/yr curtailment plausible).
  ukraine: { annualTWh: 0.7, kind: "solar", localSolarPeakUTC: 9, source: "Ember Ukraine 2024 (ENTSO-E Ukrenergo data absent post-war; solar 60% of ~1.2 TWh/yr total curtailment → 0.7 TWh/yr; wind is the ukraine-wind region, waste unpublished)", reportDate: "2024" },
  // Hawaiian Electric's curtailment workbook has one figure per island and year,
  // read on 2026-05-09. It replaced 0.08, 0.04 and 0.05 TWh, which were guesses.
  "hawaii-oahu":   { annualTWh: 0.0252, kind: "solar", localSolarPeakUTC: 22.5, source: "Hawaiian Electric, curtailment workbook: 25.2 GWh of curtailable renewables not used on Oahu in 2024", reportDate: "2024" },
  "hawaii-maui":   { annualTWh: 0.0364, kind: "solar", localSolarPeakUTC: 22.5, source: "Hawaiian Electric, curtailment workbook: 36.4 GWh of curtailable renewables not used on Maui in 2024", reportDate: "2024" },
  "hawaii-island": { annualTWh: 0.0019, kind: "solar", localSolarPeakUTC: 22.5, source: "Hawaiian Electric, curtailment workbook: 1.9 GWh of curtailable renewables not used on Hawaii Island in 2024", reportDate: "2024" },
  // Austria — APG acknowledges renewable curtailment in 2024 but no public
  // annual TWh. Provisional 0.5 TWh/yr tuned to APG's redispatch narrative;
  // upgrade path is an ENTSO-E A75 extraction pass.
  // Russia Murmansk — SO UPS published monthly dispatch-limit events for
  // Kola Peninsula wind plants in 2024 (84 MW Sep, 77 MW Nov). Annual
  // energy not tabulated; estimated ~0.07 TWh/yr assuming ~80 MW limit
  // × several hundred hours across multiple months.
  "russia-murmansk-wind": { annualTWh: 0.07, kind: "flat", source: "SO UPS 2024 monthly DPM VIE reports (Kola Peninsula wind limits, est. ~0.07 TWh/yr from 84 MW Sep / 77 MW Nov limit events)", reportDate: "2024" },
  // Phase-2.7 Pattern-D Latin-America bulk-add (2026-04-27).
  // Sixteen Caribbean + Central American + small South American grids tagged
  // `recommended_action: introduce-as-T3` in the audit at
  // `data/coverage-audit/2026-04-26-latin-america.csv`. Each row carries a
  // sub-1 TWh anchor sourced from IRENA Country Statistics 2024, Ember 2024,
  // GGFR 2024-25, or named operator annual reports. Profile shape defaults
  // to `solar` for the tropical solar-build-out grids, with explicit
  // exceptions for hydro-dominated rows (Costa Rica, Ecuador) and the Cuba
  // post-Hurricane-Ian mixed anchor.
  // guatemala → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  // el-salvador → src/data/el-salvador.json.ts (2026-11-18: UT hourly generation; the 0.2 TWh/yr IRENA-derived static dropped, waste unpublished)
  // nicaragua → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  "costa-rica": { annualTWh: 0.3, kind: "mixed", source: "IRENA Costa Rica 2024 (98% renewable; hydro spill documented but not anchored to hourly feed; CENCE inside ICE publishes server-rendered IBM WebSphere portal; provisional 0.3 TWh/yr Pattern-D static, hydro-dominant flat profile)", reportDate: "2024" },
  panama: { annualTWh: 0.2, kind: "solar", localSolarPeakUTC: 17.0, source: "Secretaria Nacional de Energia 2024 (solar+wind ~10% of mix; ETESA/CND publish Informe de Operacion daily as PDF; provisional 0.2 TWh/yr Pattern-D static)", reportDate: "2024" },
  // guatemala-siepac → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  cuba: { annualTWh: 0.1, kind: "mixed", source: "Cuba UNE 2022-24 grid restoration + Ember Cuba Electricity Review 2024 (provisional 0.1 TWh/yr reflects post-Hurricane-Ian grid stress, not normal operation; mixed-fuel flat profile; Pattern-D static — do not over-claim a steady-state anchor)", reportDate: "2024" },
  jamaica: { annualTWh: 0.003, kind: "solar", localSolarPeakUTC: 17.0, source: "IEA / IDB 2024 (Wigton wind + Content solar; JPS vertically integrated; ~1–3 GWh/yr solar curtailment, low confidence; previous 0.2 TWh anchor was implausible at ~40% curtailment rate for small island; Wave-5 revised 2026-04-30)", reportDate: "2025" },
  // barbados → tso-grid-markers.json.ts (2026-12-24: anchor at 50% of national solar generation with no curtailment figure cited; waste unpublished)
  // bolivia → src/data/bolivia.json.ts (2026-11-18: CNDC 15-minute generation; the 0.1 TWh/yr IRENA-derived static dropped, waste unpublished)
  ecuador: { annualTWh: 0.05, kind: "mixed", source: "IRENA Ecuador 2024 (hydro-dominated grid; CENACE Ecuador publishes Informe Anual + monthly Informe de Operacion as PDF; provisional 0.05 TWh/yr Pattern-D static at inclusion threshold; hydro-dominant flat profile)", reportDate: "2024" },
  // french-guiana → edf-sei.json.ts (2026-11-18: EDF SEI real-time generation; waste unpublished, 0.05 TWh/yr placeholder dropped)
  // Phase-2.7 Pattern-D — Africa bulk-add (2026-04-27).
  // Source: data/coverage-audit/2026-04-26-africa.csv `introduce-as-T3` subset.
  // 32 audit rows; 6 sub-0.05 TWh rows skipped (Burundi 0.01, Gambia 0.02,
  // Lesotho 0.02, Liberia 0.02, Seychelles 0.01, Sierra Leone 0.02). Net 26
  // landed; aggregate ~11.7 TWh anchor.
  // Anchors: IRENA Country Statistics 2024, Ember country reports. All
  // ±40% T3-modelled (or T3 via flat-as-typical for hydro/mixed) per the
  // Pattern-D dispatch §3.
  // algeria → tso-grid-markers.json.ts (2026-12-24: anchor at 40% of national solar generation with no curtailment figure cited; waste unpublished)
  // angola → tso-grid-markers.json.ts (2026-12-24: anchor at 45% of national solar generation with no curtailment figure cited; waste unpublished)
  // benin → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  // botswana → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  // burkina-faso → tso-grid-markers.json.ts (2026-12-24: anchor at 91% of national solar generation with no curtailment figure cited; waste unpublished)
  // cabo-verde → tso-grid-markers.json.ts (2026-12-24: anchor at 63% of national solar generation with no curtailment figure cited; waste unpublished)
  cameroon: { annualTWh: 0.1, kind: "hydro", source: "IRENA Cameroon 2024 (ENEO/SONATREL; mostly hydro; no dispatch portal)", reportDate: "2024" },
  "congo-drc": { annualTWh: 0.5, kind: "hydro", source: "IRENA DRC 2024 (SNEL; Inga hydro complex ~2.5 GW; SAPP member)", reportDate: "2024" },
  // cote-divoire → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  // eswatini → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  gabon: { annualTWh: 0.05, kind: "hydro", source: "IRENA Gabon 2024 (SEEG; hydro+gas; oil-flaring relevant via GGFR)", reportDate: "2024" },
  // ghana → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  madagascar: { annualTWh: 0.05, kind: "hydro", source: "IRENA Madagascar 2024 (JIRAMA; hydro+thermal; small isolated grids)", reportDate: "2024" },
  malawi: { annualTWh: 0.05, kind: "hydro", source: "IRENA Malawi 2024 (ESCOM/EGENCO; Shire hydro cascade + Salima PV 60 MW; SAPP member)", reportDate: "2024" },
  // mauritania → tso-grid-markers.json.ts (2026-12-24: anchor at 100% of national wind generation with no curtailment figure cited; waste unpublished)
  // mauritius → tso-grid-markers.json.ts (2026-12-24: anchor at 29% of national solar generation with no curtailment figure cited; waste unpublished)
  mozambique: { annualTWh: 0.3, kind: "hydro", source: "IRENA Mozambique 2024 (EDM; Cahora Bassa hydro exports to Eskom via SAPP; growing solar)", reportDate: "2024" },
  // nigeria → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  rwanda: { annualTWh: 0.05, kind: "mixed", source: "IRENA Rwanda 2024 (REG/EUCL; methane-from-Lake-Kivu + hydro+solar)", reportDate: "2024" },
  // senegal → tso-grid-markers.json.ts (2026-12-24: anchor at 44% of national solar generation with no curtailment figure cited; waste unpublished)
  tanzania: { annualTWh: 0.5, kind: "hydro", source: "IRENA Tanzania 2024 + Julius Nyerere HPP commissioning (TANESCO; JNHPP 2.1 GW commissioning 2024-25; gas+hydro)", reportDate: "2024" },
  // togo → tso-grid-markers.json.ts (2026-12-24: anchor at 38% of national solar generation with no curtailment figure cited; waste unpublished)
  // tunisia → tso-grid-markers.json.ts (2026-12-24: anchor at 71% of national solar generation with no curtailment figure cited; waste unpublished)
  uganda: { annualTWh: 0.2, kind: "hydro", source: "ERA Annual Performance 2024 (UETCL TSO + UEDCL distribution; Karuma+Isimba hydro)", reportDate: "2024" },
  // zambia → tso-grid-markers.json.ts (2026-12-25: no spill at Lake Kariba, and none published for the dams on the Kafue; waste unpublished)
  // Kariba South is Zimbabwe's only large hydro station. The 0.3 TWh/yr served until
  // 2026-12-25 had no source, and the lake is far too low to spill.
  zimbabwe: { annualTWh: 0, kind: "hydro", source: "Zambezi River Authority, daily table: no water spilled at Lake Kariba, which was 27% full on 6 December 2026", reportDate: "2026-12-06" },
  "kenya-wind": { annualTWh: 0.01158, kind: "flat", source: "EPRA, Energy and Petroleum Statistics Report 2026: 11.58 GWh of wind curtailed in the year to June 2026, when plants reached the yearly energy in their contracts. No months are given, so it is spread evenly", reportDate: "2026-06" },
  // PR #bulk-coverage (2026-04-28): 68 countries added to close global gap.
  // --- AMERICAS (8 new) ---
  // TVA: Tennessee Valley Authority, SE United States. CST/EST straddle →
  // localSolarPeakUTC 17.5 (average of UTC-6 and UTC-5). Flagged for
  // Pattern-A promotion when TVA JSON-API curtailment series is wired.
  // bahamas → tso-grid-markers.json.ts (2026-12-24: anchor at 50% of national solar generation with no curtailment figure cited; waste unpublished)
  belize: { annualTWh: 0.02, kind: "hydro", source: "IRENA Belize 2024 (BEL); Herrera hydroelectric + Belize oil + solar", reportDate: "2024" },
  // colombia: promoted to canonical T3-static hydro-seasonal at line 103
  // via Gemini-3.1 research wave 1 (2026-04-29). The old IRENA-based 0.8 TWh
  // bulk-coverage candidate was replaced by the XM-vertimientos-based 2.0
  // TWh anchor with proper bimodal hydro-seasonal shape.
  dominica: { annualTWh: 0.01, kind: "solar", localSolarPeakUTC: 16.1, source: "IRENA Dominica 2024 (DOMLEC; hydro+solar+geothermal)", reportDate: "2024" },
  grenada: { annualTWh: 0.01, kind: "solar", localSolarPeakUTC: 16.1, source: "GRENLEC solar+oil; IRENA Grenada 2024", reportDate: "2024" },
  // Phase 4-C: Caribbean microstates (near bahamas / dominica / grenada)
  "antigua-and-barbuda": { annualTWh: 0.005, kind: "solar", localSolarPeakUTC: 16.1, source: "IRENA RCS 2025 / APUA (~10 MW PV + diesel; island grid)", reportDate: "2024" },
  // st-kitts-and-nevis → tso-grid-markers.json.ts (2026-12-24: anchor at 50% of national solar generation with no curtailment figure cited; waste unpublished)
  // st-lucia → tso-grid-markers.json.ts (2026-12-24: anchor at 50% of national solar generation with no curtailment figure cited; waste unpublished)
  "st-vincent": { annualTWh: 0.005, kind: "solar", localSolarPeakUTC: 16.1, source: "IRENA RCS 2025 / VINLEC (~3 MW PV + hydro + diesel)", reportDate: "2024" },
  haiti: { annualTWh: 0.05, kind: "solar", localSolarPeakUTC: 16.8, source: "IRENA Haiti 2024 (EDH); severe load-shed; solar+hydro; small grid)", reportDate: "2024" },
  // venezuela → tso-grid-markers.json.ts (2026-09-29: anchor at or above national wind generation; waste unpublished)
  "italy-hydro": { annualTWh: 0.052, kind: "hydro", source: "ARERA, report 301/2026: 52 GWh of run-of-river output turned down by Terna in 2025, 48 of them because the grid had too much power. No months are given, so it is spread evenly", reportDate: "2025" },
  // Salto Grande's commission (CTM) gives the usable energy that went over the dam's
  // spillway in each year's report: 437 GWh in 2017, 132 in 2019, 7 in 2020, about
  // 230 in 2022 and about 1,200 in 2024. The mean, 401, is halved between the two
  // countries that own the dam. The reports of 2018 and 2023 could not be read.
  "uruguay-hydro": { annualTWh: 0.2006, kind: "hydro", source: "Salto Grande's commission (CTM), yearly reports: usable water spilled, 437 GWh in 2017, 132 in 2019, 7 in 2020, 230 in 2022 and 1,200 in 2024. This is half of their mean, 401 GWh a year, spread evenly: no months are given after 2017", reportDate: "2024" },
  "argentina-hydro": { annualTWh: 0.2006, kind: "hydro", source: "Salto Grande's commission (CTM), yearly reports: usable water spilled, 437 GWh in 2017, 132 in 2019, 7 in 2020, 230 in 2022 and 1,200 in 2024. This is half of their mean, 401 GWh a year, spread evenly: no months are given after 2017", reportDate: "2024" },
  // --- EUROPE (9 new) ---
  andorra: { annualTWh: 0.01, kind: "hydro", source: "IRENA Andorra 2024 (FEDA); hydro+pumped storage; small high-altitude grid)", reportDate: "2024" },
  liechtenstein: { annualTWh: 0.01, kind: "hydro", source: "IRENA Liechtenstein 2024 (LFV); Alpine hydro+pumped storage; import-dependent)", reportDate: "2024" },
  // Phase 4-C: European microstates (near andorra / liechtenstein)
  monaco: { annualTWh: 0.005, kind: "solar", localSolarPeakUTC: 11.5, source: "IRENA RCS 2025 / Monaco (~5 MW distributed rooftop PV; effectively part of French grid)", reportDate: "2024" },
  "san-marino": { annualTWh: 0.005, kind: "solar", localSolarPeakUTC: 11.2, source: "IRENA RCS 2025 / AASS San Marino (~25 MW solar; effectively part of Italian grid)", reportDate: "2024" },
  moldova: { annualTWh: 0.05, kind: "solar", localSolarPeakUTC: 9.0, source: "IRENA Moldova 2024 (Moldelectrica); solar+gas; ENTSO-E continental sync 2022)", reportDate: "2024" },
  // Reverted from ENTSO-E live T1a (2026-04-28): no verifiable A75 published
  // curtailment rate found for these 6 TSOs. Returned to T3 static pending
  // actual calibration data from HOPS (croatia), SEPS (slovakia), ELES
  // (slovenia), Litgrid (lithuania), AST (latvia), ERE (albania).
  // Litgrid/AST/OST moved to ENTSO generation-only (waste unpublished) 2026-09-20.
  croatia: { annualTWh: 0.1, kind: "solar", localSolarPeakUTC: 9.0, source: "IRENA Croatia 2024 (HOPS); solar+wind+hydro; HOPS publishes monthly wind PDF reports, not machine-readable A75; ENTSO-E A75 verification pending)", reportDate: "2024" },
  slovakia: { annualTWh: 0.1, kind: "solar", localSolarPeakUTC: 8.0, source: "IRENA Slovakia 2024 (SEPS); solar+wind; SEPS dashboard has generation data but no published curtailment rate; ENTSO-E A75 verification pending)", reportDate: "2024" },
  slovenia: { annualTWh: 0.05, kind: "solar", localSolarPeakUTC: 8.0, source: "IRENA Slovenia 2024 (ELES); solar+hydro+wind; ELES publishes generation data but no published curtailment rate; ENTSO-E A75 verification pending)", reportDate: "2024" },
  // Serbia and North Macedonia: reverted live→estimated 2026-06-06.
  // ENTSO-E A75 B16 feed unreliable — both are non-EU Energy Community TSOs;
  // EU Reg 543/2013 does not bind them. NMK transparency flagged as "well below
  // required levels" by EnC Secretariat (IR 2023).
  "serbia-solar": { annualTWh: 0.007, kind: "solar", localSolarPeakUTC: 10.5, source: "pv-magazine / IRENA RCS 2025 (EMS Serbia; 241 MW solar end-2024 → 318 MW end-2025; ~0.12 TWh/yr generation; USEA 2022 study: curtailment negligible at current capacity; ENTSO-E A75 B16 non-compliant as non-EU Energy Community TSO; modelled 2% rate)", reportDate: "2025" },
  "north-macedonia-solar": { annualTWh: 0.02, kind: "solar", localSolarPeakUTC: 10.5, source: "IRENA RCS 2025 / pv-magazine 2026 (MEPSO; 833 MW solar end-2024 → 1.2 GW end-2025; solar already driving power exchange prices; EnC Secretariat IR 2023: transparency below required levels, 543/2013 not transposed; modelled 2% curtailment — will understate as capacity grows)", reportDate: "2025" },
  // Phase 4-A: belarus split into wind + solar (IRENA 2024: ~160 MW wind Grodno/Minsk + ~90 MW solar)
  // belarus-wind → tso-grid-markers.json.ts (2026-12-24: anchor at 25% of national wind generation with no curtailment figure cited; waste unpublished)
  "belarus-solar": { annualTWh: 0.02, kind: "solar", localSolarPeakUTC: 10.1, source: "IRENA RCS 2025 / Belenergo annual report (~90 MW solar, growing residential + utility PV)", reportDate: "2024" },
  // --- MIDDLE EAST / CENTRAL ASIA (16 new) ---
  // afghanistan → tso-grid-markers.json.ts (2026-12-24: anchor at 91% of national solar generation with no curtailment figure cited; waste unpublished)
  armenia: { annualTWh: 0.1, kind: "solar", localSolarPeakUTC: 9.1, source: "IRENA Armenia 2024 (TSO); Metsamor nuclear + hydro + solar; WREM)", reportDate: "2024" },
  azerbaijan: { annualTWh: 0.2, kind: "mixed", localSolarPeakUTC: 8.7, source: "IRENA Azerbaijan 2024 (AZERENERGY); oil+gas+solar+wind; growing RE)", reportDate: "2024" },
  // bahrain → tso-grid-markers.json.ts (2026-12-24: anchor at 50% of national solar generation with no curtailment figure cited; waste unpublished)
  georgia: { annualTWh: 0.2, kind: "mixed", localSolarPeakUTC: 8.0, source: "IRENA Georgia 2024 (GSE); hydro+solar+wind; ENTSO-E synchronisation ongoing; UTC+4 → solar noon ≈ UTC 08:00)", reportDate: "2024" },
  // jordan removed: regions.ts says waste unpublished. The 0.5 TWh/yr anchor
  // was winning the page spread over the Jordan loader.
  kyrgyzstan: { annualTWh: 0.1, kind: "hydro", source: "IRENA Kyrgyzstan 2024 (NEK); hydro+solar; CASA-1000 candidate)", reportDate: "2024" },
  lebanon: { annualTWh: 0.05, kind: "solar", localSolarPeakUTC: 9.6, source: "IRENA Lebanon 2024 (EDL); severe crisis; diesel+solar+hydro; small grid)", reportDate: "2024" },
  palestine: { annualTWh: 0.08, kind: "solar", localSolarPeakUTC: 9.7, source: "IRENA Renewable Capacity Statistics 2025 (Palestinian Energy Authority; ~120 MW installed PV, West Bank dominant; provisional 0.08 TWh/yr Pattern-D floor — no published curtailment metric; conflict context acknowledged in sourceNote)", reportDate: "2024" },
  // syria → tso-grid-markers.json.ts (2026-12-24: anchor at 100% of national solar generation with no curtailment figure cited; waste unpublished)
  tajikistan: { annualTWh: 0.1, kind: "hydro", source: "IRENA Tajikistan 2024 (Barki Tojik); hydro+solar; CASA-1000)", reportDate: "2024" },
  turkmenistan: { annualTWh: 0.1, kind: "solar", localSolarPeakUTC: 8.0, source: "IRENA Turkmenistan 2024 (TDS); gas+solar; isolated grid)", reportDate: "2024" },
  uzbekistan: { annualTWh: 0.2, kind: "solar", localSolarPeakUTC: 7.4, source: "IRENA Uzbekistan 2024 (UzbekEnergo); hydro+solar+gas; solar program)", reportDate: "2024" },
  yemen: { annualTWh: 0.1, kind: "solar", localSolarPeakUTC: 8.8, source: "IRENA Yemen 2024 (PC); solar+diesel; war-affected small grid)", reportDate: "2024" },
  // --- SOUTH ASIA (3 new) ---
  "sri-lanka": { annualTWh: 0.1, kind: "mixed", localSolarPeakUTC: 5.5, source: "CEB Sri Lanka 450 MW solar + 300 MW wind; IRENA Sri Lanka 2024", reportDate: "2024" },
  nepal: { annualTWh: 0.5, kind: "hydro-seasonal", seasonalSharesKey: "nepal", source: "World Bank Nepal Development Update 2024: 'Estimated annual renewable energy spillage exceeding 0.5 TWh (500 GWh) due to infrastructure limitations' — driven by monsoon-season run-of-river overgeneration vs transmission bottlenecks + limited India-export capacity. NEA / Department of Electricity Development confirms during FY2023/24. Same modelling treatment as Ethiopia + Iceland + Colombia (hydro spillage as wasted potential renewable energy). Gemini-3.1 research wave 4 (2026-04-30, reliability 5/5).", reportDate: "2024" },
  bhutan: { annualTWh: 0.1, kind: "hydro", source: "IRENA Bhutan 2024 (DHI/BPC); hydro-dominant; export to India; large projects)", reportDate: "2024" },
  // --- EAST ASIA / PACIFIC (10 new) ---
  // brunei → tso-grid-markers.json.ts (2026-12-24: anchor at 100% of national solar generation with no curtailment figure cited; waste unpublished)
  cambodia: { annualTWh: 0.2, kind: "solar", localSolarPeakUTC: 5.0, source: "IRENA Cambodia 2024 (EDC); hydro+solar+coal; rapid solar growth)", reportDate: "2024" },
  // myanmar → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  // philippines moved to src/data/philippines.json.ts (fuel-split: solar + wind, 2026-04-30)
  singapore: { annualTWh: 0.1, kind: "solar", localSolarPeakUTC: 5.1, source: "IRENA Singapore 2024 (EMA); gas+solar+pipeline floating solar)", reportDate: "2024" },
  "papua-new-guinea": { annualTWh: 0.1, kind: "hydro", source: "IRENA PNG 2024 (PNG-Power); hydro+solar+diesel; island grid)", reportDate: "2024" },
  fiji: { annualTWh: 0.02, kind: "hydro", source: "IRENA Fiji 2024 (EFL); hydro+solar+diesel; Pacific island)", reportDate: "2024" },
  // kiribati → tso-grid-markers.json.ts (2026-12-24: anchor at 50% of national solar generation with no curtailment figure cited; waste unpublished)
  // vanuatu → tso-grid-markers.json.ts (2026-12-24: anchor at 100% of national solar generation with no curtailment figure cited; waste unpublished)
  // tonga → tso-grid-markers.json.ts (2026-12-24: anchor at 50% of national solar generation with no curtailment figure cited; waste unpublished)
  // solomon-islands → tso-grid-markers.json.ts (2026-12-24: anchor at 50% of national solar generation with no curtailment figure cited; waste unpublished)
  // samoa → tso-grid-markers.json.ts (2026-12-24: anchor at 33% of national solar generation with no curtailment figure cited; waste unpublished)
  // Phase 4-C: Pacific microstates (near kiribati / tonga)
  "marshall-islands": { annualTWh: 0.002, kind: "solar", localSolarPeakUTC: 0.6, source: "IRENA RCS 2025 / MEC (~5 MW PV + diesel; atoll grid)", reportDate: "2024" },
  micronesia: { annualTWh: 0.002, kind: "solar", localSolarPeakUTC: 1.5, source: "IRENA RCS 2025 / CPUC (~3 MW PV + diesel; island grid)", reportDate: "2024" },
  nauru: { annualTWh: 0.001, kind: "solar", localSolarPeakUTC: 0.9, source: "IRENA RCS 2025 / NUC (~1 MW PV + diesel; micro-grid)", reportDate: "2024" },
  palau: { annualTWh: 0.002, kind: "solar", localSolarPeakUTC: 3.0, source: "IRENA RCS 2025 / PPUC (~5 MW PV + diesel; island grid)", reportDate: "2024" },
  tuvalu: { annualTWh: 0.001, kind: "solar", localSolarPeakUTC: 0.1, source: "IRENA RCS 2025 / TEWAO (~1 MW PV + diesel; atoll micro-grid)", reportDate: "2024" },
  // --- AFRICA (23 new) ---
  burundi: { annualTWh: 0.05, kind: "hydro", source: "IRENA Burundi 2024 (REGIDECO); hydro+thermal; small grid; NELS", reportDate: "2024" },
  "central-african-republic": { annualTWh: 0.02, kind: "hydro", source: "IRENA CAR 2024 (ENERCA); hydro+solar+diesel; post-conflict small grid)", reportDate: "2024" },
  chad: { annualTWh: 0.02, kind: "solar", localSolarPeakUTC: 10.8, source: "IRENA Chad 2024 (STEE); solar+diesel+gas; isolated grid)", reportDate: "2024" },
  comoros: { annualTWh: 0.01, kind: "solar", localSolarPeakUTC: 9.0, source: "IRENA Comoros 2024 (MAMWE); solar+diesel; island grid)", reportDate: "2024" },
  "sao-tome": { annualTWh: 0.005, kind: "solar", localSolarPeakUTC: 11.6, source: "IRENA RCS 2025 / EMAE São Tomé (~3 MW PV + diesel + hydro; tiny island grid)", reportDate: "2024" },
  "congo-republic": { annualTWh: 0.1, kind: "hydro", source: "IRENA Congo Rep. 2024 (MCPT); hydro+solar; SAPP member", reportDate: "2024" },
  djibouti: { annualTWh: 0.02, kind: "solar", localSolarPeakUTC: 9.0, source: "IRENA Djibouti 2024 (EDD); solar+diesel; small grid; Gulf)", reportDate: "2024" },
  eritrea: { annualTWh: 0.01, kind: "solar", localSolarPeakUTC: 9.0, source: "IRENA Eritrea 2024 (EWA); solar+diesel; isolated grid)", reportDate: "2024" },
  gambia: { annualTWh: 0.02, kind: "solar", localSolarPeakUTC: 13.0, source: "IRENA Gambia 2024 (NAWEC); solar+diesel; small West African grid)", reportDate: "2024" },
  guinea: { annualTWh: 0.1, kind: "hydro", source: "IRENA Guinea 2024 (EDG); hydro+solar; large Fomi hydro project)", reportDate: "2024" },
  "guinea-bissau": { annualTWh: 0.02, kind: "solar", localSolarPeakUTC: 13.0, source: "IRENA Guinea-Bissau 2024 (EGB); solar+diesel; small W African grid)", reportDate: "2024" },
  "equatorial-guinea": { annualTWh: 0.05, kind: "mixed", source: "IRENA Equatorial Guinea 2024 (SONERG); gas+solar+diesel; small grid)", reportDate: "2024" },
  lesotho: { annualTWh: 0.02, kind: "hydro", source: "IRENA RCS 2025 / LEWA Lesotho (Muela HPP 72 MW; hydro-dominant; modelled spillage)", reportDate: "2024" },
  liberia: { annualTWh: 0.05, kind: "hydro", source: "IRENA Liberia 2024 (LEC); hydro+solar+diesel; WAPP member)", reportDate: "2024" },
  // libya → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  // mali → tso-grid-markers.json.ts (2026-12-24: anchor at 59% of national solar generation with no curtailment figure cited; waste unpublished)
  // niger → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  "sierra-leone": { annualTWh: 0.02, kind: "hydro", source: "IRENA Sierra Leone 2024 (EDSA); hydro+solar+diesel; WAPP", reportDate: "2024" },
  // somalia → tso-grid-markers.json.ts (2026-12-24: anchor at 63% of national solar generation with no curtailment figure cited; waste unpublished)
  // south-sudan → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  // sudan → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  seychelles: { annualTWh: 0.01, kind: "solar", localSolarPeakUTC: 8.0, source: "IRENA Seychelles 2024 (PUC); solar+diesel+pumped hydro; island)", reportDate: "2024" },
  maldives: { annualTWh: 0.01, kind: "solar", localSolarPeakUTC: 7.1, source: "IRENA RCS 2025 / STELCO Maldives (~50 MW solar+diesel hybrid island grid)", reportDate: "2024" },
  // north-korea → tso-grid-markers.json.ts (2026-12-24: anchor at 59% of national solar generation with no curtailment figure cited; waste unpublished)
  // laos → tso-grid-markers.json.ts (2026-09-29: anchor at or above national solar generation; waste unpublished)
  "east-timor": { annualTWh: 0.02, kind: "solar", localSolarPeakUTC: 3.6, source: "IRENA Timor-Leste 2024 (EDTL); solar+diesel; small island grid", reportDate: "2024" },
  // Chile hydro spill — CEN 2024 report: ~0.8 TWh/yr hydraulic reducciones.
  // Central/south reservoir systems (Maule, Biobío, Los Lagos). Hydro-seasonal
  // profile with Jun-Sep snowmelt peak. See typical-profiles.ts for shares.
  "atacama-hydro": { annualTWh: 0.8, kind: "hydro-seasonal", seasonalSharesKey: "atacama-hydro", source: "CEN Chile 2024 annual report (reducciones hidráulicas ~0.8 TWh/yr; central/south reservoir spill; Maule/Biobío/Los Lagos systems; hydro-seasonal shape with Jun-Sep snowmelt peak)", reportDate: "2024" },
  // colombia-wind → tso-grid-markers.json.ts (2026-09-29: anchor at or above national wind generation; waste unpublished)
  // colombia-solar → tso-grid-markers.json.ts (2026-12-24: a share of XM's hydro spill, which the Colombia region already serves; waste unpublished)
  // ukraine-wind → tso-grid-markers.json.ts (2026-12-24: anchor at 35% of national wind generation with no curtailment figure cited; waste unpublished)
};

/** Pure builder: spec in, RegionData out. Exported for tests. */
export function buildStaticRegion(id: string, spec: StaticSpec, now: Date = new Date()): RegionData {
  let profile: number[];
  let scaledTotalTWh = spec.annualTWh * (30 / 365);
  let annualWasteTWh: number | undefined;
  let sourceNote = spec.source;

  if (spec.kind === "solar" && spec.localSolarPeakUTC != null) {
    profile = solarProfile(spec.localSolarPeakUTC, spec.annualTWh);
  } else if (spec.kind === "wind" && spec.localSolarPeakUTC != null) {
    // Reuse `localSolarPeakUTC` as the diurnal phase anchor for the wind shape.
    // The windProfile baseline is 0.65 + 0.35×phase, so the difference between
    // peak and trough is small; the field is named `localSolarPeakUTC` for
    // historical consistency with the solar-only shape but here it parameterises
    // the mild day/night swing in `windProfile`. Routes to T3 because the
    // chosen overnight-bias is modelled.
    profile = windProfile(spec.localSolarPeakUTC, spec.annualTWh);
  } else if (spec.kind === "hydro-seasonal" && spec.seasonalSharesKey) {
    const shares = HYDRO_SEASONAL_SHARES[spec.seasonalSharesKey];
    profile = hydroSeasonalProfile(spec.annualTWh, shares, now);
    const factor = seasonalScaleFactor(shares, now);
    scaledTotalTWh = spec.annualTWh * (30 / 365) * factor;
    annualWasteTWh = spec.annualTWh;
    sourceNote = `${spec.source} — current 30-day seasonal factor ${factor.toFixed(2)}×`;
  } else {
    // "flat", "hydro" and "mixed" all emit a flat 24/7 profile here. The tier
    // is determined by the region's canonical tier in regions.ts (anchored →
    // T2, estimated → T3), not the profile shape.
    const flatGW = (spec.annualTWh * 1000) / 8760;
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
  };
  const region = REGIONS.find((r) => r.id === id);
  const regionTier = region?.tier ?? "estimated";
  const profileKind: "flat" | "solar" | "wind" | "mixed" | "hydro-seasonal" =
    spec.kind === "hydro" ? "mixed" : (spec.kind ?? "flat");
  return stampRegionSourceProvenance(
    applyUncertainty(
      base,
      { regionTier, profileKind },
    ),
  );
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
