# Tier Classification Guide

**File purpose:** Definitive reference for tier classification decisions.
**Authoritative source:** `src/lib/uncertainty.ts::deriveTier` and `docs/methodology/uncertainty.md`
**Last updated:** 2026-12-25 — T1a is only for a loss that the operator's own figures show (see "T1a-live-tso"). 2026-09-11: T2/T3 conditions corrected against `deriveTier` (see the correction note under "Tier definitions"). Originally written 2026-04-28 on the research/phase1-data-audit branch.
**Status:** Active working reference — update this file when tier classifications change.

---

## Bad conversions you must reject

A region cannot be promoted from T3-modelled to T2-annual-calibrated, T1c, T1b, or T1a unless every item in this checklist evaluates to "no" for the candidate source. The checklist is a review-time discipline gate (not currently CI-enforced — `scripts/ci/check-validation-doc-bad-conversions.ts` reports a baseline citation tally; enforcement is a follow-up sprint). It functions as the demotion filter for procedural failures, parallel to the per-tier "What this does NOT accept" lists in the section below. Each of the five items below corresponds to either a past production bug or a current research-only blocker.

### 1. DSM / deviation values used as curtailment

**Failure pattern:** Treating a deviation, deviation-settlement, or DSM (demand-side management) MWh value as if it were a curtailed-energy MWh value.

**Why it's wrong:** Deviation is the gap between scheduled and actual generation, signed (over- and under-delivery both contribute). Curtailment is dispatch-down energy, unsigned, specifically the energy the operator instructed not to be produced. A deviation table can include scheduling errors, forced outages, and weather mispredictions that are not curtailment. The MWh column has the same units; the semantics differ.

**Real example:** CEA India monthly reports include a deviation table for every month and a curtailment table only when the system reported curtailment events. January 2025 has the deviation table, no curtailment table. Using the deviation total as curtailment would inflate the India anchor by an unknown factor and pollute the regional totals.

**What to do instead:** Use only the explicit curtailment table when it exists. When only the deviation table is published, the region for that month has no usable curtailment number; report it as null in the loader pipeline rather than substituting deviation. Do not coerce.

**Decision question:** Does the source publish a column or table explicitly labelled "curtailment", "constrained-off", "dispatch-down", "reduction", or jurisdiction-equivalent — and not "deviation", "DSM", "imbalance", or "settlement"?

### 2. Capacity-at-risk MW used as curtailed energy MWh

**Failure pattern:** Multiplying installed capacity (MW) by capacity factor and assumed curtailment rate to produce a "curtailment" MWh figure.

**Why it's wrong:** This is a capacity calculation with three layers of assumption (CF, rate, fleet composition) and zero measured curtailment data. The output looks like an annual MWh anchor but is functionally a guess scaled by published capacity. A region whose only "curtailment" number is `capacity × CF × rate` has no measured curtailment evidence; it has only an upper-bound capacity-implied estimate.

**Real example:** Several IRENA-derived T3 anchors and the rejected Jordan / Kenya / Morocco entries from the 2026-04-29 elevation backlog. Any T2 promotion candidate whose annual MWh figure is back-calculated from installed capacity falls here.

**What to do instead:** Demand a measured energy total from the operator or a measured estimate from a satellite or independent monitor (TSO annual report, Ember country report, GGFR satellite, IEA WEO, equivalent). If only capacity is available, the region stays T3-modelled.

**Decision question:** Is the cited annual MWh / TWh figure a measured total reported by the source, or a number we computed by multiplying capacity by assumed factors?

### 3. Instruction percentage without a generation denominator

**Failure pattern:** Treating "renewable instructions reduced by X%" or "X% of plants curtailed at peak" as an energy figure.

**Why it's wrong:** A percentage is dimensionless. Converting it to MWh requires a paired generation total covering the same time window — the denominator. Without that denominator, the percentage carries no energy information; it can describe a tiny absolute or a large absolute equally well.

**Real example:** Karnataka KSLDC publishes plant-level dispatch-instruction PDFs that report the instructed reduction as a percentage of nameplate or schedule. The corresponding generation total is not in the PDF and is not published in a machine-readable form for older events. The instruction is a real signal but not, by itself, an energy total.

**What to do instead:** Either source the matching generation total from the same operator for the same window and compute MWh = generation × percentage with the math shown in the validation doc, or keep the region as official-lead and do not publish an energy figure derived from the percentage alone.

**Decision question:** If the source cites a percentage, do we have the matching generation MWh from the same operator covering the same window?

### 4. Blank or dash treated as zero

