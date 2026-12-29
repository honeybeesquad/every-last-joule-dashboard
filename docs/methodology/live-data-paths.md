# Live-data path patterns — measured-DD vs live-shape × rate proxy

Last updated: 2026-12-25 · Owner: Claude (BRRRRR mode reconciliation finding) · Paper sections: §2.2 Live-data path; §2.4 Calibration anchors; §4.2 Validation against publisher anchors.

**Changed on 2026-12-25: Path B is T1b, not T1a.** Until then a live output × the grid operator's own rate counted as T1a, like a measured loss, and the site called both "Measured". The one shows what the operator counted. The other is a fixed share of the output, the same in every hour, and in a quiet or a stormy month it can be far off. A reader could not tell them apart. T1a now means that the operator's own figures show the loss (Path A). The three tests below decide between T1b and T3.

## Why this exists

Phase 2.6 (commit `82b5496`, merged at `7b995b1` on 2026-04-26) promoted Ireland (`ireland-republic`, `northern-ireland`), Peru (`peru`), and South Africa (`south-africa`) from T3 probe-only-static back to T1a-live-tso. All four regions now emit live, measured snapshots from real upstream feeds — but they get there via **two methodologically distinct paths**, and a Scientific Data reviewer is going to ask which one a given region uses and why both counted as T1a then.

This doc names the two paths, lists every currently-live region under each, and documents the rule for when the second path is and is not good enough for T1b. It also tags the resolution of an inline-comment contradiction in `scripts/lib/tier-resolution.ts` that survived the Phase 2.6 promotion: the table comments still described those regions as "demoted to static, probe-only" until this commit cleaned them up.

## The two paths

### Path A — measured dispatch-down (gold standard)

The TSO publishes its own dispatch-down register, and the loader consumes that register directly. The hourly profile is what the TSO told the public it actually curtailed. No external rate, no anchor multiplication, no inferred shape.

Loader pattern:

1. `probe()` — verify the publisher endpoint is reachable.
2. Fetch the published dispatch-down series (CSV, XML, JSON, or downloadable workbook) for the trailing 30 days, half-hourly or hourly.
3. Parse to `CurtailmentPoint[]` with no scaling, and keep the newest 30 days (`thirtyDayWindow`). A register lists only the intervals with a cut, so add a zero for every other one (`zeroFilledPoints`): `timeOfDayAverageGW` divides by the points it is given.
4. Compose the `RegionData` with `measuredWasteRegion`, which also tells a quiet month from a feed that has stopped.
5. Wrap in `withFallback({ regionTier: "live", … })` so the snapshot carries `confidenceTier: "T1a-live-tso"`.

The validation question — "is the dataset's monthly rollup close to the publisher's annual figure?" — reduces to "did we sum the publisher's own data correctly?" The Δ% in Figure 2 of the paper is bounded by aggregation/timezone arithmetic, not by methodology.

