import { describe, it, expect } from "vitest";
import { REGIONS } from "../src/lib/regions";

describe("regions", () => {
  it("has 468 canonical regions", () => {
    // v0.6 global-coverage-audit (Codex 2026-04-24):
    //   - 5 live regions split into 10 sub-zones (net +5 live):
    //       ireland, iso-ne, nyiso, north-sea, denmark
    //   - 5 new statics added: hawaii-oahu/maui/island, austria, russia-murmansk-wind
    //   Prior 113 + 10 new splits + 5 new statics + Turkey live re-add - Colombia = 123.
    // europe-expansion (2026-04-24): Norway split n-norway → NO1-NO5 (net +4 live)
    // and Switzerland added via ENTSO-E (+1 live). 123 + 5 = 128.
    // Phase-2.7 Pattern-D Latin-America bulk-add (2026-04-27): +16 T3-static
    // rows for Caribbean + Central American + small South American grids
    // (guatemala, el-salvador, nicaragua, costa-rica, panama, guatemala-siepac,
    // cuba, dominican-republic, jamaica, trinidad-tobago, barbados, bolivia,
    // ecuador, guyana, suriname, french-guiana). 128 + 16 = 144.
    // Phase-2.7 Pattern-D Africa bulk-add (2026-04-27): +26 T3-static rows
    // sourced from `data/coverage-audit/2026-04-26-africa.csv` introduce-as-T3
    // subset (32 rows, 6 sub-0.05 TWh skipped). 144 + 26 = 170.
    // PR #19 wa-swis per-fuel split (2026-04-28): wa-swis → wa-swis-solar +
    // wa-swis-wind (net +1 live). 170 + 1 = 171.
    // PR #19 south-africa per-fuel split (2026-04-28): south-africa →
    // south-africa-solar + south-africa-wind (net +1 live). 171 + 1 = 172.
    // PR #19 peru per-fuel split (2026-04-29): peru → peru-hydro + peru-solar +
    // peru-wind (net +2 live). 172 + 2 = 174.
    // ENTSO-E elevations reverted (2026-04-28): croatia/slovakia/slovenia/latvia/
    // lithuania/albania removed from live ENTSO-E fetch; returned to T3 static
    // (no verifiable A75 published rate found). No net change to region count
    // since they were never added to regions.ts in this session — only the
    // peru/south-africa/wa-swis splits added net +4 live.
    // Brazil ONS residual split (2026-04-29): Paraiba and Maranhao become
    // first-class live state-code rows, with brazil-other retained at that
    // point as the residual ONS bucket. 174 + 2 = 176.
    // Canada no-bundled-curtailment split (2026-04-29): alberta and ontario
    // each split into wind + solar children. Net +2 live. 176 + 2 = 178.
    // AEMO no-bundled-curtailment split: five NEM state rows each split
    // into wind + solar children. Net +5 live. 178 + 5 = 183.
    // Brazil no-bundled-curtailment split: fourteen ONS state/residual rows
    // each split into wind + solar children. Net +14 live. 183 + 14 = 197.
    // Philippines promoted from a research-only candidate to a launch T3 static
    // after confirming IEMOP market-data CSV endpoints. 197 + 1 = 198.
    // Colombia added 2026-04-29 as T3-static hydro-seasonal via Gemini-3.1
    // research wave 1 (XM Informe de Operación SIN vertimientos hidráulicos
    // anchor; conservative 2.0 TWh/yr annualisation pending Colombian-egress
    // verification). 198 + 1 = 199.
    // Nepal added 2026-04-30 as T3-static hydro-seasonal via Gemini-3.1
    // research wave 4 (World Bank Nepal Development Update 2024 — ~0.5 TWh/yr
    // monsoon-season run-of-river spillage). 199 + 1 = 200.
    // Philippines split solar+wind (2026-04-30): net +1. 200 + 1 = 201.
    // Florida added 2026-04-30 as T3-static solar. 201 + 1 = 202.
    // Wave-5 China+Japan additions (2026-05-01): Hebei, Jilin, Heilongjiang
    // (NEA 2024 monitoring evaluation), Japan Tohoku (OCCTO/METI FY2023).
    // 202 + 4 = 206.
    // feat(flare): Russia Yamal-Nenets + East Siberia GGFR flare regions (2026-05-02): 206 + 2 = 208.
    // Japan W1 per-utility batch (2026-05-02): rename japan → japan-kyushu (net 0) + add
    // 9 new live loaders (Chubu, Chugoku, Hokkaido, Hokuriku, Kansai, Okinawa, Shikoku,
    // TEPCO, Tohoku). 202 + 9 = 211.
    // W2 China provinces (2026-05-02): 19 new T3-static loaders. 211 + 19 = 230.
    // India W2 (2026-05-02): replace india-south + india-west with india-gujarat +
    // india-tamil-nadu + india-karnataka (net +1). 230 + 1 = 231.
    // India W3 (2026-05-02): +india-andhra-pradesh + india-maharashtra (net +2). 231 + 2 = 233.
    // Phase-2.7 misc (2026-05-03): +tva T3-static, +qatar T2-flare, +kuwait T2-flare. 233 + 3 = 236.
    // Phase-2.7 Russia+China (2026-05-03): +5 regions. 236→241.
// ENTSO-E Balkans + Baltics expansion (2026-05-04): +12 T1a live
    // (serbia, north-macedonia, croatia, slovenia, slovakia, lithuania,
    // latvia, luxembourg, malta, moldova, bosnia-and-herzegovina +1
    // montenegro live-hydro = +12 total live). Albania intentionally
    // excluded — hydro-dominated per IRENA RE Statistics 2024, no
    // published A75 anchor found, and structural hydro spill excluded
    // per methodology. 241 + 12 = 253.
    // Phase 2 IRENA T3 anchors (2026-05-04): +11 T3-static regions
    // (albania, georgia, armenia, azerbaijan, uzbekistan, sri-lanka,
    // sudan, venezuela, laos, cambodia, myanmar). 253 + 11 = 264.
    // Phase 3a ENTSO-E per-fuel split (2026-05-04): +26 regions
    // (22 T1a ENTSO-E mixed → per-fuel: belgium-wind/solar, spain-wind/solar,
    // portugal-wind/solar, germany-wind/solar, france-wind/solar, denmark-west-wind/solar,
    // denmark-east-wind/solar, poland-wind/solar, greece-wind/solar, romania-wind/solar,
    // sweden-south-wind/solar, hungary-wind/solar, czech-republic-wind/solar,
    // bulgaria-wind/solar, serbia-wind/solar, north-macedonia-wind/solar,
    // croatia-wind/solar, slovenia-wind/solar, slovakia-wind/solar,
    // luxembourg-wind/solar, moldova-wind/solar + 4 T1b ENTSO-E live-domestic-anchored
    // → per-fuel: netherlands-wind/solar, italy-north-zone-wind/solar,
    // italy-sicily-wind/solar, italy-sardinia-wind/solar). 264 + 26 = 290.
    // Phase 3b (2026-05-05): 9 mixed US ISOs split into per-fuel (caiso,
    // ercot-east, ercot-west, miso, pjm, spp, nyiso-rest, iso-ne-rest, bpa)
    // → 18 new per-fuel rows, net +9. 290 + 9 = 299? Wait, check: 289 before
    // Phase 3b, 9 mixed split into 18 single-fuel = +9, so 289 + 9 = 298.
    // Phase 3c (2026-05-05): 20 mixed regions split into per-fuel entries,
    // adding 20 net new regions. 298 + 20 = 318.
    // Phase 4-A (2026-05-05): 16 new countries as T3-static regions (17 rows,
    // including belarus-wind + belarus-solar split). 318 + 17 = 335.
    // Phase 4-B (2026-05-05): 26 new countries as T3-static regions.
    // 335 + 26 = 361.
    // Phase 4-C (2026-05-05): 19 new microstates/small-island states as T3-static.
    // 361 + 19 = 380.
    // Per-fuel globalisation (2026-05-05): finland, ireland-republic, northern-ireland
    // split into wind+solar. Net +3 regions. 380 + 3 = 383.
    // Issue #62 (2026-05-06): add Palestine T3 static. Net +1 region. 383 + 1 = 384.
    // 2026-05-24: new-zealand-hydro added (T1a). 384 + 1 = 385.
    // 2026-06-17: EIA-930 9 second-tier US BAs added as 18 T2 regions (granularity survey). 385 + 18 = 403.
    // 2026-06-17: Italy CNOR/CSUD/SUD/CALA bidding zones added as 8 T1b regions. 403 + 8 = 411.
    // 2026-06-17: China province fuel-splits + 6 India states (PR #203), net +15 T3. 411 + 15 = 426.
    // 2026-06-17: Chile hydro + Colombia wind/solar + DR wind + Ukraine wind (PR #206), +5 T3. 426 + 5 = 431.
    // 2026-06-17: Germany DE-LU aggregate → 4 TSO control areas (8 T1b, −2 T1a). Net +6. 431 + 6 = 437.
    // 2026-06-17: Mexico split single 'mexico' (T3 solar) → mexico-solar + mexico-wind (both T3). Net +1. 437 + 1 = 438.
    // 2026-06-17: GGFR per-flare-site split — s-iraq/e-saudi re-anchored to bbox residual
    //   + 26 named oilfield / N-Iraq / Nigeria-Algeria-Libya flare regions. 442 + 26 = 468.
    // 2026-06-18: flare gas purged from site + dataset — removed all 37 flare regions. 468 − 37 = 431.
    // 2026-06-19: China provincial RE curtailment splits — 6 provinces × wind+solar.
    // inner-mongolia/qinghai/yunnan/tibet converted from a single region each to
    // per-fuel (4 bare ids removed, 8 per-fuel added = net +4); sichuan/guangxi added
    // new wind+solar alongside the pre-existing sichuan-hydro region (+4). Net +8.
    // 431 + 8 = 439. Per-plant splits: +10 AEMO (T1a) + 12 Ontario (T1a) live regions.
    // Peru per-plant (5) dropped in #247 — COES blocks cloud build IPs, build-time fetch threw. 439 + 22 = 461.
    // 2026-06-20: Peru per-plant re-added as 12 estimated regions via residential relay + committed CSV. 461 + 12 = 473.
    // 2026-06-23: removed 12 broken Ontario per-plant regions (nameplate−output = capacity-factor gap,
    // not curtailment; 12 plants implied ~29 TWh/yr > Ontario's ~14 TWh/yr total wind generation). 473 − 12 = 461.
    // 2026-08-19: removed wacm-wind + wacm-solar — WACM was retired as an EIA-930
    // balancing-authority code on 2026-04-01 (absorbed into SPP West / SWPW); both
    // regions sat permanently degraded at exactly 0.0 TWh/30d, so removal costs
    // nothing in magnitude. Owner chose removal over repointing to SWPW. 461 − 2 = 459.
    // 2026-09-20: TSO-grid completeness. Replaced florida/tva/austria/lithuania/latvia
    // (−5) with unpublished EIA/ENTSO fuels + missing-grid markers (+82). 459 + 77 = 536.
    // 2026-10-19: India nationwide CEA residual (Kerala, Haryana, Assam, HP,
    // Uttarakhand, rest). 536 + 6 = 542. T3 modelled, not T1a.
    // 2026-11-18: qatar (Kahramaa) + kuwait (MEW) unpublished grid markers. 542 + 2 = 544.
    // 2026-11-18: quebec-wind added (T3, Hydro-Québec open-data generation, waste unpublished). 544 + 1 = 545.
    // 2026-11-18: Spain's island systems on REE REData daily generation
    // (canary-islands-wind, canary-islands-solar, balearic-islands-solar).
    // Waste unpublished. 545 + 3 = 548. T3, not T1a.
    // 2026-11-18: corsica added on the EDF SEI real-time generation loader
    // (waste unpublished). 548 + 1 = 549. T3, not T1a.
    // 2026-12-18: removed spa-wind + spa-solar (#1174) — EIA-930 carries only hydro
    // for Southwestern Power Administration (no wind or solar row at any hour), so
    // there was nothing to collect. 549 − 2 = 547.
    // 2026-12-24: Brazil hydro added on ONS usable spill: ten river-basin
    // regions and Brazil's half of Itaipu. 547 + 11 = 558.
    // 2026-12-25: Germany's distribution grids, wind and solar. 558 + 2 = 560.
    // The same day: ontario-hydro, kenya-wind and italy-hydro, on published
    // volumes. 560 + 3 = 563.
    // The same day: every national fleet of 1 TWh a year or more that had no row,
    // 84 as markers with the yearly output, and Uruguay's and Argentina's hydro
    // on Salto Grande's spill. 563 + 86 = 649.
    // The same day: 19 provinces of China get a hydro row. 649 + 19 = 668.
    // The same day: German wind and solar that stop at negative prices. 668 + 2 = 670.
    // The same day: the same for Spain (wind and solar) and Finland (wind). 670 + 3 = 673.
    // 2026-12-26: 14 countries and territories without a row (two for the Faroe Islands),
    // the wind of Cyprus, Cabo Verde and Ethiopia, and Kenya's solar. 673 + 19 = 692.
    // 2026-12-27: the wind of six Chinese provinces. 692 + 6 = 698.
    // The same day: the output of twelve US grids without a row. 698 + 18 = 716.
    // The same day: Russia's wind farms, of which only the one near Murmansk had a row. 716 + 1 = 717.
    // The same day: plants that stop at low prices in Great Britain, Poland and Austria. 717 + 3 = 720.
    // The same day: Uruguay's solar farms, which its wind row held until then. 720 + 1 = 721.
    // The same day: eight territories that Ember's table leaves out, and Orkney's wind. 721 + 9 = 730.
    expect(REGIONS.length).toBe(730);
  });

  it("has 190 live regions across the three live sub-tiers (T1a/T1b/T1c)", () => {
    // ... (unchanged through phase-2.6) ...
    // PR #19 peru split (2026-04-29): peru → peru-hydro + peru-solar + peru-wind.
    // With the parent removed, this is net +2 live. 63 + 2 = 65.
    // PR #19 south-africa split: net +1 live. 65 + 1 = 66.
    // PR #19 wa-swis split: net +1 live. 66 + 1 = 67.
    // Chile Wind promoted T3 → T1a from measured CEN monthly XLSX wind
    // reductions. 67 + 1 = 68.
    // Uruguay promoted T3 → T1a from ADME hourly Restricciones Operativas
    // workbook. 68 + 1 = 69.
    // Brazil ONS residual split: Paraiba and Maranhao added as first-class
    // T1a live ONS state rows, with brazil-other still a live residual bucket.
    // 69 + 2 = 71.
    // ENTSO-E elevations reverted: no change (were never in regions.ts).
    //   T1c live-neighbour-anchored: 1 (switzerland; Czech rate)
    //   T1b live-domestic-anchored:  4 (italy-sardinia, italy-north-zone,
    //                                   netherlands, baltics)
    //   T1a live-tso (own-jurisdiction rate): 71 (the rest, incl. wa-swis-solar,
    //           wa-swis-wind, south-africa-solar, south-africa-wind,
    //           peru-hydro, peru-solar, peru-wind, chile-wind, uruguay,
    //           brazil-paraiba, brazil-maranhao & japan).
    // Canada no-bundled-curtailment split: alberta and ontario each split
    // into wind + solar children. Net +2 T1a live. 71 + 2 = 73.
    // AEMO no-bundled-curtailment split: five state rows split into ten
    // wind/solar children. Net +5 T1a live. 73 + 5 = 78.
    // Brazil no-bundled-curtailment split: fourteen state/residual rows split
    // into wind/solar children. Net +14 T1a live. 78 + 14 = 92.
    // Colombia promoted from T3-static to T1b-CSV (Britta relay, 2026-04-30).
    // 92 + 1 = 93. Total live = 93 + 4 + 1 = 98.
    // Japan Tohoku promoted static → T1a-live (Tohoku Electric 30-min CSV, 2026-05-01).
    // 92 + 1 = 93. Total live = 93 + 5 + 1 = 99.
    // Japan W1 per-utility batch (2026-05-02): +8 T1a live (Chubu, Chugoku, Hokkaido,
    // Hokuriku, Kansai, Okinawa, Shikoku, TEPCO). T1a: 93 + 8 = 101. Total live = 107.
    // india-north (static) renamed to india-rajasthan (live, T1a): total live 107→108.
    // colombia reclassified from "live" (T1a) to "live-domestic-anchored" (T1b): T1a stays 102.
    // India W2 (2026-05-02): india-south + india-west (static) replaced by
    // india-gujarat + india-tamil-nadu + india-karnataka (T1a live). +3 T1a. Total live = 111.
    // India W3 (2026-05-02): +india-andhra-pradesh + india-maharashtra (T1a live). +2. Total live = 113.
    // ENTSO-E Balkans + Baltics expansion (2026-05-04): +12 T1a live
    // (serbia, north-macedonia, croatia, slovenia, slovakia, lithuania,
    // latvia, luxembourg, malta, moldova, bosnia-and-herzegovina +1
    // montenegro live-hydro = +12 total live). Albania intentionally
    // excluded — hydro-dominated per IRENA RE Statistics 2024, no
    // published A75 anchor found, and structural hydro spill excluded
    // per methodology. 107 + 12 = 119.
    // India W1/W2/W3 tier-honesty correction (2026-05-03): 6 state-SLDC
    // loaders moved live → static because their live paths aren't wired
    // up; loaders currently emit T3-modelled typical-shape data. -6 live.
// Total live = 107 + 12 = 119.
    // Phase 3a (2026-05-04): +21 ENTSO-E per-fuel splits (T1a) + 4 T1b
    // per-fuel splits = +25 net. 119 + 25 = 144. (denmark-east pair has
    // own CSV loader, not ZONES entries, but still live in REGIONS.)
    // Phase 3b (2026-05-05): T1a +9 US ISO per-fuel splits. 144 + 9 = 153.
    // Phase 3c (2026-05-05): T1a +9 (turkey-wind/solar, north-sea-wind/solar,
    // norway-no1..no4 hydro+wind = 8, new-zealand-wind/solar/geo = 3 → net +9 T1a).
    // T1a: 143 + 9 = 152. (NZ geo adds kind:"geo" — still T1a live.)
    // Per-fuel globalisation (2026-05-05): finland + ireland-republic + northern-ireland
    // split into wind+solar. Net +3 T1a. live: 152→155.
    // 2026-05-10: japan-chubu/tepco/hokkaido downgraded live→estimated. T1a: 155→152. Total: 165→162.
    // 2026-05-11: malta/lithuania/latvia reverted live→estimated (no verifiable A75
    // curtailment; production data was already flowing from IRENA statics). T1a: 152→149.
    // 2026-05-24: new-zealand-hydro added (T1a, kind:hydro). T1a: 149→150. Total: 384→385.
    // 2026-06-06: serbia-solar + north-macedonia-solar reverted live→estimated. T1a: 150→148. Total: 160→158.
    // 2026-06-07: norway-no5 reverted live→estimated (Statnett not reporting A75). T1a: 148→147. Total: 158→157.
    // 2026-06-07: japan-tepco/chubu/hokkaido promoted estimated→live
    // (direct eria_jukyu area CSVs). T1a: 147→150; estimated: 214→211.
    // 2026-06-10: peru-solar moved T1a→T1b after replacing the bad
    // overnight-flat COES fuel curve with COES daily solar generation shaped
    // by the official EDI curtailment reports. T1a: 150→149; T1b: 9→10.
    // 2026-06-17: Japan hokkaido/tohoku/hokuriku each split solar→solar+wind
    // (measured wind material: hokkaido 16.4%, tohoku 12.3%, hokuriku 6.5%).
    // Net +3 T1a live. T1a: 149→152; total live: 174→177.
    const liveTiers = ["live", "live-domestic-anchored", "live-neighbour-anchored"] as const;
    const liveTotal = REGIONS.filter((r) => liveTiers.includes(r.tier as typeof liveTiers[number])).length;
    // 2026-06-23: removed 12 broken Ontario per-plant regions (T1a). T1a: 172→160; total live: 199→187.
    // 2026-11-22: swpw-wind/swpw-solar estimated → live on SPP VER Curtailments
    // measured SWPW curtailment. T1a: 160→162; total live: 187→189.
    // 2026-12-24: ten Brazil hydro basins on ONS usable spill. T1a: 162→172.
    // The two halves of Itaipu (one of them `paraguay`, was estimated) split a
    // measured plant total by treaty. T1b: 26→28; total live: 189→201.
    // The same day: GB solar live → estimated, because nobody publishes how much
    // of it is cut. T1a: 172→170; total live: 201→199.
    // 2026-12-25: Germany's distribution grids, wind and solar: SMARD output
    // times the regulator's share. T1b: 28→30; total live: 199→201.
    // The same day: alberta-wind and alberta-solar live → estimated (quarterly
    // volumes), cyprus estimated → live (daily cuts). T1a: 170→169; total live: 201→200.
    // The same day: france-wind and france-solar T1a→T1b (RTE's volume at negative prices, spread over the hours).
    // The same day: PJM, BPA and New Zealand's wind, solar and geothermal live → estimated:
    // output only, because their loss rates had no source. T1a: 167→160; total live: 200→193.
    // The same day: Peru's hydro, wind and solar for the same reason. T1a: 160→158; T1b: 32→31; total live: 193→190.
    // The same day, Europe's flat rates: 10 rows T1a→T1b (Finland, Croatia, Romania and
    // Norway's wind on ACER's shares), austria-wind and austria-solar estimated→T1b,
    // 23 rows without a published figure and Greece's two T1a→estimated, and Belgium's and
    // Portugal's rows, hungary-solar (T1a) and switzerland (T1c) to T2.
    // T1a: 158→118; T1b: 31→43; T1c: 1→0; total live: 190→161.
    // The same day: new-zealand-hydro live → anchored (weekly spill report). T1a: 118→117; total live: 161→160.
    // The same day, labels that say what is behind a figure: 14 rows of live output × a
    // published rate T1a→T1b (MISO, ERCOT, New York, New England, South Africa), and 13
    // rows T1a→estimated: 11 with an assumed rate, and the hydro of Bosnia and Montenegro.
    // T1a: 117→90; T1b: 43→57; total live: 160→147.
    // 2026-12-26: Spain's islands (three rows) estimated→T1b, on the grid operator's monthly figures. T1b: 57→60; total live: 147→150.
    // 2026-12-27: Uruguay's wind and solar apart. T1a: 90→91; total live: 150→151.
    // 2026-12-29: 28 rows of 15 grids in the American West estimated→T1b, at their region's share
    // (market monitor of the California ISO). T1b: 60→88; total live: 151→179.
    // 2026-12-29: Chile's hydro on the operator's count, estimated→live, and Greece's two rows
    // on the operator's plans, estimated→T1b. T1a: 91→92, T1b: 88→90; total live: 179→182.
    expect(REGIONS.filter((r) => r.tier === "live").length).toBe(92);
    expect(REGIONS.filter((r) => r.tier === "live-domestic-anchored").length).toBe(90);
    expect(REGIONS.filter((r) => r.tier === "live-neighbour-anchored").length).toBe(0);
    expect(liveTotal).toBe(182);

    // italy-sicily replaced italy-south (tier moved live→live-domestic-anchored
    // since Sicily is anchored to Terna national 0.31 TWh via modelled share). -1 T1a.
    // colombia moved T1a→T1b: "live" 103→102; "live-domestic-anchored" 4→5.
    // India W2 added +3 T1a: india-gujarat, india-tamil-nadu, india-karnataka → live=104.
    // India W3 added +2 T1a: india-andhra-pradesh, india-maharashtra → live=106.
    // ENTSO-E Balkans+Baltics (2026-05-04): +12 T1a (serbia, bih, north-macedonia,
    // montenegro, croatia, slovenia, slovakia, lithuania, latvia, luxembourg,
    // malta, moldova). T1a: 100 + 12 = 112.
    // Baltics retirement (2026-05-04): legacy `baltics` (T1b, EIC 10YLT — actually
    // a Lithuania-only feed mislabelled as a Baltic aggregate) replaced by proper
    // `estonia` (T1a, Elering EIC 10Y1001A1001A39I) now that LT/LV are broken out
    // independently. Net: T1a 112 → 113, T1b 6 → 5, total live unchanged at 119.
    // T1b=5: italy-north-zone, italy-sardinia, netherlands, colombia, italy-sicily.
// Phase 3a (2026-05-04): T1a +21 (ENTSO-E per-fuel splits),
    // T1b +4 (netherlands, italy-north-zone, italy-sicily, italy-sardinia → per-fuel).
    // Net: T1a 113→134, T1b 5→9.
    // Phase 3b (2026-05-05): T1a +9 (US ISO per-fuel splits). T1a 134→143.
    // Phase 3c (2026-05-05): T1a +9 (turkey, north-sea, norway×4, new-zealand). T1a 143→152.
    // Per-fuel globalisation (2026-05-05): finland + ireland-republic + northern-ireland
    // split into wind+solar. Net +3 T1a. live: 152→155.
    // 2026-05-10: japan-chubu/tepco/hokkaido downgraded. T1a: 155→152. Total live: 165→162.
    // 2026-05-11: malta/lithuania/latvia reverted. T1a: 152→149. Total: 162→159.
    // 2026-05-24: new-zealand-hydro added T1a. T1a: 149→150. Total: 159→160.
    // 2026-06-06: serbia-solar + north-macedonia-solar reverted live→estimated. T1a: 150→148. Total: 160→158.
    // 2026-06-07: norway-no5 reverted live→estimated (Statnett not reporting A75). T1a: 148→147. Total: 158→157.
    // 2026-06-07: japan-tepco/chubu/hokkaido promoted estimated→live. T1a: 147→150. Total: 157→160.
    // 2026-06-10: peru-solar T1a→T1b. T1a: 150→149; T1b: 9→10.
    // 2026-06-17: Japan hokkaido + tohoku split solar→solar+wind (hokuriku left solar-only). Net +2 T1a live. T1a: 148→150; total: 175→177.
    // 2026-06-23: removed 12 broken Ontario per-plant regions (T1a). T1a: 172→160; total live: 199→187.
    // 2026-11-22: swpw-wind/swpw-solar estimated → live on SPP VER Curtailments
    // measured SWPW curtailment. T1a: 160→162; total live: 187→189.
    // 2026-12-24: ten Brazil hydro basins on ONS usable spill. T1a: 162→172.
    // The two halves of Itaipu (one of them `paraguay`, was estimated) split a
    // measured plant total by treaty. T1b: 26→28; total live: 189→201.
    // The same day: GB solar live → estimated, because nobody publishes how much
    // of it is cut. T1a: 172→170; total live: 201→199.
    // 2026-12-25: Germany's distribution grids, wind and solar: SMARD output
    // times the regulator's share. T1b: 28→30; total live: 199→201.
    // The same day: alberta-wind and alberta-solar live → estimated (quarterly
    // volumes), cyprus estimated → live (daily cuts). T1a: 170→169; total live: 201→200.
    // The same day: france-wind and france-solar T1a→T1b (RTE's volume at negative prices, spread over the hours).
    // The same day: PJM, BPA and New Zealand's wind, solar and geothermal live → estimated:
    // output only, because their loss rates had no source. T1a: 167→160; total live: 200→193.
    // The same day: Peru's hydro, wind and solar for the same reason. T1a: 160→158; T1b: 32→31; total live: 193→190.
    // The same day, Europe's flat rates: 10 rows T1a→T1b (Finland, Croatia, Romania and
    // Norway's wind on ACER's shares), austria-wind and austria-solar estimated→T1b,
    // 23 rows without a published figure and Greece's two T1a→estimated, and Belgium's and
    // Portugal's rows, hungary-solar (T1a) and switzerland (T1c) to T2.
    // T1a: 158→118; T1b: 31→43; T1c: 1→0; total live: 190→161.
    // The same day: new-zealand-hydro live → anchored (weekly spill report). T1a: 118→117; total live: 161→160.
    // The same day, labels that say what is behind a figure: 14 rows of live output × a
    // published rate T1a→T1b (MISO, ERCOT, New York, New England, South Africa), and 13
    // rows T1a→estimated: 11 with an assumed rate, and the hydro of Bosnia and Montenegro.
    // T1a: 117→90; T1b: 43→57; total live: 160→147.
    // 2026-12-26: Spain's islands (three rows) estimated→T1b, on the grid operator's monthly figures. T1b: 57→60; total live: 147→150.
    // 2026-12-27: Uruguay's wind and solar apart. T1a: 90→91; total live: 150→151.
    // 2026-12-29: 28 rows of 15 grids in the American West estimated→T1b, at their region's share
    // (market monitor of the California ISO). T1b: 60→88; total live: 151→179.
    // 2026-12-29: Chile's hydro on the operator's count, estimated→live, and Greece's two rows
    // on the operator's plans, estimated→T1b. T1a: 91→92, T1b: 88→90; total live: 179→182.
    expect(REGIONS.filter((r) => r.tier === "live").length).toBe(92);
    expect(REGIONS.filter((r) => r.tier === "live-domestic-anchored").length).toBe(90);
    expect(REGIONS.filter((r) => r.tier === "live-neighbour-anchored").length).toBe(0);
    expect(liveTotal).toBe(182);
  });

  it("locks the B4-Option-B sub-tier populations (post-B1 rerun 2026-04-26)", () => {
    // Per docs/proposals/b4-option-b-decision.md §"Post-B1 rerun":
    //   T1c (1 zone): switzerland (Czech rate, residual −35.5%)
    //   T1b (4 zones): italy-sardinia (+87.6%), netherlands (−73.0%),
    //                   baltics (−58.9%), italy-north-zone (−45.0%)
    // Phase 3a (2026-05-04): all 4 split into wind/solar per-fuel pairs.
    // Each pair inherits the T1b tier from the parent.
    // 2026-12-25: switzerland leaves T1c for a published volume of its own (T2).
    expect(REGIONS.find((r) => r.id === "switzerland")?.tier).toBe("anchored");
    // baltics retired 2026-05-04 (legacy Lithuania-only feed); see test above.
    for (const id of ["italy-sardinia-wind", "netherlands-wind", "italy-north-zone-wind"]) {
      expect(REGIONS.find((r) => r.id === id)?.tier, `${id} should be live-domestic-anchored`).toBe("live-domestic-anchored");
    }
    // old parent ids retired
    expect(REGIONS.find((r) => r.id === "baltics")).toBeUndefined();
    expect(REGIONS.find((r) => r.id === "italy-sardinia")).toBeUndefined();
    expect(REGIONS.find((r) => r.id === "netherlands")).toBeUndefined();
    expect(REGIONS.find((r) => r.id === "italy-north-zone")).toBeUndefined();
  });

  it("has 475 estimated (T3) regions", () => {
    // v0.6: +5 statics (Hawaii×3, Austria, Russia Murmansk) → 60 + 5 = 65.
    // Colombia removed pending live XM API access; no modelled fallback.
    // tier-routing fix (2026-04-25): -6 (brazil non-NE states promoted live).
    // Phase-2.6 (2026-04-26): peru, south-africa, ireland-republic, and
    // northern-ireland promoted from probe-only-static back to live as
    // their loaders were rewired to fetch real measured dispatch-down /
    // generation series (EirGrid DD-HH workbook, COES generation API,
    // Eskom Total_Hourly_Generation CSV). 62 - 4 = 58.
    // Phase-2.6 WA brief (2026-04-26): wa-swis promoted static → live via
    // AEMO WEM Facility SCADA daily JSON × 8% calibrated curtailment.
    // 58 - 1 = 57.
    // Phase-2.6 J brief (2026-04-26): japan promoted static → live via
    // Kyushu Electric area-demand CSV 5-min solar feed × 10% calibrated
    // curtailment. 57 - 1 = 56.
    // Phase-2.7 Pattern-D Latin-America bulk-add (2026-04-27): +16 new
    // T3-static rows. 56 + 16 = 72.
    // Phase-2.7 Pattern-D Africa bulk-add (2026-04-27): +26 T3-static rows
    // (Algeria, Angola, Benin, Botswana, Burkina Faso, Cabo Verde, Cameroon,
    // Congo DRC, Cote d'Ivoire, Eswatini, Gabon, Ghana, Madagascar, Malawi,
    // Mauritania, Mauritius, Mozambique, Nigeria, Rwanda, Senegal, Tanzania,
    // Togo, Tunisia, Uganda, Zambia, Zimbabwe). 72 + 26 = 98.
    // Chile Wind promoted static → live via measured CEN XLSX wind reductions.
    // 98 - 1 = 97.
    // Uruguay promoted static → live via ADME hourly Restricciones Operativas workbook.
    // 97 - 1 = 96.
    // Philippines promoted from research-only candidate to T3 static. 96 + 1 = 97.
    // Colombia added 2026-04-29 as T3-static hydro-seasonal. 97 + 1 = 98.
    // Nepal added 2026-04-30 as T3-static hydro-seasonal. 98 + 1 = 99.
    // Colombia promoted T3-static → T1b-live (Britta relay, 2026-04-30). 99 - 1 = 98.
    // Philippines split: 1 static → 2 statics (solar+wind). 98 + 1 = 99.
    // Florida added 2026-04-30 as T3-static solar. 99 + 1 = 100.
    // W2 China provinces (2026-05-02): 19 new T3-static regions. 100 + 19 = 119.
    // india-north renamed to india-rajasthan (live, T1a): 119 - 1 = 118.
    // India W2 (2026-05-02): india-south + india-west promoted to T1a live: 118 - 2 = 116.
    // Phase-2.7 misc (2026-05-03): +tva T3-estimated (Qatar/Kuwait go to tier="anchored"). 116 + 1 = 117.
    // Phase-2.7 Russia+China (2026-05-03): +5 T3-static. 117→120.
    // India W1/W2/W3 tier-honesty correction (2026-05-03): +6 → 126.
    // Phase 2 IRENA T3 anchors (2026-05-04): +11 T3-static regions
    // (albania, georgia, armenia, azerbaijan, uzbekistan, sri-lanka,
    // sudan, venezuela, laos, cambodia, myanmar). 126 + 11 = 137.
    // Phase 3a: static regions unchanged (no new T3 in this phase).
    // Phase 3c (2026-05-05): 11 T3 static mixed regions split into per-fuel
    // (gansu, ningxia, china-shanxi, china-jiangsu, china-hunan, china-hubei,
    // china-guizhou, china-chongqing, pakistan → wind/solar/hydro children).
    // Net: +11 T3 static. 137 + 11 = 148. (T3: removed 9 mixed, added 20 per-fuel)
    // Wait: 9 mixed removed, 20 per-fuel added = net +11. 137 + 11 = 148.
    // Phase 4-A (2026-05-05): +17 T3-static regions. 148 + 17 = 165.
    // Phase 4-B (2026-05-05): +26 T3-static regions. 165 + 26 = 191.
    // Phase 4-C (2026-05-05): +19 T3-static regions. 191 + 19 = 210.
    // Issue #62 (2026-05-06): add Palestine T3 static. 210 + 1 = 211.
    // 2026-05-10: japan-chubu/tepco/hokkaido downgraded live→estimated. +3. 205→208.
    // 2026-05-11: malta/lithuania/latvia reverted live→estimated. +3. 208→211.
    // 2026-06-06: serbia-solar + north-macedonia-solar reverted live→estimated. +2. 211→213.
    // 2026-06-07: norway-no5 reverted live→estimated (Statnett not reporting A75). +1. 213→214.
    // 2026-06-07: japan-tepco/chubu/hokkaido promoted estimated→live. -3. 214→211.
    // 2026-06-17: China fuel-splits + 6 India states (PR #203), all T3. +15. 211→226.
    // 2026-06-17: Chile/Colombia/DR/Ukraine T3 statics (PR #206). +5. 226→231.
    // 2026-06-17: Mexico split → mexico-solar + mexico-wind (both T3). +1. 231→232.
    // 2026-06-19: China provincial RE curtailment splits. inner-mongolia/qinghai/yunnan/tibet
    // converted single→per-fuel (estimated: 4 bare removed, 8 per-fuel added = net +4) +
    // sichuan/guangxi new wind+solar (+4). Net +8 estimated. 230 + 8 = 238.
    // Per-plant splits: AEMO + Ontario are T1a live (not estimated); Peru per-plant
    // was dropped in #247. = 238.
    // 2026-06-20: Peru per-plant re-added as 12 estimated regions (COES per-plant
    // generation × 2% national curtailment calibration; T3-modelled). 238 + 12 = 250.
    // 2026-06-20: Peru per-plant re-added as 12 estimated regions (COES per-plant
    // generation × 2% national curtailment calibration; T3-modelled). 238 + 12 = 250.
    // 2026-08-19: wacm removal was T2 not T3.
    // 2026-09-20: TSO-grid completeness unpublished grids. 249 − 4 (florida/tva/lithuania/latvia)
    // + 82 new T3 = 327.
    // 2026-10-19: India nationwide CEA residual (+6 estimated). 327 + 6 = 333.
    // 2026-10-19: india-gujarat T3 → T2 on NLDC REMC daily MU. 333 - 1 = 332.
    // 2026-10-19: india-rajasthan T3 → T2 on RRVPNL PDFs. 332 - 1 = 331.
    // 2026-11-18: qatar + kuwait unpublished grid markers (+2 estimated). 331 + 2 = 333.
    // 2026-11-18: quebec-wind added (T3). 333 + 1 = 334.
    // 2026-11-18: Canary Islands wind + solar, Balearic Islands solar (REE REData
    // daily generation, waste unpublished). 334 + 3 = 337.
    // 2026-11-18: corsica added (EDF SEI generation, waste unpublished). 337 + 1 = 338.
    // 2026-11-22: swpw-wind/swpw-solar estimated → live (SPP VER measured). 338 - 2 = 336.
    // 2026-12-18: spa-wind + spa-solar removed (hydro-only BA, #1174). 336 − 2 = 334.
    // 2026-12-24: paraguay estimated → live-domestic-anchored (half of Itaipu's
    // ONS usable spill). 334 − 1 = 333.
    // The same day: GB solar live → estimated, waste unpublished. 333 + 2 = 335.
    // 2026-12-25: ontario-hydro, kenya-wind and italy-hydro added, Alberta's two rows
    // live → estimated, cyprus estimated → live. 335 + 3 + 2 − 1 = 339.
    // The same day: the 86 rows for national fleets without one. 339 + 86 = 425.
    // The same day: China's hydro, 19 new rows and four that leave T2. 425 + 23 = 448.
    // The same day: 24 rows whose loss rate had no source, now output only: seven
    // live, 16 of the EIA-930 rows and russia-murmansk-wind. 448 + 24 = 472.
    // The same day: Peru's hydro, wind and solar, output only. 472 + 3 = 475.
    // The same day: 17 ENTSO-E rows without a published figure come in, Austria's two leave. 475 + 15 = 490.
    // The same day: so do Denmark's four and Türkiye's two, and Greece's two on monthly volumes. 490 + 8 = 498.
    // The same day: 11 rows with an assumed rate, and the hydro of Bosnia and Montenegro. 498 + 13 = 511.
    // 2026-12-26: Spain's islands leave, on the grid operator's monthly figures. 511 − 3 = 508.
    // 2026-12-26: Sweden's wind in four price areas goes to T2. 508 − 4 = 504.
    // The same day: 14 countries and territories without a row, and four fleets. 504 + 19 = 523.
    // 2026-12-27: the wind of six Chinese provinces. 523 + 6 = 529.
    // The same day: the output of twelve US grids without a row. 529 + 18 = 547.
    // The same day: Russia's wind farms. 547 + 1 = 548.
    // The same day: eight territories that Ember's table leaves out, and Orkney's wind. 548 + 9 = 557.
    // 2026-12-29: 28 rows of the American West leave, for T1b. 557 − 28 = 529.
    // 2026-12-29: Chile's hydro and Greece's two rows leave. 529 − 3 = 526.
    // 2026-12-30: five Indian states leave, on Grid-India's daily count. 526 − 5 = 521.
    expect(REGIONS.filter(r => r.tier === "estimated").length).toBe(521);
  });

  it("has 22 anchored regions", () => {
    // 2026-08-03: india-maharashtra promoted estimated -> anchored on measured
    // MSLDC Monthly Curtailment Reports (33.28 GWh across 15 published months).
    // T2 rather than T1 because MSLDC publishes monthly, lags 1-2 months and
    // skips months; see docs/validation/india-maharashtra.md.
    // 2026-08-19: removed wacm-wind + wacm-solar (dead EIA-930 respondent,
    // retired 2026-04-01, permanently 0.0 TWh/30d). 18 EIA-930 US BAs -> 16. 25 -> 23.
    // 2026-09-20: Austria APG left T2 (generation unpublished on ENTSO A75). 23 -> 22.
    // 2026-10-19: india-gujarat promoted estimated -> anchored on measured
    // Grid-India NLDC REMC daily VRE MU (1.291 TWh / 602 days, ~0.78 TWh/yr). 22 -> 23.
    // 2026-10-19: india-rajasthan promoted estimated -> anchored on measured
    // RRVPNL re-curtailment PDFs (0.052 TWh Jan–May 2026, not annualised). 23 -> 24.
    // 2026-12-25: hydro in Hunan, Hubei, Guizhou and Chongqing left T2, because the
    // bulletin that the rows cited does not have their volumes. 24 -> 20.
    // The same day: two German rows for cuts at negative prices, on a paper's volumes.
    // The same day: the 16 EIA-930 US rows and russia-murmansk-wind left T2, because
    // no document has their rates. 22 -> 5.
    // The same day: cuts at low prices on published volumes, three new rows (Spain and
    // Finland) and four that had a flat rate (Belgium, Switzerland, hungary-solar). 5 -> 12.
    // The same day: Portugal's two rows on an association's counts. 12 -> 14.
    // The same day: new-zealand-hydro left T1a, for the spill in a consultancy's weekly report. 14 -> 15.
    // The three Indian states stay, all on Grid-India's daily count since that day.
    // 2026-12-26: Sweden's wind in four price areas, on a study's volume for 2025. 15 -> 19.
    // 2026-12-27: stops at low prices in Great Britain, Poland and Austria, on Montel's counts. 19 -> 22.
    // 2026-12-30: five more Indian states on Grid-India's daily count, with its emergency cuts. 22 -> 27.
    expect(REGIONS.filter(r => r.tier === "anchored").length).toBe(27);
  });

  it("keeps remaining mixed rows explicit so no new bundled curtailment slips in", () => {
    const allowedBundledBacklog = new Set([
      // Phase 3c: still mixed (insufficient per-fuel sourcing)
      "china-guangdong", "china-zhejiang", "china-fujian", "china-tianjin",
      // India: the daily count and the output sheets of a state have wind and solar, and
      // the national totals are not split by fuel for every month
      "india-gujarat", "india-maharashtra", "india-rajasthan",
      "india-andhra-pradesh", "india-karnataka", "india-kerala", "india-madhya-pradesh", "india-tamil-nadu", "india-telangana",
      "india-grid-india",
      // Grid markers for several fuels, waste unpublished
      "morocco", "azerbaijan", "sri-lanka", "taiwan", "manitoba", "cuba", "rwanda",
      "aruba", "curacao", "caribbean-netherlands", "aland", "saint-helena",
      // 2026-09-20 unpublished grid markers (no public fuel split)
      "alaska-railbelt", "new-brunswick", "nunavut",
      // The operators' counts of lost wind and solar are not split by fuel
      "argentina", "dominican-republic", "hawaii-oahu", "hawaii-maui", "hawaii-island", "honduras",
      // The EIA has one hourly series for Avangrid's wind and solar farms. Waste unpublished.
      "avrn",
      // EDF SEI islands: one row per island carrying solar + wind + hydro
      // generation summed. No curtailment is bundled: waste is unpublished.
      "corsica", "reunion", "guadeloupe", "martinique", "french-guiana",
    ]);

    const mixedIds = REGIONS.filter((r) => r.kind === "mixed").map((r) => r.id).sort();
    expect(mixedIds).toEqual([...allowedBundledBacklog].sort());
    expect(mixedIds).not.toContain("alberta");
    expect(mixedIds).not.toContain("ontario");
    expect(mixedIds).not.toContain("aemo-nsw");
    expect(mixedIds).not.toContain("aemo-vic");
    expect(mixedIds).not.toContain("aemo-qld");
    expect(mixedIds).not.toContain("aemo-sa");
    expect(mixedIds).not.toContain("aemo-tas");
    expect(mixedIds.some((id) => id.startsWith("brazil-"))).toBe(false);
  });

  it("all region ids are unique and kebab-case", () => {
    const ids = REGIONS.map(r => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      // Kebab-case; digits permitted in non-leading segments
      // (e.g. norway-no1..no5 for ENTSO-E bidding-zone codes).
      expect(id).toMatch(/^[a-z]+(-[a-z0-9]+)*$/);
    }
  });

  it("all lat/lon values are in range", () => {
    for (const r of REGIONS) {
      expect(r.lat).toBeGreaterThanOrEqual(-90);
      expect(r.lat).toBeLessThanOrEqual(90);
      expect(r.lon).toBeGreaterThanOrEqual(-180);
      expect(r.lon).toBeLessThanOrEqual(180);
    }
  });

  it("includes the new live regional expansions", () => {
    expect(REGIONS.find(r => r.id === "aemo-nsw")).toBeUndefined();
    for (const id of [
      "aemo-nsw-wind", "aemo-nsw-solar",
      "aemo-vic-wind", "aemo-vic-solar",
      "aemo-qld-wind", "aemo-qld-solar",
      "aemo-sa-wind", "aemo-sa-solar",
      "aemo-tas-wind", "aemo-tas-solar",
    ]) {
      expect(REGIONS.find(r => r.id === id)).toBeDefined();
    }
    expect(REGIONS.find(r => r.id === "brazil-rn")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "brazil-rn-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "brazil-rn-solar")).toBeDefined();
    expect(REGIONS.find(r => r.id === "ercot-west")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "ercot-west-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "ercot-west-solar")).toBeDefined();
    expect(REGIONS.find(r => r.id === "ercot-east-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "ercot-east-solar")).toBeDefined();
    // n-norway replaced by Norway NO1-NO5 split in europe-expansion;
    // see the dedicated test block below.
    expect(REGIONS.find(r => r.id === "n-norway")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "ontario-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "ontario-solar")).toBeDefined();
    expect(REGIONS.find(r => r.id === "alberta-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "alberta-solar")).toBeDefined();
    // Ireland split in v0.6; see coverage-audit test block below.
    expect(REGIONS.find(r => r.id === "ireland")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "peru")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "peru-hydro")).toBeDefined();
    expect(REGIONS.find(r => r.id === "peru-solar")).toBeDefined();
    expect(REGIONS.find(r => r.id === "peru-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "south-africa-solar")).toBeDefined();
    expect(REGIONS.find(r => r.id === "south-africa-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "poland-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "poland-solar")).toBeDefined();
    // turkey split into turkey-wind + turkey-solar in Phase 3c
    expect(REGIONS.find(r => r.id === "turkey")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "turkey-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "turkey-solar")).toBeDefined();
    expect(REGIONS.find(r => r.id === "greece-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "greece-solar")).toBeDefined();
    expect(REGIONS.find(r => r.id === "romania-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "romania-solar")).toBeDefined();
    expect(REGIONS.find(r => r.id === "italy-north-zone-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "italy-north-zone-solar")).toBeDefined();
    expect(REGIONS.find(r => r.id === "italy-sicily-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "italy-sicily-solar")).toBeDefined();
    expect(REGIONS.find(r => r.id === "italy-sardinia-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "italy-sardinia-solar")).toBeDefined();
    expect(REGIONS.find(r => r.id === "belgium-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "belgium-solar")).toBeDefined();
    // Denmark split in v0.6; see coverage-audit test block below.
    expect(REGIONS.find(r => r.id === "denmark")).toBeUndefined();
    // new-zealand split into new-zealand-wind/solar/geo in Phase 3c
    expect(REGIONS.find(r => r.id === "new-zealand")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "new-zealand-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "new-zealand-solar")).toBeDefined();
    expect(REGIONS.find(r => r.id === "new-zealand-geo")).toBeDefined();
    // denmark-west/denmark-east now exist as v0.6 split regions.
  });

  it("includes the v1f regional expansion", () => {
    for (const id of [
      "sweden-north",
      "sweden-south-wind", "sweden-south-solar",
      "portugal-wind", "portugal-solar",
      "argentina",
      "uruguay",
      "paraguay",
      "mexico-solar", "mexico-wind",
      "japan-kyushu",
      "vietnam",
      "thailand",
      "india-rajasthan",
      "cyprus",
      "ethiopia",
    ]) {
      expect(REGIONS.find(r => r.id === id)).toBeDefined();
    }
  });

  it("includes the v1h Gemini-probe expansion", () => {
    for (const id of [
      "ukraine",
      "hungary-wind", "hungary-solar",
      "czech-republic-wind", "czech-republic-solar",
      "bulgaria-wind", "bulgaria-solar",
      // baltics retired 2026-05-04 — legacy Lithuania-only feed replaced by
      // separate lithuania/latvia/estonia regions. Estonia split per-fuel
      // 2026-06-17 (estonia → estonia-wind + estonia-solar, both live T1a).
      "estonia-wind", "estonia-solar",
      "kazakhstan",
      "honduras",
      "jeju",
    ]) {
      expect(REGIONS.find(r => r.id === id)).toBeDefined();
    }
  });

  it("includes the v1k global fallback expansion", () => {
    for (const id of [
      "wa-swis-solar",
      "wa-swis-wind",
      "nt-pilbara",
      "indonesia",
      "malaysia",
      "philippines-solar",
      "philippines-wind",
      // south-korea split per-fuel 2026-06-17 (anchor split, both T3 modelled).
      "south-korea-solar", "south-korea-wind",
      "russia-mainland",
      "taiwan",
      "jordan",
      "saudi-solar",
      "uae",
      "oman",
      "israel",
    ]) {
      expect(REGIONS.find(r => r.id === id)).toBeDefined();
    }
  });

  it("includes the v1m Africa curtailment research expansion", () => {
    for (const id of ["kenya", "egypt", "morocco", "namibia"]) {
      expect(REGIONS.find(r => r.id === id)).toBeDefined();
    }
    // Geothermal steam vented at night. It was filed under hydro until 2026-12-25.
    expect(REGIONS.find(r => r.id === "kenya")?.kind).toBe("geo");
  });

  it("includes the v1o US ISO expansion", () => {
    // Phase 3b: US ISOs split into per-fuel (wind/solar) children.
    // nyiso-zones-d-e and iso-ne-maine-vermont kept as wind-only carve-outs.
    // SPP counts what it curtails. MISO's rows are output × its market monitor's rates.
    for (const [id, tier] of [
      ["miso-wind", "live-domestic-anchored"], ["miso-solar", "live-domestic-anchored"],
      ["spp-wind", "live"], ["spp-solar", "live"],
    ]) {
      const region = REGIONS.find(r => r.id === id);
      expect(region).toBeDefined();
      expect(region?.tier).toBe(tier);
    }
    // Output only since December 2026: neither the operator nor its monitor gives a volume.
    for (const id of ["pjm-wind", "pjm-solar"]) expect(REGIONS.find(r => r.id === id)?.tier).toBe("estimated");
    // BPA is in the western market, whose monitor counts the loss by region.
    for (const id of ["bpa-wind", "bpa-solar"]) expect(REGIONS.find(r => r.id === id)?.tier).toBe("live-domestic-anchored");
    expect(REGIONS.find(r => r.id === "miso")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "pjm")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "spp")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "bpa")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "nyiso")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "iso-ne")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "nyiso-zones-d-e")).toBeDefined();
    expect(REGIONS.find(r => r.id === "iso-ne-maine-vermont")).toBeDefined();
  });

  it("includes the v1p porcupine fill", () => {
    // brazil-mg/sp/mt/go/pr/rs were originally added here as static
    // fallbacks; on 2026-04-25 they were reclassified live because the
    // brazil-ne loader actually emits them. The no-bundled-curtailment split
    // now exercises their wind/solar children in the dedicated test below.
    for (const id of [
      // inner-mongolia/qinghai/yunnan/tibet split single→per-fuel (2026-06-19);
      // originals removed, children asserted below.
      "inner-mongolia-wind",
      "inner-mongolia-solar",
      "qinghai-wind",
      "qinghai-solar",
      "yunnan-wind",
      "yunnan-solar",
      "tibet-wind",
      "tibet-solar",
      // india-south + india-west promoted to T1a live in India W2 (2026-05-02).
      "india-east",
      "iran",
      "iraq-mainland",
      "kurdistan",
      "bangladesh",
      "mongolia",
      "british-columbia",
      "quebec",
      "manitoba",
      "saskatchewan",
    ]) {
      const region = REGIONS.find(r => r.id === id);
      expect(region).toBeDefined();
      expect(region?.tier).toBe("estimated");
    }
    // Phase 3c: gansu/ningxia/pakistan split into per-fuel — originals removed
    expect(REGIONS.find(r => r.id === "gansu")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "ningxia")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "pakistan")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "gansu-wind")?.tier).toBe("estimated");
    expect(REGIONS.find(r => r.id === "ningxia-wind")?.tier).toBe("estimated");
    expect(REGIONS.find(r => r.id === "pakistan-wind")?.tier).toBe("estimated");
    // 2026-06-19: inner-mongolia/qinghai/yunnan/tibet split into per-fuel — originals removed
    expect(REGIONS.find(r => r.id === "inner-mongolia")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "qinghai")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "yunnan")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "tibet")).toBeUndefined();
    // sichuan-wind/solar + guangxi-wind/solar added new (sichuan-hydro region stays)
    expect(REGIONS.find(r => r.id === "sichuan-wind")?.tier).toBe("estimated");
    expect(REGIONS.find(r => r.id === "guangxi-wind")?.tier).toBe("estimated");
  });

  it("Brazilian non-NE state fuel children are live (sourced from the same ONS feed as brazil-ne)", () => {
    // The brazil-ne loader's STATE_TO_REGION map emits named Brazilian
    // states from the ONS hourly CSV. The 6 non-NE states were
    // incorrectly held as static fallbacks until the 2026-04-25 fix.
    for (const parentId of [
      "brazil-mg",
      "brazil-sp",
      "brazil-mt",
      "brazil-go",
      "brazil-pr",
      "brazil-rs",
    ]) {
      expect(REGIONS.find(r => r.id === parentId)).toBeUndefined();
      for (const fuel of ["wind", "solar"]) {
        const region = REGIONS.find(r => r.id === `${parentId}-${fuel}`);
        expect(region).toBeDefined();
        expect(region?.tier).toBe("live");
      }
    }
  });

  it("includes the northern Brazil ONS refinements", () => {
    for (const parentId of ["brazil-paraiba", "brazil-maranhao"]) {
      expect(REGIONS.find(r => r.id === parentId)).toBeUndefined();
      for (const fuel of ["wind", "solar"]) {
        const region = REGIONS.find(r => r.id === `${parentId}-${fuel}`);
        expect(region).toBeDefined();
        expect(region?.tier).toBe("live");
      }
    }
    expect(REGIONS.find(r => r.id === "brazil-other")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "brazil-other-wind")?.name).toBe("Brazil Other ONS States Wind");
    expect(REGIONS.find(r => r.id === "brazil-other-solar")?.name).toBe("Brazil Other ONS States Solar");
  });

  it("includes Colombia as T1b live-domestic-anchored hydro (vertimientos hidráulicos)", () => {
    // Colombia promoted from T3-static to T1b-CSV loader on 2026-04-30.
    // Reclassified from T1a ("live") to T1b ("live-domestic-anchored") on
    // 2026-05-02: the XM API is geoblocked outside Colombia, so live data
    // reaches the loader via a committed CSV relay (Britta cron 18:30 UTC)
    // or, when reachable, a direct POST to servapibi.xm.com.co/daily.
    // The ENSO-cycle range (0.53–13.12 TWh/yr) exceeds the ±15% T1a envelope,
    // making the ±50% T1b empirical envelope the honest representation.
    const col = REGIONS.find(r => r.id === "colombia");
    expect(col).toBeDefined();
    expect(col?.tier).toBe("live-domestic-anchored");
    expect(col?.kind).toBe("hydro");
  });

  it("includes the v0.6 Codex global-coverage-audit splits and additions", () => {
    // 5 aggregates split into 10 sub-zones. The three island pairs are
    // tier:"live" — the Ireland pair was briefly demoted on 2026-04-25 when its
    // loader was probe-only, then re-promoted on 2026-04-26 once the loader was
    // rewired to fetch the EirGrid/SONI DD-HH half-hourly workbook
    // (measured dispatch-down, split 58/42 ROI/NI at fetch time). The two
    // American pairs are output × a published rate, so T1b since 2026-12-25.
    const livePairs: Array<[string, string, string]> = [
      ["iso-ne-maine-vermont", "iso-ne-rest-wind", "live-domestic-anchored"],
      ["nyiso-zones-d-e", "nyiso-rest-wind", "live-domestic-anchored"],
      ["gb-scotland-wind", "gb-england-wales-wind", "live"],
      ["ireland-republic-wind", "ireland-republic-solar", "live"],
      ["northern-ireland-wind", "northern-ireland-solar", "live"],
    ];
    for (const [a, b, tier] of livePairs) {
      for (const id of [a, b]) {
        const region = REGIONS.find(r => r.id === id);
        expect(region, `missing split region ${id}`).toBeDefined();
        expect(region?.tier, id).toBe(tier);
      }
    }

    // 5 new non-live regions — Hawaii 3-island system, Austria + Russia Murmansk wind.
    for (const id of ["hawaii-oahu", "hawaii-maui", "hawaii-island", "russia-murmansk-wind"]) {
      const region = REGIONS.find(r => r.id === id);
      expect(region, `missing estimated region ${id}`).toBeDefined();
      expect(region?.tier).toBe("estimated");
    }
    expect(REGIONS.find(r => r.id === "austria")).toBeUndefined();
    // Without a waste figure until 2026-12-25, on ACER's national share since then.
    expect(REGIONS.find(r => r.id === "austria-wind")?.tier).toBe("live-domestic-anchored");
    expect(REGIONS.find(r => r.id === "austria-solar")?.tier).toBe("live-domestic-anchored");

    // Former aggregate ids must now be absent.
    for (const id of ["ireland", "iso-ne", "nyiso", "north-sea", "denmark"]) {
      expect(REGIONS.find(r => r.id === id), `old aggregate ${id} should be removed`).toBeUndefined();
    }

    expect(REGIONS.find(r => r.id === "russia-murmansk-wind")?.kind).toBe("wind");
    // Hawaiian Electric counts the lost wind and solar of each island together.
    for (const id of ["hawaii-oahu", "hawaii-maui", "hawaii-island"]) expect(REGIONS.find(r => r.id === id)?.kind, id).toBe("mixed");
  });

  it("includes the 2026-04-24 Norway 5-zone split and Switzerland", () => {
    // Norway split into per-fuel entries (NO1–NO4 each get hydro+wind; NO5 stays hydro).
    // Phase 3c: norway-no1..no4 replaced by norway-no{1..4}-hydro + norway-no{1..4}-wind.
    for (const id of [
      "norway-no1-hydro", "norway-no1-wind",
      "norway-no2-hydro", "norway-no2-wind",
      "norway-no3-hydro", "norway-no3-wind",
      "norway-no4-hydro", "norway-no4-wind",
    ]) {
      const region = REGIONS.find(r => r.id === id);
      expect(region, `missing Norway zone ${id}`).toBeDefined();
      // 2026-12-26: wind is on ACER's national share, hydro has no figure for its spill.
      expect(region?.tier).toBe(region?.kind === "wind" ? "live-domestic-anchored" : "estimated");
      expect(region?.country).toBe("NOR");
    }
    const no5 = REGIONS.find(r => r.id === "norway-no5");
    expect(no5, "missing norway-no5").toBeDefined();
    expect(no5?.tier).toBe("estimated");
    expect(no5?.country).toBe("NOR");
    expect(REGIONS.find(r => r.id === "n-norway")).toBeUndefined();
    expect(REGIONS.find(r => r.id === "norway-no1")).toBeUndefined();

    // Switzerland was the only T1c region until 2026-12-25, on the Czech rate.
    // It counts Montel's volume of unsold offers at zero prices since then.
    const switzerland = REGIONS.find(r => r.id === "switzerland");
    expect(switzerland).toBeDefined();
    expect(switzerland?.tier).toBe("anchored");
    expect(switzerland?.kind).toBe("solar");
    expect(switzerland?.country).toBe("CHE");
  });

  it("includes the Japan W1 per-utility batch (2026-05-02)", () => {
    // japan (Kyushu only) renamed to japan-kyushu; 8 new T1a live loaders added.
    // Originally all 10 were tier:"live" (T1a); chubu/hokkaido/tepco downgraded to
    // "estimated" on 2026-05-10 (upstream endpoint issues — see loader comments).
    expect(REGIONS.find(r => r.id === "japan")).toBeUndefined();
    // 7 solar-only utilities still tier:"live" kind:"solar".
    // japan-hokkaido + japan-tohoku split into solar/wind (2026-06-17); japan-hokuriku
    // stays solar-only (current wind curtailment 13 MWh/30d — below the noise floor).
    for (const id of [
      "japan-kyushu",
      "japan-chugoku",
      "japan-kansai",
      "japan-okinawa",
      "japan-shikoku",
      "japan-tepco",
      "japan-chubu",
    ]) {
      const region = REGIONS.find(r => r.id === id);
      expect(region, `missing Japan utility ${id}`).toBeDefined();
      expect(region?.tier, `${id} should be live`).toBe("live");
      expect(region?.kind, `${id} should be solar`).toBe("solar");
      expect(region?.country, `${id} country should be JPN`).toBe("JPN");
    }
    // 2026-06-17: hokkaido/tohoku/hokuriku each split into solar+wind (measured wind material).
    for (const [id, kind] of [
      ["japan-hokkaido-solar", "solar"],
      ["japan-hokkaido-wind",  "wind"],
      ["japan-tohoku-solar",   "solar"],
      ["japan-tohoku-wind",    "wind"],
    ] as [string, string][]) {
      const region = REGIONS.find(r => r.id === id);
      expect(region, `missing Japan per-fuel region ${id}`).toBeDefined();
      expect(region?.tier, `${id} should be live`).toBe("live");
      expect(region?.kind, `${id} should be ${kind}`).toBe(kind);
      expect(region?.country, `${id} country should be JPN`).toBe("JPN");
    }
    // Aggregate IDs must not exist any more.
    expect(REGIONS.find(r => r.id === "japan-hokkaido"), "japan-hokkaido aggregate must be removed").toBeUndefined();
    expect(REGIONS.find(r => r.id === "japan-tohoku"),   "japan-tohoku aggregate must be removed").toBeUndefined();
  });

  it("includes the expansion-push new regions (Chile hydro, Colombia wind+solar, DR wind, Ukraine wind)", () => {
    // Chile hydro — the operator's monthly workbook, by plant and hour
    const chileHydro = REGIONS.find(r => r.id === "atacama-hydro");
    expect(chileHydro).toBeDefined();
    expect(chileHydro?.tier).toBe("live");
    expect(chileHydro?.kind).toBe("hydro");
    expect(chileHydro?.country).toBe("CHL");

    // Colombia wind — La Guajira corridor; estimated from XM system-wide vertimientos
    const colWind = REGIONS.find(r => r.id === "colombia-wind");
    expect(colWind).toBeDefined();
    expect(colWind?.tier).toBe("estimated");
    expect(colWind?.kind).toBe("wind");
    expect(colWind?.country).toBe("COL");

    // Colombia solar — growing utility PV; estimated from XM system-wide vertimientos
    const colSolar = REGIONS.find(r => r.id === "colombia-solar");
    expect(colSolar).toBeDefined();
    expect(colSolar?.tier).toBe("estimated");
    expect(colSolar?.kind).toBe("solar");
    expect(colSolar?.country).toBe("COL");

    // Dominican Republic wind — OC does not fuel-split; unpublished empty row
    const drWind = REGIONS.find(r => r.id === "dominican-republic-wind");
    expect(drWind).toBeDefined();
    expect(drWind?.tier).toBe("estimated");
    expect(drWind?.kind).toBe("wind");
    expect(drWind?.country).toBe("DOM");

    // Ukraine wind — Ember 2024: ~40% wind / 60% solar split; estimated 0.5 TWh/yr
    const ukrWind = REGIONS.find(r => r.id === "ukraine-wind");
    expect(ukrWind).toBeDefined();
    expect(ukrWind?.tier).toBe("estimated");
    expect(ukrWind?.kind).toBe("wind");
    expect(ukrWind?.country).toBe("UKR");

    // Existing regions still present
    expect(REGIONS.find(r => r.id === "atacama")).toBeDefined();
    expect(REGIONS.find(r => r.id === "chile-wind")).toBeDefined();
    expect(REGIONS.find(r => r.id === "colombia")).toBeDefined();
    expect(REGIONS.find(r => r.id === "dominican-republic")).toBeDefined();
    expect(REGIONS.find(r => r.id === "ukraine")).toBeDefined();
  });
});