**Failure pattern:** A loader coerces empty cells, "-", "n/a", "NR", or "*" in a published table to numeric zero.

**Why it's wrong:** "Not reported" and "zero" are different observations. Coercing them to the same value silently understates curtailment in regions where reporting is incomplete and inflates the apparent global completeness of the dataset. The bug compounds across years and regions because the missing-as-zero coercion is invisible at every individual row.

**Real example:** Several upstream curtailment PDFs (especially Indian SLDC and earlier ENTSO-E A75 extracts) use blank cells in the curtailment column to mean "the operator did not file a curtailment number this period". A coerce-to-zero loader treats those silently as zero curtailment.

**What to do instead:** Distinguish missing values from zero in the loader. Surface "missing" as null in the snapshot pipeline, never as 0. The withFallback machinery should treat a null-heavy month as a freshness signal, not as evidence of low curtailment.

**Decision question:** Does the loader explicitly distinguish null (missing) from 0 (zero curtailment reported), and is that distinction preserved through to the snapshot?

### 5. Modelled fallback labelled as verified measurement

**Failure pattern:** A typical-shape profile scaled to a published anchor is declared T1a-live-tso or otherwise tagged "verified" because the annual anchor is sourced.

**Why it's wrong:** The hourly shape is synthetic. The annual scalar is published. The resulting hourly snapshot is neither a measured trace nor a defensible anchor — it is a modelled hourly profile constrained to integrate to a published total. A consumer who reads the hourly trace is not getting measured data; the validation doc and source-status must reflect that.

**Real example:** The v1.1.1 India SLDC declarations: six regions declared T1a-live-tso because the loader was wired and the Ember anchor was published, while the geoblock meant the emitted hourly trace was a typical solar shape. v1.2.0 had to demote them to T3-modelled. The exact sequence is documented in dataset/CHANGELOG.md.

**What to do instead:** A typical-shape profile scaled to a published anchor is T2-annual-calibrated at best (if the anchor is independently measured) and T3-modelled otherwise. The corresponding sourceProvenance is modelled-fallback, not verified. The validation doc must state explicitly that the hourly shape is synthetic.

**Decision question:** Does the hourly trace in the snapshot come from a measured or instructed-dispatch hourly source for this region — or is it a typical-shape profile constrained to a published annual anchor?

---

## Tier definitions (authoritative)

These are the canonical definitions. Any classification decision must satisfy the conditions in the **"What this requires"** column for the claimed tier. The **"What this does NOT accept"** column is the demotion filter — if any item in that column applies, the candidate cannot be placed in that tier without first obtaining the missing evidence.

