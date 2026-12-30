<nav class="page-back-nav"><a href="./">← Dashboard</a></nav>

<div class="methodology-doc">

<header class="methodology-header">

<div class="methodology-eyebrow">Every Last Joule · Methodology</div>

# How the numbers are built

<p class="methodology-deck">Where the figures come from, how far to trust each kind, and which rates still have no published source.</p>

</header>

## Abstract

<div class="methodology-callout methodology-callout-abstract">

This dashboard estimates how much of current Bitcoin network electricity use is already matched by renewable curtailment, measured or estimated. It tracks 730 regions. More than half of them have no waste figure, because none is published or none has been collected yet. They add nothing to the total. The globe shows the losses first, and the other regions when you zoom in: an open dot has no figure, and a solid dot loses nothing, or too little for a pillar, at that hour. A dashed ring marks data that is old or did not load. Unpublished is not a measured zero. The estimate is a lower bound on published waste, not an upper bound on all waste. Calibration is against publicly reported 2024 curtailment from the relevant operator or regulator. Sources, assumptions, and known limits are below.

</div>

## 1. Scope and definitions

**Curtailment** is electricity that could have been generated from a committed renewable asset but was not, because of a system-operator instruction, a market rule, or a transmission constraint. Five operationally distinct things are treated as one class:

1. **Dispatch-down** — generation instructed below available output (EirGrid SNSP, AEMO SEMIDISPATCHCAP).
2. **Constrained-off** — generation blocked by a transmission limit (ONS Brazil `restricao_coff`, Eskom Northern Cape). For Brazil’s wind and solar it is ONS’s final figure, which is stricter than its first estimate: 23.5 against 28.5 TWh in 2025.
3. **Spill** — water sent over a dam while turbines that could have used it stood idle (Itaipu and Belo Monte in the wet season, Sichuan in the monsoon). Water beyond what the turbines could take is not counted where the source separates it, as ONS does in Brazil, or where the stations’ output shows how much room they had, as in New Zealand.
4. **Steam venting** — geothermal generation dumped overnight (Kenya Olkaria, EPRA 2026).
5. **Stops at low prices** — plants that their owners switch off because the price is about zero or below. Counted where a volume is published for them: by the grid operator in France, by associations in Spain, and by studies and market analysts in Germany, Sweden, the Netherlands, Belgium, Finland, Switzerland, Hungary, Great Britain, Poland and Austria.