Reference loaders: `src/data/germany-curtailment.json.ts` (netztransparenz measured volumes, divided between wind and solar by SMARD's output), `src/data/gb-wind.json.ts` (NESO accepted bids), `src/data/spain-grid-cuts.json.ts` (REE redispatch files), `src/data/poland-curtailment.json.ts` (PSE redispatch report), `src/data/ireland.json.ts` (EirGrid/SONI DD-HH workbook).

### Path B — live renewable-generation shape × external calibration rate

The TSO does not publish a dispatch-down series in any unauthenticated, machine-readable form. The loader instead fetches the live renewable-generation shape (wind + solar half-hourly MW) and multiplies it by a fixed calibration rate derived from a separate published annual curtailment anchor. The shape is real and live; the magnitude is rate-anchored.

Loader pattern:

1. `probe()` — verify the publisher endpoint is reachable.
2. Fetch live renewable generation MW (per-fuel half-hourly or hourly).
3. Multiply by a hard-coded calibration rate `r ∈ (0, 1)` chosen so that the 30-day rollup × 12 ≈ the published annual curtailment anchor for the region.
4. Compose `RegionData` from the resulting series.
5. Wrap in `withFallback({ regionTier: "live-domestic-anchored", … })`, so the snapshot carries `confidenceTier: "T1b-live-domestic-anchored"` and a band of ±50%.

The calibration rate is a per-loader constant. It is documented in the loader's `sourceNote` and traces to a specific published number in `scripts/validation/external-anchors.json`.

Reference loaders:
- Peru was the first one, at **2%** of the country's hydro, wind and solar. It is no longer a Path-B loader: since 2026-12-25 its rows show their output and no waste figure (`src/data/peru-output.json.ts`), because the anchor of the 2%, "about 0.8 TWh a year", has no document. The claims that the operator grants for energy not fed in (71.63 MWh at Repartición in February 2026, 3.904 at Majes in November 2025) are single events and give no rate.
- `src/data/eskom.json.ts` — Eskom Data Portal `Total_Hourly_Generation.csv`. Live wind + PV + CSP + other-RE × **18.7%** rate: the 2,580 GWh of excess energy that the grid company (NTCSA) counted from January to September 2026, over the output. Until 2026-12-25 it was 12%, from a figure of 4,363 GWh that the report it cited does not contain.

## When is Path B acceptable as T1b?

A reviewer's first instinct is "Path B is just a live-shape × number; how is that not modelled?" The answer turns on three tests.

**Test 1 — the shape is real.** The hourly shape comes from a live, measured generation series, not from a typical-shape Gaussian or a calibrated wind-shape archetype. More wind means more wind to curtail, so a generation shape × constant is the simplest model of the hours. It is not always a good one. Held against the hours that five operators counted in 2025, it has 5% of the energy at the wrong hour of the day for Great Britain's wind, 16% to 33% for solar, and 19% to 68% for wind in the four grids with a lot of solar power, where wind is lost when the sun fills the grid (`docs/research/2026-12-26-hours-of-the-loss.md`). So a Path-B row's volume can be trusted more than its hours. T3 modelled regions, by contrast, derive the shape from a typical-day archetype with no live element — that's the difference.

**Test 2 — the rate has a TSO-published numerator.** If the rate is back-derived from a number the TSO itself signed (like the excess energy in NTCSA's yearly outlook), the rate is a TSO-provenance proxy. If the rate is back-derived from a third-party Ember/IRENA estimate, that's T2/T3 territory. If no document has the rate, it is T3.

**Test 3 — Δ% vs anchor is bounded.** Because the rate was *chosen* to match the annual anchor, the validation Δ% is bounded by the noise in the live generation shape × any year-over-year drift in the underlying curtailment rate. When this was written, the bound was < 15% for Peru and South Africa over the trailing 30-day window — within the band that T1a has (±15% / 2σ). It does not hold for South Africa now; see below. T1b's band of ±50% leaves room for such a drift.

If all three tests pass, Path B counts as T1b. If any one fails, the loader belongs in T2 (calibrated annual) or T3 (modelled).

## When is Path B NOT acceptable as T1b?

Three failure modes turn Path B into something weaker than T1b:

1. **Shape is synthetic, not live.** If the loader falls back to `buildTypicalSolarRegion` or similar because the live endpoint is down, the result is no longer Path B — it's T3-modelled with a sourceNote claiming it was live. The `withFallback` cache must be honest about whether the snapshot was live-fetched or replayed from disk; this is enforced by `sourceStatus: "live" | "cached" | "fallback"` in the snapshot envelope.
2. **Rate has no TSO numerator.** If the only published curtailment number for a region is from Ember or IRENA — both of which derive curtailment econometrically from observed generation vs expected — then a Path-B loader is a **double-counted estimate**: the rate already encodes a generation-shape inference, and we then multiply it by another generation shape. That collapses to T2-calibrated, not T1b.
3. **Rate drifts year-over-year by > 30%.** If the TSO's published anchor for 2024 is materially different from 2023 (e.g. Eskom load-shedding regimes change the renewable-curtailment fraction), then the rate is not a stable constant and Path B becomes a 12-month-stale model. In that case the loader should publish a `rate_year` field and the validation script should check rate × 12 against the *correct year's* anchor.

Peru and South Africa were recorded here as passing all three tests on 2026-04-26. A Path-B loader is checked again each time its anchor is refreshed.

**Peru, 2026-12-25.** It did not pass Test 2: no document has the anchor of its rate. Its rows say "unpublished" now.

**South Africa, 2026-12-25.** It meets the third failure mode: the volume went from 307 GWh in 2024 to 2,580 GWh in nine months of 2026. The rate now comes from those nine months, so it is as current as the published figures allow, and it needs a new look with every outlook. The region is T1b now, with ±50%, like every Path-B loader.

**Ontario, Western Australia, Norway's hydro and Sweden, 2026-12-25.** Eleven rows do not pass Test 2: no document has their rates (8% for Western Australia, 1.5% to 8% in Norway, 4% and 2% in Ontario, 1% to 7% in Sweden). They are T3. Since 2026-12-26 Norway's four show their output and count no waste. Since 2026-12-26 Sweden's wind goes by a study's volume and the price, which makes it T2, and the solar of SE4 shows its output and counts no waste. Since 2026-12-26 the four of Ontario and Western Australia show their output and count no waste.

## Catalogue — the live tiers by path

The 92 <!-- tier-counts:T1a --> regions resolving to `T1a-live-tso` (golden tally from `scripts/ci/golden/tier-counts.json`) are all on Path A. The 90 <!-- tier-counts:T1b --> in `T1b-live-domestic-anchored` split into seven:

| Path | Tier | Count | Regions | Where the volume is from |
|---|---|---|---|---|
| **Path A — measured** | T1a | 92 | Brazil, AEMO states and plants, Japan's ten areas, Ireland and Northern Ireland, Spain, Poland, Chile, California, the two SPP balancing authorities, wind in Great Britain, Cyprus, Uruguay | The operator's own count, by the hour or the day |
| **A measured count, split by an estimate** | T1b | 10 | Germany's four transmission grids (a count without a split by fuel), the two halves of Itaipu | The operator's own count |
| **The operator's hourly count, split by an estimate, and output × a rate for the hours before 19 December 2026** | T1b | 4 | Texas (ERCOT) | The operator's hourly files, and its record of every plant |
| **A plan for each day, split by an estimate** | T1b | 2 | Greece (what the plans tell plants to leave out, by the quarter-hour, without a split by fuel) | The operator's own plans |
| **A measured count of more than the loss** | T1b | 1 | Colombia (all the water spilled, also what the turbines could not have used) | The operator's own count |
| **Path B — live output × a rate** | T1b | 68 | Italy's zones, fifteen grids of the American West, MISO, New York, New England, Germany's distribution grids, Finland, Romania, Croatia, Austria, Norway's wind, South Africa, the Canary Islands | A regulator's, market monitor's, operator's or ACER's count for a month, a quarter or a year |
| **A volume spread over the hours with a low price** | T1b | 4 | France, the Netherlands | The operator's count for a half-year, and Energieopwek.nl's for a quarter |
| **A count for a calendar month, held until the next one is out** | T1b | 1 | The Balearic Islands' solar | The operator's own count |

The split was made on 2026-12-25 from each loader's method. Spain's islands came in the day after, and Chile's hydro and Greece on 2026-12-29. T1a had 167 rows on the morning of that day. Most left it because a flat rate stood in for a count: the European rows for T1b, T2 or T3 (#2088), the rows without a document for T3 (#2101), and the last 25 rows of output × a rate with the change at the top of this page.

## Implications for backfill validation

Path B regions need **two** validation checks per anchor refresh, not one:

1. **Anchor consistency** — the 12-month rolling sum of the loader's emitted profile, divided by the calibration rate, equals the underlying published renewable generation. (Sanity check on the multiplication.)
2. **Rate-vs-anchor consistency** — the loader's calibration rate × the underlying generation rolls up to the published annual curtailment anchor within ±15%. (Sanity check on the rate.)

Path A regions need only check 1: the rollup against the publisher's own annual.

The `scripts/validation/build_region_docs.py` runner is the right place to encode this — the per-region MD for a Path-B loader should surface the rate, the anchor, and both validation Δ%'s. Path-A docs surface the rollup Δ% only.

## Inline-comment cleanup (this commit)

The Phase 2.6 promotion (`82b5496`) wired the live loaders for Ireland, Peru, and South Africa, but it did not update the inline comments in `scripts/lib/tier-resolution.ts` that described those regions as "demoted live → static, probe-only." Those comments were dead code (the entries are only consulted when `Region.tier === "static"`, which it isn't), but they contradicted the on-disk snapshot tier and would mislead a future maintainer. This commit replaces them with current-state notes that explain why the entries are kept as fallback configuration in case the live upstream becomes inaccessible.

The cleanup was discovered while drafting the Phase 2.6 wave-2 dispatch brief (`docs/proposals/2026-04-26-phase-2-6-static-promotions-dispatch.md`) and surveying which of the still-T3 regions were good candidates for further Path-A loader work. The wave-2 brief targets regions where a measured-DD path exists; this doc clarifies that wave-2 is Path-A-first by intent, with Path-B reserved for cases where Path A is genuinely unavailable.

## Reviewer Q&A pre-emption

> **Q: Why is South Africa in a live tier if Eskom doesn't publish a dispatch-down series?**
> A: The loader fetches Eskom's own live renewable-generation hourly CSV and multiplies by an 18.7% calibration rate derived from the outlook that its grid company (NTCSA) published in October 2026. Both the shape source and the rate's numerator are TSO-provenance. The hours are the output's, not the loss's, so the tier is T1b. See Path B / Test 2.

> **Q: How is Path B different from a T2 calibrated region?**
> A: A Path-B region has live output and a count or rate from its operator, market monitor or regulator, or from ACER, which collects theirs. In T2 the volume is an association's, a study's or a firm's, or it comes without the hours.

> **Q: Could the rate drift silently?**
> A: Yes — and the per-anchor refresh runbook (Q1 2027 for SAREM/MTSAO; quarterly for COES) is the mitigation. The CI gate `check-tally-golden` does not detect rate drift; the per-region MD's anchor-Δ% line does. A future CI gate will assert anchor-Δ% < 15% for every Path-B region; not yet implemented.

> **Q: Why didn't the original Phase 2.6 patch document this?**
> A: The patch was implementation-first; the methodology framing was tagged for later (the "later" is now). The brainstorming review of Phase 2.6 wave-2 surfaced the gap.

## Sources

- `src/data/ireland.json.ts`, `src/data/eskom.json.ts` — current-tip loaders implementing Path A (Ireland) and Path B (South Africa).
- `data/snapshots/last-good/{ireland,peru,south-africa}.json` (since 2026-12-25 South Africa's is `eskom.json`, and Peru's is `peru-output.json`) — 2026-04-26 01:56–01:57 UTC live snapshots; all carry `confidenceTier: "T1-live-TSO"` (legacy alias for `T1a-live-tso`; will migrate on next `npm run snapshot`).
- `scripts/lib/tier-resolution.ts` — STATIC_PROFILE_KIND now annotated to reflect current live status; entries retained as fallback profileKind.
- `docs/methodology/anchors.md` — anchor source taxonomy (TSO direct / agency synthesis / satellite / ad-hoc).
- `docs/methodology/uncertainty.md` — how `applyUncertainty` derives the ±15% / 2σ band for live-tso regions.
- Commit `82b5496` (`feat(phase-2.6): wire live loaders for Ireland, Peru, South Africa`) — the promotion that made this distinction relevant.