**Correction (2026-09-11).** Until this revision the T2 condition read `Region.tier === "flare"` OR (`Region.tier === "static"` AND `profileKind === "flat"`), and the T3 condition read `Region.tier === "static"` AND a `profileKind` set. Neither `"flare"` nor `"static"` has been a member of `RegionTier` since [#88](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/88) (2026-05-10) separated content kind from data-quality tier, so both conditions matched no region in `src/lib/regions.ts`. `profileKind` is no longer an input to derivation at all: `deriveTier` reads `Region.tier` and nothing else, mapping the five `RegionTier` values one-to-one onto T1a / T1b / T1c / T2 / T3 and throwing on anything outside that set. `profileKind` is still carried on `TierInputs` for loaders that thread it through to profile-shape selection, and the per-region shape table lives in `scripts/lib/tier-resolution.ts::STATIC_PROFILE_KIND`. The sections below describe the mapping the code already implements; no region changed tier in this edit and `scripts/ci/golden/tier-counts.json` is untouched.

### T1a-live-tso

**Condition:** `Region.tier === "live"`: **the grid operator's own figures show the lost energy**, by the hour or by the day, and the loader reads them live. The site calls these regions "Measured".

**What this requires (ALL must be satisfied):**
1. The TSO, ISO or grid operator publishes the lost energy itself: a curtailment, dispatch-down, constrained-off or spill series, or the available and the dispatched output of the same intervals, whose difference is the loss
2. The series comes by the hour or by the day. A day's total may be spread over its hours with what the same operator publishes about them, as for Chile (the hours of the monthly file) and Cyprus (the start and end of each cut)
3. It is the region's own, for its fuel or for a mix that the row names

**What this does NOT accept:**
- Live output × a rate, however well the rate is documented (→ T1b, or T3 if no document has it)
- An operator's count that this site splits by an estimate, between fuels, areas or countries (→ T1b)
- An operator's count of more than the loss, such as Colombia's spill, which has the water that the turbines could not have used in it (→ T1b)
- A volume for a month, a quarter or a year, spread over the hours (→ T1b, T2 or T3)
- A neighbour zone's published rate used as a proxy (→ T1c)

**Changed on 2026-12-25.** Until then the condition was a live feed and a rate from the same jurisdiction's TSO or regulator, so live output × a rate stood next to measured cuts under one label. 25 rows left the tier. ERCOT's four, MISO's two, New York's three, New England's three and South Africa's two have a published rate and went to T1b. Norway's hydro in four zones, Ontario's wind and solar, Western Australia's, and Sweden's SE3 and SE4 have an assumed one and went to T3. `docs/methodology/live-data-paths.md` has the reasons.

**Envelope:** ±15% of peakGW (2σ from 5-year backfill when available; ±15% fallback before backfill completes).

---

### T1b-live-domestic-anchored

**Condition:** `Region.tier === "live-domestic-anchored"` — a live feed, and a **domestic volume, count or rate** whose scope is not the feed's.

**What this requires (ALL must be satisfied):**
1. The output, the prices or the count is fetched live
2. A named document of the operator, its market monitor, the regulator, a statistical agency or an equal has the volume or the rate, OR the operator's own count is split by an estimate or covers more than the loss
3. The two scopes do not coincide: a quarter's or a year's rate on hourly output, a national figure on one zone, both fuels' count on one of them, or all the water spilled where the loss is what the turbines could have used

**What this does NOT accept:**
- A loss that the operator's own figures show for this region by the hour or by the day (→ T1a)
- A neighbour zone's rate used as a proxy (→ T1c)
- A rate without a named published source (→ T3)

**A split can also be in time.** Germany's cuts for the distribution grids (regulator, by the quarter), France's cuts at negative prices (RTE, by the half-year) and the Netherlands' at prices of zero or below (Energieopwek.nl, by the quarter; the government's solar monitor quotes its count for the year) are published as one volume, and a rule spreads it over the hours. The volume has a source and the hours are a model, so these rows are T1b even where, as in France, the feed and the volume are from the same operator. So is the solar of the Balearic Islands: the grid operator counts the loss by calendar month, and the row holds the newest month's daily average until the next month is out.

**A share from ACER counts as domestic.** ACER, the agency of the EU's energy regulators, publishes the share of each country's renewable output that was curtailed in a year, from what the national regulators and ENTSO-E report. Wind and solar in Finland, Romania, Croatia and Austria and the wind of Norway's zones are ENTSO-E's output × that share. The share is the country's, and the row is one fuel or one zone of it, which is item 3 above.

**Envelope:** ±50% of peakGW.

---

### T1c-live-neighbour-anchored

**Condition:** `Region.tier === "live-neighbour-anchored"` — live feed plus a rate **extrapolated from a neighbouring zone** where no domestic rate is published.

**What this requires (ALL must be satisfied):**
1. Hourly curtailment data is fetched live
2. No domestic rate exists in the candidate's own jurisdiction
3. The rate comes from a neighbouring zone with a published rate — and the rationale for the neighbour choice is documented

**What this does NOT accept:**
- A rate published by the candidate's own TSO or regulator, or by a domestic statistical agency (→ T1b)
- An invented neighbour rate without justification

**Envelope:** ±35.5% of peakGW.

**No region is in this tier since 2026-12-25.** Switzerland was the only one. It borrowed the Czech rate, which had no source either, and is now T2 on a published volume.

---

### T2-annual-calibrated

**Condition:** `Region.tier === "anchored"`.

**What this requires (ALL must be satisfied):**
1. An explicit, named, dated document that states an annual curtailment total for a specific region — **or** an externally published curtailment *rate* for that region, applied to a live generation feed
2. The document is from one of: TSO annual report, Ember country report, IEA WEO, ACER decision, a regulator's or load-despatch centre's periodic curtailment register, a utility IRP or peer-reviewed/agency literature anchor, or equivalent authoritative source. An association's or a firm's count of lost energy is accepted where no operator or agency publishes one, and the row then has a band of ±50%
3. The annual figure (or rate) is a measured or independently estimated value — not a capacity-based calculation (installed capacity × capacity factor × curtailment rate)

**What this does NOT accept:**
- An IRENA capacity-based estimate: IRENA publishes installed capacity and generation by fuel. Curtailment is not directly measured; it must be back-calculated from the gap between potential generation (capacity × CF) and actual generation. This requires assumptions. It is not a published curtailment total.
- A typical-shape profile applied to an annual anchor (→ T3)
- An invented figure with no published source
- A vague citation like "IRENA 2024" without a specific document URL or page reference