Associated-gas flaring is not in this dataset. It was removed on 18 June 2026. The flare map lives on [Every Last Particle](https://everylastjoule.com/particle). Notes that still matter for this dashboard: [ERCOT West/East split](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/docs/methodology/flare-ercot-brazil.md#ercot) and [Brazil NE clustering](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/docs/methodology/flare-ercot-brazil.md#brazil-ne).

**Regions** match the smallest unit the operator publishes. ISO or balancing authority in the US; bidding zone in ENTSO-E; sub-state constraint cluster in Brazil; TSO area in Japan; national grid where nothing finer exists.

**Time resolution** is hourly UTC. Input at 15 or 30 minutes (ENTSO-E, NESO) is averaged to the hour. The default display is a 30-day trailing time-of-day average: 24 values, each the mean of that UTC hour across the window.

## 2. Method

### 2.1 Confidence tiers

Every region carries a `confidenceTier`. Full envelope math is in [`docs/methodology/uncertainty.md`](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/docs/methodology/uncertainty.md). Live counts come from `scripts/tally-tiers.ts`.

The live-feed tier is three sub-tiers: a live feed can show the lost energy itself, or only the output or the prices that a published volume or rate is set against. Older snapshots may still say `T1-live-TSO`; that label is treated as T1a for envelope sizing.

**T1a-live-tso (92 regions, ±15% peakGW envelope or ±2σ from 5-year backfill).** The grid operator’s own figures show the lost energy, by the hour or by the day: output ordered down, output held back by a limit, or water spilled that the turbines could have used. These are the regions that the site calls “Measured”. They are Brazil’s ONS state clusters for wind and solar, and its ten hydro basins; Chile’s hydro; California and the Southwest Power Pool; wind in Great Britain; wind and solar in Spain, Poland, Ireland, Northern Ireland, Chile and Uruguay; Cyprus’s daily cuts; AEMO states and named plants; and Japan’s ten areas, from the operators’ `eria_jukyu` curtailment columns. The default envelope is ±15% of peakGW, and 2σ of backfill annual peakGW where the archive is long enough. Until 25 December 2026 this tier also held live output × a rate. Fourteen of those rows have a published rate and are T1b now. Eleven have an assumed one and are T3.

**T1b-live-domestic-anchored (90 regions, ±50% peakGW envelope).** Live output or live prices, and a published volume, count or rate for another period, a larger area or both fuels together. Or an operator’s own count that is split by an estimate, or that covers more than the loss. The 90 are Germany’s four TSO areas (wind and solar; measured renewable redispatch from netztransparenz, split by each hour’s wind and solar output and the regulator’s 2025 volumes), Germany’s distribution grids (wind and solar; hourly output × the share that the regulator counted as cut in the same quarter of the latest year with figures), Italy’s seven TERNA bidding zones (wind and solar; hourly output × the share that the regulator’s volumes for 2025 come to, which it gives for the Centre-South, for the wind of the South and for the country), France (wind and solar; what the grid operator counts by the half-year as given up at negative prices, spread over the hours with such a price), Netherlands wind/solar (the volume counted by Energieopwek.nl, spread over the hours with a price of zero or below), wind and solar in Finland, Romania, Croatia and Austria and wind in Norway’s four zones (hourly output × the share of the country’s renewable output that ACER, the agency of the EU’s energy regulators, gives as curtailed in 2024), the American grids MISO, New York and New England (hourly output × the share cut in the last year or quarter with a count, which is the market monitor’s or the operator’s), wind and solar in Texas (what ERCOT says that they could have made, less what they made, by the hour since 19 December 2026; the hours before that are the output × the share lost at that hour in the same month a year before; ERCOT’s record of every plant divides them between West and East), 28 rows for fifteen grids of the American West (hourly output × the share that the market monitor of the California ISO counts as turned down in 2025 in their region, the Desert Southwest, the Intermountain West or the Pacific Northwest), South Africa’s wind and solar (hourly output × the share that the grid company’s count for January to September 2026 comes to), the Canary Islands’ wind and solar (daily output × the share that the grid operator gives as lost in the same month of the latest year with a figure), the Balearic Islands’ solar (the grid operator’s count for the newest month, held until the next one is out), Colombia (the operator XM counts all the water spilled, also what the turbines could not have used), Greece’s wind and solar (what the grid operator’s plans for each day tell plants to leave out, by the quarter-hour, split by a consultancy’s estimate for 2025), and the two halves of Itaipu (ONS measures the whole plant; the 1973 treaty divides its output equally between Brazil and Paraguay). The ±50% envelope is a P67 residual measured on 26 April 2026 across the four zones then in T1b. It has not been re-measured on all 90.

**T1c-live-neighbour-anchored (0 regions, ±35.5% peakGW envelope).** Live feed, rate borrowed from a neighbour. Empty since 25 December 2026. Switzerland was the only region here, with a Czech rate that had no source, and now goes by a published volume.

ENTSO-E zones that are still generation × rate are listed in [the rate audit](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/docs/methodology/entsoe-rates.md). There is no ENTSO-E curtailed-renewable time series (A77 is plant outages, not curtailment). Measured European curtailment lives in national TSO feeds. Germany is on that path. For 23 rows, Norway’s hydro among them, no published figure was found: they show their output and no waste. So do the six rows for Denmark and Türkiye, whose output comes from other feeds.

**T2-annual-calibrated (27 regions, ±20% peakGW envelope).** `tier: "anchored"`. Eight with no hourly shape: the Indian states of Andhra Pradesh, Gujarat, Karnataka, Madhya Pradesh, Maharashtra, Rajasthan, Tamil Nadu and Telangana, for which Grid-India counts every day what plants were told to hold back. Sixteen rows for wind and solar that stop at low prices, in Germany, Spain, Belgium, Finland, Switzerland, Hungary, Great Britain, Poland, Austria and Sweden: the prices are live, and the volume is a study’s, an association’s or an analyst’s. Portugal’s wind and solar: live output × the share that its renewables association counted as lost. Those eighteen have ±50%, because their volume is a year’s or a half-year’s and a month can be further off. Only Austria’s has ±100%, because its half-years differ most. New Zealand’s hydro: a consultancy’s weekly report of the water spilled on four rivers, turned into energy with a university’s published factors. Sixteen rows of smaller US grids left this tier on 25 December 2026, because no document has their volumes or rates. Their waste is now marked unpublished. Murmansk’s wind left with them for the same reason. It has a study’s figure since 27 December 2026, and is a T3 estimate. Austria APG was demoted off this list when generation moved to unpublished ENTSO A75.

**T3-modelled (521 regions, ±40% peakGW envelope).** A typical shape (solar, wind, hydro-seasonal, mixed, overnight) scaled to a published annual anchor, live output × an assumed rate, or a grid whose waste is unpublished. 424 of them have no waste figure: 158 with a loader that collects their output or found no public feed, and 266 grid markers. Of the markers, 88 each stand for a country’s whole hydro, wind, solar or geothermal fleet and show its yearly output, and 172 others have one too. For the other six, none was found. Nearly all of Africa, the Middle East, Central Asia and Southeast Asia is in this group, with much of Latin America and eleven of the Indian rows. On 25 and 26 December 2026, 173 rows joined it, because their figures had no source; [the source log](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/docs/data-source-log.md) names the reports that were read for them. The hydro of Bosnia and Herzegovina and of Montenegro joined it too: both had been shown as a live zero, and nothing was read for them.

The other 97 T3 regions have a figure. China’s provincial block is the largest: 188.2 TWh a year of wind and solar, from [published generation and curtailment rates](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/docs/methodology/china-provinces.md), beside 24 rows of hydro. The rest are Hawaii, Iceland, South Korea, wind and solar in Pakistan, wind in the Faroe Islands, Orkney, Cabo Verde and near Murmansk, hydro in Georgia and Nepal, and a few single grids. Some rest on one report that is several years old, such as Nepal’s and Orkney’s. Alberta, Kenya and Ontario’s hydro carry the volume that a regulator or the plant owner published for the same month or quarter, a year old at most, because no feed exists. So does the row for India’s cuts beyond the eight states with a daily count, on national totals from the government and from the think tank Ember. Kenya geothermal uses the overnight profile in §2.3. No row is live output × a rate that no document has any more. [The source log](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/docs/data-source-log.md) says which rows were, and what was found for them.

`confidenceTier` is derived from `Region.tier` by [`src/lib/uncertainty.ts::deriveTier`](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/src/lib/uncertainty.ts).

### 2.2 Fuel-mix attribution

Where a loader sees more than one technology, `fuelShare = { solar, wind, hydro }` is the observed MWh split over the same 30-day window. Single-technology feeds stay single-kind. Brazil’s states have a row for each. Ceará, for example, lost 1.57 TWh of wind and 0.44 of solar in 2025 (ONS), so it is not the 100% wind that the region’s reputation would suggest.

### 2.3 Seasonal corrections

**Hydro spill** for Sichuan, Iceland, Nepal and Georgia uses monthly-share vectors that sum to 1.0, so a full-year integral recovers the published annual total. Sichuan’s puts 69% of the year in July to September, in line with the energy regulator’s spill volumes for 2020 and 2021. Brazil and Itaipu need no such shape, because ONS measures their spill hour by hour.

**Kenya geothermal venting** is a raised-cosine bump centred on UTC 23:30 (EPRA’s 0000–0500 local window, UTC+3), scaled by EPRA’s monthly totals.

**China’s wind and solar** get the curtailment of the calendar months that the 30 days fall in, not a twelfth of the year. Each month is its latest generation (Ember) at its latest curtailment rate: provincial tables to March 2026, then the NEA’s national rate shared out between the provinces. The months run from 9.0 TWh (July) to 25.7 TWh (February). No hours are published. More than 70% of the lost wind and solar falls between 10:00 and 17:00, [says the State Grid Energy Research Institute](https://www.yicai.com/news/103043431.html), so 55% of the lost wind is put around solar noon and the rest when the wind blows.

The official rates count only what the power system could not take. The research groups CREA and Global Energy Monitor [estimate](https://energyandcleanair.org/wp/wp-content/uploads/2026/08/CREA_GEM_China_Coal-power-review_H1-2026.pdf) from the weather that China lost about 360 TWh from January to June 2026, three times the 119 TWh here.

Other solar and wind rows have no extra seasonal layer.

## 3. Comparison basis: Bitcoin network consumption

Headline numerator: annualised curtailment, TWh. Denominator:

`Network (TWh/yr) = hashrate (EH/s) × J/TH × 365.25 × 24 × 3600 × 10^-9`

Hashrate is mempool.space’s public 24-hour average. Efficiency is **16 J/TH**, the fleet average implied by CCAF 2025 / CBECI’s mid-estimate (~138 TWh/yr near 1,000 EH/s). A second reading at 28.5 J/TH (CoinMetrics 2025, field-weighted) is on the dashboard so the sensitivity is visible.

Hashrate sources disagree by low-single-digit percent. The 24-hour average is used to damp block-timing noise. CBECI’s own API is recaptcha-gated, which is why the loader uses mempool.space.

## 4. Dashboard modes

**30-day average** (default) — 24 hourly GW values, each the mean of that UTC hour across 30 days. Structural shape, not “today”.

**Last 24h** — the latest complete UTC day where the feed supports it. T3 regions, and some sparse T1 zones, keep the 30-day profile so the globe stays complete.

## 5. Known limitations

1. **Self-curtailment is mostly invisible.** Owners who throttle at low prices without an operator instruction appear only for twelve European countries (France, Germany, Spain, Sweden, the Netherlands, Belgium, Finland, Switzerland, Hungary, Great Britain, Poland and Austria), as estimates from published volumes. Elsewhere they are missing, so true curtailment is higher than the sum here.

2. **Geographic completeness.** Coverage is 730 regions. Every country and territory that makes power from sun, wind, water or heat in [Ember’s yearly data](https://ember-energy.org/data/yearly-electricity-data/) has at least one, and so do eight that Ember leaves out, such as Bermuda and Jersey. Every national hydro, wind, solar or geothermal fleet that makes 1 TWh a year or more has at least one, but for many only the output is known, not the loss. That holds for all of Central Asia and Central Africa, and for Russia except one wind farm. By output, the rows with a waste figure stand for 90% of the world’s wind power, 82% of its solar power, 41% of its hydropower and 7% of its geothermal power. That includes rooftop systems, though few grids count what those lose. [`docs/known-limitations.md`](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/docs/known-limitations.md), section 2, lists the largest gaps.

3. **Rate-proxy drift.** Calibrated rates use a single published year. A weird 2024 (drought, unusual wind) will not match 2025 volumes. Envelopes (±15% / ±50% / ±35.5% of peakGW) cover that; they do not remove it. Rows whose rate had no published source show their output and no waste since December 2026. [`docs/known-limitations.md`](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/docs/known-limitations.md), section 15, lists them.

4. **T3 shape.** Typical-shape profiles match annual magnitude, not local transmission events. Filter on `confidenceTier` if the analysis needs measured hours only. Some modelled annuals are far from later figures. Until December 2026 the wind and solar of 16 Indian states had assumed rates of 1% to 5% that came to 2.4 TWh a year, where the operator’s daily reports and the published national totals have at least 12.4 for the whole country.

5. **ASIC efficiency.** The ratio at 16 J/TH is about 78% higher than at 28.5 J/TH. Both are shown.

6. **Denominator.** mempool.space vs CBECI hashrate usually agree within a few percent. A more efficient fleet than 16 J/TH raises the displayed ratio.

7. **30-day window.** A monsoon onset or a seasonal demand step in the middle of the window produces a representative figure, not a current one. Use Last 24h for recent-day sensitivity. Hydro also moves the total with the seasons: about 81% of Brazil’s usable spill from 2018 to 2025 fell between January and May, and most of 2026’s after it.

## 6. References

- **BNetzA** (2025). *Monitoringbericht 2025: Preliminary 2024 Figures*. Bundesnetzagentur / Bundeskartellamt.
- **Cambridge Centre for Alternative Finance** (2025). *Cambridge Digital Mining Industry Report*. https://www.jbs.cam.ac.uk/faculty-research/centres/alternative-finance/
- **Cambridge Blockchain Network Sustainability Index** (2025). *CBECI dashboard*. https://ccaf.io/cbnsi/cbeci
- **CoinMetrics** (2025). *Field-Weighted ASIC Efficiency Estimate*. https://coinmetrics.io/
- **EIA** (2025). *Hourly Electric Grid Monitor, fuel-type data API*. https://api.eia.gov/v2/electricity/rto/fuel-type-data/data/
- **Ember** (2025). *Global Electricity Review 2025*. https://ember-energy.org/
- **ENTSO-E** (2025). *Transparency Platform*. https://transparency.entsoe.eu/
- **EPRA Kenya** (2026). *Energy & Petroleum Statistics Report, Year Ended June 2026*.
- **IEA** (2025). *Renewables 2025*. https://www.iea.org/reports/renewables-2025/renewable-electricity
- **NESO** (2026). *Wind BOA Volumes*. https://www.neso.energy/data-portal/wind-bmu-boa-volumes
- **ONS Brazil** (2025). Constrained-off wind and solar series. https://www.ons.org.br/
- **ONS Brazil** (2026). *Energia Vertida Turbinável*, hourly usable hydro spill by plant. https://dados.ons.org.br/dataset/energia-vertida-turbinavel
- **ONS / ANEEL Brazil NE audit** (2026). https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/docs/methodology/flare-ercot-brazil.md#brazil-ne
- **Potomac Economics / ERCOT audit** (2026). https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/docs/methodology/flare-ercot-brazil.md#ercot
- **PSE** (2026). *Non-market redispatch of wind and solar (poze-redoze)*. https://raporty.pse.pl/
- **REE** (2026). *I3DIA redispatch files (ESIOS archive 32)*. https://www.esios.ree.es/en/downloads

## 7. Versioning and reproducibility

Source: https://github.com/honeybeesquad/every-last-joule-dashboard. Loaders are deterministic given their upstream response. Last-good snapshots are committed, so `npm install && npm run build` reproduces the displayed figure when an upstream is down. Rates, anchors, fuel-mix overrides, and seasonal multipliers are in `src/data/` and `src/lib/`.

Each build also writes what the site shows into one table of all regions, <a href="./regions.csv" rel="external" download>regions.csv</a>. Its columns are described in [`dataset/SCHEMA.md`](https://github.com/honeybeesquad/every-last-joule-dashboard/blob/main/dataset/SCHEMA.md).

The dataset’s latest release is **v1.5.0**, of December 2026 ([10.5281/zenodo.25728564](https://doi.org/10.5281/zenodo.25728564)). Concept DOI [10.5281/zenodo.19835411](https://doi.org/10.5281/zenodo.19835411) always resolves to the latest release. v1.4.0 is [10.5281/zenodo.22837934](https://doi.org/10.5281/zenodo.22837934), and v1.3.2 ([10.5281/zenodo.20570864](https://doi.org/10.5281/zenodo.20570864)) is the last one that still included flare.

## 8. Recent corrections

A peer review on 2026-04-25 surfaced a small set of corrections, landed 2026-04-26:

- **PT15M aggregation overcount (B1).** ENTSO-E publishes most zones at 15-minute resolution. The `totalTWh30d` aggregator was multiplying every interval by one hour, overstating ENTSO-E zone totals by a factor of four. After the fix, Germany's 30-day total moves from ~3.7 TWh to ~0.92 TWh (annualized ~11 TWh/yr, matching BNetzA's 9.34 TWh published 2024 curtailment within ±15%). All ENTSO-E-derived figures on this dashboard reflect the corrected aggregation.
- **splitRegion uncertainty propagation (S5).** Zones derived by proportional split of a parent (e.g., Italy sub-zones, Switzerland-via-Czech) now scale `observedStdGW` proportionally to the child's share rather than inheriting the parent's absolute value. Tightens uncertainty envelopes on small derived zones.
- **Probe-only `sourceNote` honesty (N3).** Iran, UAE, and Saudi-solar previously reported "live feed unavailable (timeout)" — misleading, since none of these regions publish a live feed. Now reported as "no public hourly curtailment feed" with the anchored typical-shape model disclosed inline. (Iran's modelled figure was dropped for want of a source on 24 December 2026, and the UAE's and Saudi Arabia's on 25 December. Their waste is now marked unpublished.)
- **`sourceStatus` enum (S2).** Added a third value, `degraded`, distinguishing fresh-cache (under 24h) from stale-cache (over 24h since last successful upstream fetch). Each region also now carries a `lastSuccessAt` timestamp for transparency.
- **T2 constant-rate disclosure (S6).** The methodology page now explicitly states that T2 zones use a constant `MW_curtailed / MW_generated` rate per region (vs the time-of-day rate available in T1). This is a documented limitation, not a hidden one.

- **T1 sub-tier subdivision (CODEX-7).** The T1 live-feed tier was subdivided into T1a-live-tso (63 regions, own-jurisdiction rate, ±15% / 2σ), T1b-live-domestic-anchored (4 regions, domestic stat-agency or modelled-split rate, ±50% empirical), and T1c-live-neighbour-anchored (1 region, neighbour-extrapolated rate, ±35.5% empirical) per the empirical anchor-coverage analysis at `scripts/calibration/empirical_tier_bands.py --by-derivation` and the post-B1 rerun on 2026-04-26. The locked envelopes (±50% for T1b, ±35.5% for T1c) replace the original ±20–25% / ±30–40% provisional bands because the rerun's per-zone residual against published anchors was wider than the pre-rerun analytic estimate. Pre-2026-04-25 snapshots retain the legacy `T1-live-TSO` label as an alias of T1a for envelope sizing.

---

*This page is the public methodology for* [everylastjoule.com](https://everylastjoule.com). *The companion essay is* [Every Last Joule: Bitcoin and curtailed renewable electricity](./paper). *Corrections: GitHub issues.*

</div>

```js
// The site header's mode switch and menu (src/lib/site-header.ts draws it).
import { mountSiteChrome } from "./components/site-chrome.js";
const unmountSiteChrome = mountSiteChrome();
```