**Four mechanics sit in this tier — T2 does not mean "flat", and it does not mean "no live feed".** The 27 <!-- tier-counts:T2 --> `anchored` regions as of 2026-12-30 (`npm run tally:tiers`) split as:

- **Counted volume, flat base — 8 regions.** The Indian states of Andhra Pradesh, Gujarat, Karnataka, Madhya Pradesh, Maharashtra, Rajasthan, Tamil Nadu and Telangana. They carry `profileKind: "flat"` in `STATIC_PROFILE_KIND`: a published total with no intraday shape claimed. They have Grid-India's daily count of the energy that plants were told to hold back, for the last 30 days. Austria APG left this list when generation moved onto unpublished ENTSO A75, and four Chinese provincial hydro regions (Hunan, Hubei, Guizhou, Chongqing) left it on 2026-12-25, because the bulletin that they cited does not have their volumes. Russia's Murmansk wind left it on the same day: its total was worked out from two limits in MW, which no document gives as energy.
- **Live output × an external rate — 2 regions.** Portugal's wind and solar: ENTSO-E's output × 0.5%, from the monthly counts of the renewables association APREN.
- **Plants that stop at low prices — 16 regions.** `germany-negative-prices-wind` and `-solar`, `spain-low-prices-wind` and `-solar`, `belgium-wind` and `-solar`, `finland-low-prices-wind`, `switzerland`, `hungary-solar`, `gb-low-prices-wind`, `poland-low-prices-solar`, `austria-low-prices-solar`, and the wind of Sweden's four price areas (`sweden-se1-wind`, `sweden-se2-wind`, `sweden-north` and `sweden-south-wind`). The volume is a study's, an association's or a firm's count for a half-year or a year. It is spread over the hours with a day-ahead price below zero (Germany), under 3 EUR/MWh (Sweden) or of zero or below (the others), and the prices are live. No count by an operator or an agency was found, which is why the rows are not T1b.
- **New Zealand's hydro spill — 1 region.** `new-zealand-hydro`. A consultancy's weekly report has the water spilled on four rivers and the output of the stations on them. The energy comes from the MW per cumec in a university's paper. The volumes are current, but no operator publishes them, and the hours within a week are flat.

**Sixteen US rows left this tier on 2026-12-25.** Wind and solar of Southern Company, PacifiCorp West, PacifiCorp East, Public Service Colorado, Arizona Public Service, Salt River Project, Idaho Power and Tucson Electric Power were a live EIA-930 generation feed times a rate that this page called a "literature/IRP anchor". No document with those rates was found, so requirement 1 was never met. The rows show their output now, and their waste is `unpublished` (T3). A live feed times a rate stays a valid T2 mechanic, but only if the document that has the rate is named, with its page.

**Critical distinction — T2 vs T3:**
Both tiers pair an annual anchor with an hourly series, and neither is decided by `profileKind` — the `tier:` field in `src/lib/regions.ts` decides, and everything below is the review-time test for setting it. T2 requires that the magnitude come from a published curtailment total or rate **and** that the hourly series be either genuinely shapeless (a flat base, where flatness is the claim) or genuinely measured (a live generation feed). If the magnitude is a capacity-based back-calculation, or the hourly series is a typical-shape archetype standing in for data that does not exist, the region is T3.

**Envelope:** ±20% of peakGW. The 16 rows for plants that stop at low prices and Portugal's two have ±50%: their volume is a half-year's or a year's, and a month can be further off. Austria's has ±100%, because its half-years differ most (`envelopeFraction` in `src/lib/uncertainty.ts`).

---

### T3-modelled

**Condition:** `Region.tier === "estimated"`.

**What this requires (ALL must be satisfied):**
1. An annual anchor exists (from any source, including IRENA capacity-based estimates), or a rate is assumed for a live output feed because no document has one
2. A typical diurnal/seasonal/fuel-mix profile is applied to represent the hourly shape, and is recorded for that region in `scripts/lib/tier-resolution.ts::STATIC_PROFILE_KIND` — `profileKind ∈ { "solar", "wind", "mixed", "hydro-seasonal", "overnight" }`. (There is no `"hydro"` member; seasonal hydro spill uses `"hydro-seasonal"`. An `estimated` region with no `STATIC_PROFILE_KIND` entry is reported as `unresolved` by `scripts/lib/tier-resolution.ts` rather than silently defaulted.) A row of live output × an assumed rate has the output's own hours, and `STATIC_PROFILE_KIND` names its fuel

**What this does NOT accept:**
- A live feed of the loss itself (→ T1a), or live output × a rate that a named document has (→ T1b, T1c or T2)
- A flat profile — but as a prompt to re-check the `tier:` field, not as an automatic disqualifier. Flatness means no shape is being modelled, which is the T2 mechanic, and all 7 `"flat"` entries in `STATIC_PROFILE_KIND` today belong to `anchored` (T2) regions. This is a review-time heuristic rather than a derivation rule: `deriveTier` ignores `profileKind`, so an `estimated` region given a `"flat"` shape would still resolve to T3, and the correction is to its `tier:` field, not to its shape.

**Envelope:** ±40% of peakGW.

---

## Source provenance (orthogonal to tier)

Tier classification describes how confident we are in a snapshot value *once it lands* – the number's provenance relative to a measured anchor and the quality of any live path. The schema field `sourceProvenance` is orthogonal: it records what kind of upstream link produced (or would produce) that number *before* any fallback logic kicks in. (Note: this is distinct from the existing `sourceStatus` field, which records per-fetch freshness — `live` / `cached` / `degraded` — not provenance.) Together, tier and provenance prevent the kind of mis-declaration that occurred in v1.1.1, where six India SLDC regions were labelled T1a-live-tso because loaders were wired, but the SLDC websites were geoblocked and the emitted data was a typical-shape modelled fallback. The (T1a, official-lead) pair now explicitly flags that situation at declaration time.

| Provenance        | Meaning |
|-------------------|---------|
| verified          | Snapshot value comes from a verified upstream feed or anchor. |
| official-lead     | Authoritative source exists and loader is wired/scaffolded, but the live path is not producing usable data (geoblocked, auth-gated, parser pending). Fallback is modelled or last-good. |
| modelled-fallback | No verified upstream link. Snapshot is typical-shape scaled to an anchor, or extrapolated, or estimated. |
| exclude           | Region investigated and rejected. Documented in the rejection log; not present in the canonical REGIONS list. |

### Legal (tier, sourceProvenance) pairs

| Tier                         | sourceProvenance   | Verdict   | Reason |
|------------------------------|--------------------|-----------|--------|
| T1a-live-tso                 | verified           | fine      | Live TSO feed producing verified data – the expected normal case. |
| T1a-live-tso                 | official-lead      | RED FLAG  | Loader wired but no live data; modelled/last-good fallback is being emitted. This was the v1.1.1 India SLDC geoblock scenario. |
| T1a-live-tso                 | modelled-fallback  | impossible, CI must reject | T1a demands a live TSO feed; a modelled-fallback contradicts the tier definition. |
| T1b-live-domestic-anchored   | verified           | fine      | Live domestic anchor feed verified. |
| T1b-live-domestic-anchored   | official-lead      | fine      | Loader wired, anchor refresh pending; the modelled fallback is acceptable while the lead path is not yet live. |
| T1c-live-neighbour-anchored  | verified           | fine      | Live neighbour-anchored feed verified. |
| T1c-live-neighbour-anchored  | official-lead      | fine      | Lead identified, loader scaffolded; anchor refresh not yet live. |
| T2-annual-calibrated         | verified           | fine      | Annual-calibrated tier with a verified upstream anchor. |
| T2-annual-calibrated         | official-lead      | fine      | Lead exists (scaffolded) even though the annual calibration path is still being built. |
| T2-annual-calibrated         | modelled-fallback  | fine; review-gated condition (CI accepts unconditionally) | Acceptable when the published anchor is a measured total. The CI gate cannot inspect anchor measurement quality; whether the anchor is a measured total or a capacity-derived back-calculation (bad-conversion #2) is a human discipline check at promotion review. If both the anchor and the shaping feed are modelled, demote to T3-modelled at review time. |
| T3-modelled                  | verified           | impossible, CI must reject | T3 explicitly means modelled; a verified upstream feed would require promotion to a higher tier. |
| T3-modelled                  | official-lead      | fine      | Official lead identified but no live path yet; modelling is the intended behaviour. |
| T3-modelled                  | modelled-fallback  | fine      | Canonical T3 case – wholly modelled snapshot. |
| any-tier                     | exclude            | impossible | Regions marked exclude are not part of the canonical REGIONS list and must never appear in production data. |

### Updating sourceProvenance when reality changes

**official-lead → verified**
Triggered when a parser ships and begins emitting real, usable data from the upstream source. This transition must prompt a tier-promotion review because the newly live path may satisfy the requirements of a higher tier.

**verified → official-lead**
Triggered when a previously live upstream breaks – for example, an auth-token change, a schema change, or a geoblock. The region's snapshot reverts to its declared fallback behaviour (last-good or modelled). If the break persists beyond the tier's allowed grace period, a tier-demotion review is required.

**any → exclude**
Triggered when a bad-conversion is discovered (see the bad-conversions checklist) and the region cannot be defensibly classified at any tier. The region is removed from the canonical REGIONS list and recorded only in the rejection log. Once set to exclude, the region must not reappear without a fresh investigation.

---

## Data quality scoring framework

For each candidate country/region, score each of the following five dimensions. A candidate for elevation must score at the required level for ALL dimensions simultaneously.

### Dimension 1 — Source authority

| Score | Description |
|---|---|
| 5 | TSO or ISO/operator publishes the data directly |
| 4 | Domestic regulatory agency or statistical office |
| 3 | International organisation (IEA, IRENA — with specific document citation) |
| 2 | Academic paper or consultant report with methodology disclosed |
| 1 | NGO report without disclosed methodology |
| 0 | No source identified |

### Dimension 2 — Data specificity

| Score | Description |
|---|---|
| 5 | Explicit annual curtailment total in TWh with a cited document and year |
| 4 | Generation data from which curtailment can be calculated (with cited source) |
| 3 | Capacity-based estimate with disclosed assumptions and a named source |
| 2 | Capacity-based estimate with undisclosed assumptions |
| 1 | Rough order-of-magnitude estimate |
| 0 | No figure identified |

### Dimension 3 — Machine-readability

| Score | Description |
|---|---|
| 5 | JSON/XML/API — directly parseable without transformation |
| 4 | CSV or well-structured HTML table — parseable with minor effort |
| 3 | PDF with extractable tables |
| 2 | PDF with text requiring OCR or manual extraction |
| 1 | JS-rendered SPA — requires headless browser or API reverse-engineering |
| 0 | No machine-readable path identified |

### Dimension 4 — Temporal coverage

| Score | Description |
|---|---|
| 5 | Live hourly feed with 30-day rolling coverage |
| 4 | Daily data available for 365+ days per year |
| 3 | Monthly data available |
| 2 | Annual data available |
| 1 | Data from a single year |
| 0 | No temporal data identified |

### Dimension 5 — Rate provenance

| Score | Description |
|---|---|
| 5 | Rate published by TSO/regulator for that specific jurisdiction |
| 4 | Rate calculated from generation data in same document |
| 3 | Rate from neighbouring zone with documented rationale |
| 2 | Capacity-based rate with disclosed assumptions |
| 1 | Invented estimate |
| 0 | No rate identified |

---

## Tier landing thresholds

A candidate can only be placed in a tier if ALL minimum thresholds are met:

| Tier | Source authority | Data specificity | Machine-readability | Temporal coverage | Rate provenance |
|---|---|---|---|---|---|
| **T1a** | ≥4 | ≥4 (the loss itself, by the hour or the day) | ≥3 | ≥4 | n/a (no rate) |
| **T1b** | ≥3 | ≥3 | ≥3 | ≥4 | ≥3 (domestic stat agency or share-split) |
| **T1c** | ≥3 | ≥3 | ≥3 | ≥4 | ≥3 (neighbour with rationale) |
| **T2** | ≥3 | ≥3 | ≥1 | ≥2 | ≥3 (published annual total) |
| **T3** | ≥1 | ≥2 | ≥0 | ≥1 | ≥1 (annual anchor exists) |

**If a candidate does not meet the threshold for any dimension, it cannot be placed in that tier.**

---

## Scoring template for each country/region

For each candidate, document the following in the audit record:

```
Country/Region: [name] ([region_id])
Date assessed: [YYYY-MM-DD]
Assessor: [name]

--- Dimension scores ---
Source authority:    [N] — [one-line explanation with source name and URL]
Data specificity:    [N] — [one-line explanation with figure cited]
Machine-readability:[N] — [one-line explanation of format and path]
Temporal coverage:   [N] — [one-line explanation of data frequency and period]
Rate provenance:    [N] — [one-line explanation of rate source and calculation]

--- TIER SCORE SUMMARY ---
Total score: [N]/25
T1a minimum: ALL dimensions ≥[3/4/4/4/4] — [PASS/FAIL]
T1b minimum: ALL dimensions ≥[3/3/3/4/3] — [PASS/FAIL]
T1c minimum: ALL dimensions ≥[3/3/3/4/3] — [PASS/FAIL]
T2 minimum:  ALL dimensions ≥[3/3/1/2/3] — [PASS/FAIL]
T3 minimum:  ALL dimensions ≥[1/2/0/1/1] — [PASS/FAIL]

--- TIER DECISION ---
Recommended tier: [T1a/T1b/T1c/T2/T3/blocked-document-only/leave-T3]
Confidence: [high/medium/low]
Reason: [2-3 sentence justification]

--- PUBLISHED EVIDENCE ---
Document 1: [title], [organisation], [URL], [year], [relevant excerpt/figure]
Document 2: [same format]
[... as many as needed]

--- DEMOTION CHECK ---
[For claimed tier] What would make me reject this candidate?
1. [Specific condition that would invalidate the tier claim]
2. [Another condition]

--- DIFFERENTIATOR ---
What is the single most important difference between this candidate's tier and the tier below it?
[1-2 sentence answer]

--- NEXT STEPS ---
[What specific action is needed to confirm or refute this candidate]
```

---

## Demotion checklist (mandatory for every candidate)

Before assigning any tier, explicitly check and document:

- [ ] **For T1a:** Do the operator's own figures show the loss, by the hour or the day? If a rate makes it, the row is T1b at best.
- [ ] **For T1b:** Which named document has the rate or the volume, and is it of the same country or a neighbour's?
- [ ] **For T1a/T1b/T1c:** Is the hourly data live, or is it a static fallback?
- [ ] **For T2:** Is the annual figure from a named document with a URL and year? Or is it an IRENA capacity-based calculation?
- [ ] **For T2:** Does the document explicitly state curtailment, or does it require a calculation to derive it?
- [ ] **For any tier:** Could the claimed tier be achieved by simply relabelling an existing entry without finding any new data?
- [ ] **For any candidate:** Is the annual figure below 0.05 TWh — below the signal threshold where noise dominates?
- [ ] **For crisis-affected grids (Lebanon, Syria, Venezuela, Nigeria):** Is the phenomenon actually curtailment, or is it load-shed from grid inadequacy?
- [ ] **For hydro-dominant grids (Bhutan, Laos, Nepal):** Is curtailment structurally near-zero due to must-run hydro?
- [ ] **For island grids:** Does the TSO publish data independently, or is it too small to produce a signal above noise?
- [ ] **For sanctioned/geo-blocked countries (Belarus, North Korea):** Can the data be independently verified, or is it only accessible through unofficial channels?

---

## Phase 1 audit — candidate records

[See `docs/research/phase1-data-audit-2026-04-28.csv` for structured data and `docs/research/2026-04-28-phase1-data-audit.md` for narrative findings.]

The audit was conducted against this guide as it stood in April 2026 and is not kept up. Since 2026-12-25 a published rate leads to T1b, not T1a. Each candidate country was assessed on all five dimensions, with explicit demotion checks and differentiators documented. Results summarised below by tier recommendation.

### Candidates recommended for T1a investigation

| Country | Region ID | Source authority | Data specificity | Machine-readability | Temporal coverage | Rate provenance | Total | Blocking issue |
|---|---|---|---|---|---|---|---|---|
| Slovakia | slovakia | 4 (SEPS) | 4 (daily gen dashboard) | 4 (XML feed at dae.sepsas.sk) | 4 (daily) | 2 (rate not published — must calculate) | 18 | Rate not published; must derive |
| Slovenia | slovenia | 4 (ELES) | 4 (daily gen data) | 3 (HTML table) | 4 (daily) | 2 (rate not published) | 17 | Rate not published; must derive |
| Philippines | philippines | 3 (WREM/NGCP) | 4 (generation data confirmed) | 1 (JS-rendered SPA) | 4 (daily/hourly) | 2 (rate estimated) | 14 | JS-rendered; rate not published |

**Demotion criteria for all three:** If the rate cannot be derived from the data (i.e., generation data does not distinguish curtailed from non-curtailed output), the candidate is T2 only — not T1a. For all three, the generation data exists but a curtailment-specific rate is not published by the TSO. The path to T1a requires either (a) finding a published curtailment rate in a TSO document, or (b) independently calculating the rate from generation data and naming the methodology.

### Candidates recommended for T2 confirmation

| Country | Region ID | Source authority | Data specificity | Machine-readability | Temporal coverage | Rate provenance | Total | Blocking issue |
|---|---|---|---|---|---|---|---|---|
| Croatia | croatia | 3 (HOPS annual report) | 3 (monthly wind PDFs — not curtailment-specific) | 2 (PDF) | 2 (monthly) | 2 (capacity-based estimate) | 12 | PDF only; no published rate |
| Jordan | jordan | 3 (NEPCO annual) | 3 (annual reports — not machine-readable) | 1 (PDF/JS) | 2 (annual) | 2 (capacity-based estimate) | 11 | No machine-readable path found |
| Guatemala | guatemala | 3 (AMM wholesale market) | 3 (organized market data — may be machine-readable) | 3 (AMM data portal) | 4 (hourly/daily) | 2 (rate not published by AMM) | 15 | Rate not published; AMM may have hourly |
| Nigeria | nigeria | 3 (TCN + Ember) | 4 (Ember publishes ~7 TWh composite) | 2 (PDF/HTML) | 2 (daily TCN reports) | 3 (Ember composite anchor) | 14 | Load-shed vs curtailment distinction |
| Austria | austria | 3 (APG) | 3 (redispatch narrative ~0.5 TWh) | 2 (PDF) | 2 (annual) | 2 (redispatch narrative not rate) | 12 | PDF only; rate not published |

**Demotion criteria for all:** If the cited document does not explicitly state a curtailment total in TWh — if it requires calculation from capacity data — the candidate stays T3. For Austria, the APG "redispatch narrative" is qualitative, not quantitative. For Nigeria, the Ember composite figure includes load-shed, which is not curtailment.

### Countries to leave as T3 or block

| Country | Region ID | Primary reason |
|---|---|---|
| Albania | albania | ENTSO-E member but hydro-dominant (<2% VRE); structural near-zero curtailment |
| North Macedonia | north-macedonia | ENTSO-E member; PDF-only; very small system (~3 TWh); rate not published |
| Bosnia | bosnia | ENTSO-E member; PDF-only; rate not published |
| Serbia | serbia | ENTSO-E member; HTML table data but no published curtailment rate |
| Montenegro | montenegro | ENTSO-E member; very small (~3 TWh); PDF-only; rate not published |
| Belarus | belarus | Sanctioned; geo-blocking risk; cannot verify independently |
| North Korea | north-korea | Isolated grid; no public data; cannot verify |
| Bhutan | bhutan | Hydro export grid; structural near-zero domestic curtailment |
| Syria | syria | War-affected; no data accessible |
| Libya | libya | War-affected; no data accessible |
| Venezuela | venezuela | Grid in severe distress; load-shed dominates; not curtailment |
| Somalia | somalia | Conflict zone; no data |
| Yemen | yemen | War-affected; no data |
| Kiribati | kiribati | Sub-0.01 TWh; below signal threshold |
| Tonga | tonga | Sub-0.01 TWh; below signal threshold |
| Vanuatu | vanuatu | Sub-0.01 TWh; below signal threshold |

---

## Key lessons from Phase 1 audit

1. **Source authority is not the same as data specificity.** A TSO may publish data without publishing a curtailment rate. T1a needs the loss itself in the feed, and T1b both: the feed, and a published volume or rate.

2. **IRENA estimates are not T2-qualifying.** IRENA publishes installed capacity and generation. Curtailment is derived, not measured. A derived figure requires assumptions. T2 requires a published total or a published rate — Ember's annual country review, a TSO's annual report, a load-despatch centre's curtailment register, a utility IRP. (GGFR satellite data was the third example here until flare gas left the dataset in [#242](https://github.com/honeybeesquad/every-last-joule-dashboard/pull/242), 2026-06-18; it anchors nothing now.)

3. **Relabelling the shape is not a tier upgrade — and since #88 it is not even a band change.** When this lesson was written, flipping `profileKind` from `"solar"` to `"flat"` moved a region from T3 to T2 and narrowed the band from ±40% to ±20% without adding data. That routing is gone: `deriveTier` ignores `profileKind`, so the edit now changes nothing at all — not the tier, not the envelope, not the dashboard. The band moves only when the `tier:` field in `src/lib/regions.ts` moves, and a real move also touches `scripts/ci/golden/tier-counts.json` and `STATUS.md` in the same commit (`CLAUDE.md` §"Writing data PRs" rule 2). The underlying discipline is unchanged and now applies to the `tier:` field: narrowing a region's band is only honest when a qualifying published source arrived, and prose describing a region as anchored is not a tier change.

4. **Load-shed is not curtailment.** Nigeria's ~7 TWh figure is partly chronic load-shed from grid inadequacy, not VRE curtailment. These phenomena have different causes and policy implications. A single composite number conflates them.

5. **Crisis-affected grids have no reproducible signal.** Lebanon, Syria, Venezuela — the grid is not operating normally; data is not published reliably; a tier assignment would not be reproducible by another researcher.

6. **Neighbour rates require documented rationale.** T1c is a valid tier, but the choice of neighbour must be justified. "Closest ENTSO-E member" is not sufficient if the grid topologies differ significantly.

---

*This guide is a living document. Update the thresholds and criteria as the project's methodology evolves. Every tier classification decision — elevation or demotion — must reference this guide and document the specific evidence that satisfies or fails each criterion.*
