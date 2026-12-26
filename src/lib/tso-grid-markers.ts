/**
 * The grids shown as unpublished markers: no waste figure is served for them.
 * Data only, with no runtime imports, so the region page loader, which runs
 * under plain Node, can import it as well as src/data/tso-grid-markers.json.ts
 * and the TSO-grid roster.
 */
import type { AnnualGeneration, RegionKind } from "./types.js";
import type { TierInputs } from "./uncertainty.js";

type ProfileKind = NonNullable<TierInputs["profileKind"]>;

export interface TsoGridMarker {
  id: string;
  note: string;
  profileKind: ProfileKind;
  /** Only a part of its country's fleet, so the country's yearly output is not shown on it. */
  partOfCountry?: true;
  /** The fuels whose output is added up, for a row of several (its `kind` is "mixed"). */
  fuels?: readonly RegionKind[];
  /** Its country's yearly output, where data/national-generation.json has no recent figure. */
  annualGeneration?: AnnualGeneration;
}

/**
 * Control areas with no public operational series (or a human-gated portal).
 * Visible as unpublished grid markers; not TSO-collected generation.
 */
const GRIDS: readonly TsoGridMarker[] = [
  { id: "kauai", note: "KIUC Kauai: annual PDF only; no hourly TSO series. Grid present, ops unpublished.", profileKind: "solar", partOfCountry: true },
  { id: "alaska-railbelt", note: "Alaska Railbelt (Chugach/MEA/GVEA/HEA): no public hourly series. Grid present, ops unpublished.", profileKind: "mixed", partOfCountry: true },
  { id: "guam", note: "GPA Guam: annual reports only. Grid present, ops unpublished.", profileKind: "solar" },
  { id: "us-virgin-islands", note: "USVI WAPA: annual reports only. Grid present, ops unpublished.", profileKind: "solar" },
  { id: "american-samoa", note: "ASPA: annual reports only. Grid present, ops unpublished.", profileKind: "solar" },
  { id: "northern-mariana-islands", note: "CNMI CUC: annual reports only. Grid present, ops unpublished.", profileKind: "solar" },
  { id: "saskatchewan", note: "No curtailment series collected; grid present, waste unpublished. SaskPower publishes one generation-by-fuel snapshot a day, not a series. The former ~0.15 TWh/yr wind-curtailment shape served here had no source: its loader never read SaskPower, and the SaskPower Annual Report 2024 ~0.2 TWh anchor in the validation file has no URL and was inferred, so it was dropped on 2026-11-18.", profileKind: "wind", partOfCountry: true },
  { id: "new-brunswick", note: "NB Power: no hourly TSO series wired. Grid present, ops unpublished.", profileKind: "mixed", partOfCountry: true },
  { id: "nova-scotia", note: "NS Power: no hourly TSO series wired. Grid present, ops unpublished.", profileKind: "wind", partOfCountry: true },
  { id: "prince-edward-island", note: "Maritime Electric: no hourly TSO series wired. Grid present, ops unpublished.", profileKind: "wind", partOfCountry: true },
  { id: "newfoundland-labrador", note: "NL Hydro: no hourly TSO series wired. Grid present, ops unpublished.", profileKind: "hydro-seasonal", partOfCountry: true },
  { id: "northwest-territories", note: "NTPC: isolated diesel/hydro. Grid present, VRE waste unpublished.", profileKind: "hydro-seasonal", partOfCountry: true },
  { id: "nunavut", note: "Qulliq Energy: isolated diesel. Grid present, VRE waste unpublished.", profileKind: "mixed", partOfCountry: true },
  { id: "greenland", note: "Nukissiorfiit: isolated hydro/diesel. Grid present, ops unpublished.", profileKind: "hydro-seasonal" },
  { id: "hong-kong-clp", note: "CLP Hong Kong: Cloudflare/no hourly. Grid present, waste unpublished.", profileKind: "solar", partOfCountry: true },
  { id: "hong-kong-hke", note: "HK Electric: Cloudflare/no hourly. Grid present, waste unpublished.", profileKind: "solar", partOfCountry: true },
  { id: "macau", note: "CEM Macau: no hourly series. Grid present, waste unpublished.", profileKind: "solar" },
  { id: "malaysia-sarawak", note: "Sarawak Energy: separate from Peninsular GSO. No time series wired. Waste unpublished.", profileKind: "hydro-seasonal", partOfCountry: true },
  { id: "malaysia-sabah", note: "SESB Sabah: separate from Peninsular GSO. No time series wired. Waste unpublished.", profileKind: "solar", partOfCountry: true },
  { id: "french-polynesia", note: "EDT: no hourly series wired. Grid present, waste unpublished.", profileKind: "solar" },
  { id: "wallis-and-futuna", note: "EEWF: no hourly series wired. Grid present, waste unpublished.", profileKind: "solar" },
  { id: "qatar", note: "Kahramaa: no public hourly series. Grid present, waste unpublished.", profileKind: "solar" },
  { id: "kuwait", note: "Kuwait MEW: no public hourly series. Grid present, waste unpublished.", profileKind: "solar" },
  // 2026-09-29: statics anchors at or above the country's recorded generation of
  // their fuel (scripts/lib/statics-anchor-check.ts). Waste figures dropped.
  { id: "venezuela", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.5 TWh/yr anchor (IRENA RE Statistics 2024) was 25× Venezuela's 2024 wind generation of 0.02 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29.", profileKind: "wind" },
  { id: "libya", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.2 TWh/yr anchor (IRENA RCS 2025 / GECOL) was 20× Libya's 2024 solar generation of 0.01 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29.", profileKind: "solar" },
  { id: "colombia-wind", note: "No curtailment series collected; grid present, waste unpublished. Its former 1.5 TWh/yr anchor (an IRENA-capacity × Ember-share split of XM's system-wide spill) was 10× Colombia's 2024 wind generation of 0.15 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29. XM's measured system-wide spill stays on the Colombia region.", profileKind: "wind" },
  { id: "botswana", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Botswana 2024, held at a 0.05 TWh/yr coverage floor) was 5× Botswana's 2024 solar generation of 0.01 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29.", profileKind: "solar" },
  { id: "cote-divoire", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Cote d'Ivoire 2024) was 5× Côte d'Ivoire's 2024 solar generation of 0.02 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29.", profileKind: "solar" },
  { id: "south-sudan", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA RCS 2025 / MEM South Sudan) was 5× South Sudan's 2024 solar generation of 0.01 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29.", profileKind: "solar" },
  { id: "nigeria", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.5 TWh/yr anchor (Ember Nigeria 2024 + TCN Grid Stability Report 2024) was 3.8× Nigeria's 2024 solar generation of 0.13 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29.", profileKind: "solar" },
  { id: "laos", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.2 TWh/yr anchor (IRENA RE Statistics 2024) was 2.2× Laos's 2024 solar generation of 0.09 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29.", profileKind: "solar" },
  { id: "guatemala-siepac", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Central America Interconnect 2024) and guatemala's 0.4 together came to 1.8× Guatemala's 2024 solar generation of 0.28 TWh (Our World in Data, from Ember and the Energy Institute), so both were dropped on 2026-09-29.", profileKind: "solar", partOfCountry: true },
  { id: "eswatini", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Eswatini 2024) was 1.7× Eswatini's 2024 solar generation of 0.03 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29.", profileKind: "solar" },
  { id: "myanmar", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.2 TWh/yr anchor (IRENA RE Statistics 2024) was 1.7× Myanmar's 2024 solar generation of 0.12 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29.", profileKind: "solar" },
  { id: "niger", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA RCS 2025 / NIGELEC) was 1.7× Niger's 2024 solar generation of 0.03 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29.", profileKind: "solar" },
  { id: "benin", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Benin 2024) was 1.2× Benin's 2024 solar generation of 0.04 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29.", profileKind: "solar" },
  { id: "sudan", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.2 TWh/yr anchor (IRENA RE Statistics 2024) was 1.2× Sudan's 2024 solar generation of 0.16 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29.", profileKind: "solar" },
  { id: "ghana", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.2 TWh/yr anchor (Ember Ghana 2024) was 1.2× Ghana's 2024 solar generation of 0.17 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-09-29.", profileKind: "solar" },
  // 2026-12-24: figures with no published basis. Each modelled anchor claimed a
  // quarter or more of the country's recorded generation of its fuel and cited no
  // curtailment figure (scripts/lib/statics-anchor-check.ts). Colombia Solar's was
  // a share of hydro spill that the Colombia region already serves.
  { id: "brunei", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.01 TWh/yr anchor (IRENA Brunei 2024) was 100% of Brunei's 2024 solar generation of 0.01 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "syria", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Syria 2024) was 100% of Syria's 2024 solar generation of 0.1 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "vanuatu", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.01 TWh/yr anchor (IRENA Vanuatu 2024) was 100% of Vanuatu's 2023 solar generation of 0.01 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "mauritania", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Mauritania 2024) was 100% of Mauritania's 2024 wind generation of 0.1 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "wind" },
  { id: "afghanistan", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Afghanistan 2024) was 91% of Afghanistan's 2024 solar generation of 0.11 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "burkina-faso", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Burkina Faso 2024) was 91% of Burkina Faso's 2024 solar generation of 0.11 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "tunisia", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.4 TWh/yr anchor (IRENA Tunisia 2024 + STEG Annual Report) was 71% of Tunisia's 2024 solar generation of 0.56 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "somalia", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Somalia 2024) was 63% of Somalia's 2024 solar generation of 0.08 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "cabo-verde", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Cabo Verde 2024) was 63% of Cabo Verde's 2024 solar generation of 0.08 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "mali", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Mali 2024) was 59% of Mali's 2024 solar generation of 0.17 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "north-korea", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA North Korea 2024) was 59% of North Korea's 2024 solar generation of 0.17 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "bahrain", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Bahrain 2024) was 50% of Bahrain's 2024 solar generation of 0.1 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "solomon-islands", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.005 TWh/yr anchor (IRENA RCS 2025 / SIEA) was 50% of the Solomon Islands' 2024 solar generation of 0.01 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "st-kitts-and-nevis", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.005 TWh/yr anchor (IRENA RCS 2025 / NEVLEC/SKELEC) was 50% of St Kitts and Nevis's 2024 solar generation of 0.01 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "st-lucia", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.005 TWh/yr anchor (IRENA RCS 2025 / LUCELEC) was 50% of St Lucia's 2024 solar generation of 0.01 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "kiribati", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.005 TWh/yr anchor (IRENA Kiribati 2024) was 50% of Kiribati's 2024 solar generation of 0.01 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "tonga", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.005 TWh/yr anchor (IRENA Tonga 2024) was 50% of Tonga's 2024 solar generation of 0.01 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "bahamas", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.01 TWh/yr anchor (IRENA Bahamas 2024) was 50% of the Bahamas' 2024 solar generation of 0.02 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "barbados", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Barbados Renewables 2024) was 50% of Barbados's 2024 solar generation of 0.1 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "angola", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.2 TWh/yr anchor (IRENA Angola 2024) was 45% of Angola's 2024 solar generation of 0.44 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "senegal", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.3 TWh/yr anchor (IRENA Senegal 2024) was 44% of Senegal's 2024 solar generation of 0.68 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "algeria", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.4 TWh/yr anchor (IRENA Country Statistics 2024) was 40% of Algeria's 2024 solar generation of 0.99 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "togo", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Togo 2024) was 38% of Togo's 2024 solar generation of 0.13 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "ukraine-wind", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.5 TWh/yr anchor (Ember Ukraine 2024) was 35% of Ukraine's 2022 wind generation of 1.42 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "wind" },
  { id: "samoa", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.01 TWh/yr anchor (IRENA RCS 2025 / EPC Samoa) was 33% of Samoa's 2024 solar generation of 0.03 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "mauritius", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Mauritius 2024) was 29% of Mauritius's 2024 solar generation of 0.17 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "belarus-wind", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA RCS 2025 / Belenergo annual report) was 25% of Belarus's 2024 wind generation of 0.2 TWh (Our World in Data, from Ember and the Energy Institute) and cited no curtailment figure, so it was dropped on 2026-12-24.", profileKind: "wind" },
  { id: "iran", note: "No curtailment series collected; grid present, waste unpublished. The former loader fetched TAVANIR's site, then always served a typical solar shape at about 0.3 TWh/yr. That figure had no source and was 33% of Iran's 2024 solar generation of 0.9 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "mongolia", note: "No curtailment series collected; grid present, waste unpublished. The former loader fetched NPTG's site, then always served a typical wind shape at about 0.15 TWh/yr. That figure had no source and was 29% of Mongolia's 2024 wind generation of 0.51 TWh (Our World in Data, from Ember and the Energy Institute), so it was dropped on 2026-12-24.", profileKind: "wind" },
  { id: "colombia-solar", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.8 TWh/yr anchor (an IRENA-capacity × Ember-share split of XM's system-wide spill) was a share of hydro spill that the Colombia region already serves in full, so it was dropped on 2026-12-24.", profileKind: "solar" },
  { id: "zambia", note: "No spill series collected; grid present, waste unpublished. The Zambezi River Authority's daily table shows no spill at Lake Kariba (December 2026), but ZESCO publishes nothing for its dams on the Kafue. The former 0.5 TWh/yr anchor (Ember Zambia 2024) cited no spill figure, so it was dropped on 2026-12-25.", profileKind: "hydro-seasonal" },
  // December 2026: rows whose loader read no data and always served a typical
  // shape, at a figure without a source.
  { id: "ethiopia", note: "No spill series collected; grid present, waste unpublished. Until December 2026 the site showed a typical wet-season shape here at about 5 TWh/yr. That figure had no source, so it was dropped.", profileKind: "hydro-seasonal" },
  { id: "british-columbia", note: "No spill series collected; grid present, waste unpublished. BC Hydro reports no volume, and bought more power than it sold in the two years to March 2026 (Annual Service Plan Report 2025/26, p. 26). Until December 2026 the site showed a typical snowmelt shape here at about 1.5 TWh/yr. That figure had no source, so it was dropped.", profileKind: "hydro-seasonal", partOfCountry: true },
  { id: "saudi-solar", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical solar shape here at about 0.8 TWh/yr. It came from a 5.2% curtailment rate that this project's audit of June 2026 traced to solar irradiance (about 5.2 kWh a day per kW), not to curtailment, so it was dropped.", profileKind: "solar" },
  { id: "taiwan", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical wind and solar shape here at about 0.6 TWh/yr. That figure had no source, so it was dropped. The output shown is wind and solar together.", profileKind: "mixed", fuels: ["wind", "solar"] },
  { id: "morocco", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical wind and solar shape here at about 0.4 TWh/yr. It was scaled up from an assumed 3% of the wind output, so it was dropped. The output shown is wind, solar and hydro together.", profileKind: "mixed", fuels: ["wind", "solar", "hydro"] },
  { id: "kazakhstan", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical wind shape here at about 0.4 TWh/yr. It was an assumed 5 to 8% of the output, and the grid operator (KEGOC) publishes no volume, so it was dropped.", profileKind: "wind" },
  { id: "uae", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical solar shape here at about 0.3 TWh/yr. It named the statistical report of EWEC, the state's power buyer. The edition for 2025 gives the solar output but no curtailment, so the figure was dropped.", profileKind: "solar" },
  { id: "thailand", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical solar shape here at about 0.3 TWh/yr. That figure had no source, so it was dropped.", profileKind: "solar" },
  { id: "indonesia", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical solar shape here at about 0.3 TWh/yr. That figure had no source, so it was dropped.", profileKind: "solar" },
  { id: "egypt", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical solar shape here at about 0.3 TWh/yr. It was scaled up from about 200 hours of disconnections at the Benban park in 2024, so it was dropped.", profileKind: "solar" },
  { id: "manitoba", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical wind and hydro shape here at about 0.2 TWh/yr. That figure had no source, so it was dropped.", profileKind: "mixed", partOfCountry: true },
  { id: "nt-pilbara", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical solar shape here at about 0.2 TWh/yr. That figure had no source, so it was dropped.", profileKind: "solar", partOfCountry: true },
  { id: "pakistan-solar", note: "No curtailment series collected; grid present, waste unpublished. The regulator (NEPRA) counts the wind output that the grid could not take, but gives no figure for solar. The former 0.134 TWh/yr was an assumed tenth of the total, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "oman", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical solar shape here at 0.1 TWh/yr. That was an upper limit without a source, so it was dropped.", profileKind: "solar" },
  { id: "iraq-mainland", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical solar shape here at about 0.1 TWh/yr. That figure had no source, so it was dropped.", profileKind: "solar", partOfCountry: true },
  { id: "namibia", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical solar shape here at about 0.05 TWh/yr. It rested on the grid's hosting capacity of 275 MW (NamPower's business plan of 2025), not on lost output, so it was dropped.", profileKind: "solar" },
  { id: "kurdistan", note: "No curtailment series collected; grid present, waste unpublished. Until December 2026 the site showed a typical solar shape here at about 0.05 TWh/yr. That figure had no source, so it was dropped.", profileKind: "solar", partOfCountry: true },
  // December 2026: the remaining yearly anchors that cited no curtailment or spill
  // figure. A country's capacity or output says nothing about what it lost.
  { id: "ukraine", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.7 TWh/yr figure was 60% of an assumed 1.2 TWh/yr for all of Ukraine, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "congo-drc", note: "No spill series collected; grid present, waste unpublished. Its former 0.5 TWh/yr anchor (IRENA DRC 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "tanzania", note: "No spill series collected; grid present, waste unpublished. Its former 0.5 TWh/yr anchor (IRENA Tanzania 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "costa-rica", note: "No spill series collected; grid present, waste unpublished. The regional energy organisation (OLACDE, June 2025, p. 3) speaks of up to 800 GWh of spill in earlier years, but names no year. Its former 0.3 TWh/yr anchor (IRENA Costa Rica 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "mozambique", note: "No spill series collected; grid present, waste unpublished. Its former 0.3 TWh/yr anchor (IRENA Mozambique 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "panama", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.2 TWh/yr anchor (National Energy Secretariat 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "uganda", note: "No spill series collected; grid present, waste unpublished. Its former 0.2 TWh/yr anchor (ERA, the electricity regulator, 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "azerbaijan", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.2 TWh/yr anchor (IRENA Azerbaijan 2024) cited no curtailment figure, so it was dropped in December 2026. The output shown is solar and wind together.", profileKind: "mixed", fuels: ["solar", "wind"] },
  { id: "uzbekistan", note: "No curtailment series collected; grid present, waste unpublished. In 2024 the Eurasian Development Bank projected 2.1 TWh of wind and solar cuts for 2026, which is a forecast and not a count. Its former 0.2 TWh/yr anchor (IRENA Uzbekistan 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "cambodia", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.2 TWh/yr anchor (IRENA Cambodia 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "cuba", note: "No curtailment series collected; grid present, waste unpublished. The energy minister said in May 2026 that solar parks have to be limited, but gave no volume. Its former 0.1 TWh/yr anchor (UNE and Ember, 2024) cited no curtailment figure, so it was dropped in December 2026. The output shown is solar, wind and hydro together.", profileKind: "mixed", fuels: ["solar", "wind", "hydro"] },
  { id: "cameroon", note: "No spill series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Cameroon 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "armenia", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Armenia 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "kyrgyzstan", note: "No spill series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Kyrgyzstan 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "tajikistan", note: "No spill series collected; grid present, waste unpublished. The utility put the water let past its turbines at about 6.8 TWh for 2012 and at more than 6 TWh for 2017. Exports to Uzbekistan have resumed and output has grown since, so neither is used. Its former 0.1 TWh/yr anchor (IRENA Tajikistan 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "turkmenistan", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Turkmenistan 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "yemen", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Yemen 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "sri-lanka", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Sri Lanka 2024) cited no curtailment figure, so it was dropped in December 2026. The output shown is solar and wind together.", profileKind: "mixed", fuels: ["solar", "wind"] },
  { id: "bhutan", note: "No spill series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Bhutan 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "singapore", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Singapore 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "papua-new-guinea", note: "No spill series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Papua New Guinea 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "congo-republic", note: "No spill series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Congo Republic 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "guinea", note: "No spill series collected; grid present, waste unpublished. Its former 0.1 TWh/yr anchor (IRENA Guinea 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "palestine", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.08 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "russia-murmansk-wind", note: "No curtailment series collected; grid present, waste unpublished. The system operator (SO UPS) reported limits of 84 MW in September 2024 and 77 MW in November, but not the energy. The former 0.07 TWh/yr was an estimate from those two, so it was dropped in December 2026.", profileKind: "wind", partOfCountry: true },
  { id: "ecuador", note: "No spill series collected; grid present, waste unpublished. The operator counts the water that it spills, not the energy: 1,645 million m³ at Mazar-Amaluza and 1,213 at Daule Peripa in 2025 (CENACE, yearly report 2025, p. 67). Its former 0.05 TWh/yr anchor (IRENA Ecuador 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "gabon", note: "No spill series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Gabon 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "madagascar", note: "No spill series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Madagascar 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "malawi", note: "No spill series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Malawi 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "rwanda", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Rwanda 2024) cited no curtailment figure, so it was dropped in December 2026. The output shown is hydro and solar together.", profileKind: "mixed", fuels: ["hydro", "solar"] },
  { id: "haiti", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Haiti 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "lebanon", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Lebanon 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "burundi", note: "No spill series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Burundi 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "equatorial-guinea", note: "No spill series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Equatorial Guinea 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "liberia", note: "No spill series collected; grid present, waste unpublished. Its former 0.05 TWh/yr anchor (IRENA Liberia 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "belize", note: "No spill series collected; grid present, waste unpublished. Its former 0.02 TWh/yr anchor (IRENA Belize 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "north-macedonia-solar", note: "No curtailment series collected; grid present, waste unpublished. In May 2025 the grid operator (MEPSO) was allowed to disconnect solar plants over the holidays, as at Easter, but no volume was given. The former 0.02 TWh/yr was an assumed 2% of the output, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "belarus-solar", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.02 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "fiji", note: "No spill series collected; grid present, waste unpublished. Its former 0.02 TWh/yr anchor (IRENA Fiji 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "central-african-republic", note: "No spill series collected; grid present, waste unpublished. Its former 0.02 TWh/yr anchor (IRENA Central African Republic 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "chad", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.02 TWh/yr anchor (IRENA Chad 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "djibouti", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.02 TWh/yr anchor (IRENA Djibouti 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "gambia", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.02 TWh/yr anchor (IRENA Gambia 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "guinea-bissau", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.02 TWh/yr anchor (IRENA Guinea-Bissau 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "lesotho", note: "No spill series collected; grid present, waste unpublished. Its former 0.02 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "sierra-leone", note: "No spill series collected; grid present, waste unpublished. Its former 0.02 TWh/yr anchor (IRENA Sierra Leone 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "east-timor", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.02 TWh/yr anchor (IRENA Timor-Leste 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "dominica", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.01 TWh/yr anchor (IRENA Dominica 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "grenada", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.01 TWh/yr anchor (IRENA Grenada 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "andorra", note: "No spill series collected; grid present, waste unpublished. Its former 0.01 TWh/yr anchor (IRENA Andorra 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "liechtenstein", note: "No spill series collected; grid present, waste unpublished. Its former 0.01 TWh/yr anchor (IRENA Liechtenstein 2024) cited no spill figure, so it was dropped in December 2026.", profileKind: "hydro-seasonal" },
  { id: "comoros", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.01 TWh/yr anchor (IRENA Comoros 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "eritrea", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.01 TWh/yr anchor (IRENA Eritrea 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "seychelles", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.01 TWh/yr anchor (IRENA Seychelles 2024) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "maldives", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.01 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "serbia-solar", note: "No curtailment series collected; grid present, waste unpublished. The former 0.007 TWh/yr was an assumed 2% of the output, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "antigua-and-barbuda", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.005 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "st-vincent", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.005 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "monaco", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.005 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "san-marino", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.005 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "sao-tome", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.005 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "jamaica", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.003 TWh/yr figure named no document, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "marshall-islands", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.002 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "micronesia", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.002 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "palau", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.002 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "nauru", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.001 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  { id: "tuvalu", note: "No curtailment series collected; grid present, waste unpublished. Its former 0.001 TWh/yr anchor (IRENA Renewable Capacity Statistics 2025) cited no curtailment figure, so it was dropped in December 2026.", profileKind: "solar" },
  // Countries and territories that had no row until 2026-12-26.
  { id: "faroe-islands-hydro", note: "Output from the utility, SEV. No figure for spilled water is collected, so the waste is unpublished.", profileKind: "hydro-seasonal", annualGeneration: { twh: 0.102, year: 2025 } },
  { id: "suriname", note: "Output of the Afobaka dam, from Staatsolie, which owns it. No figure for spilled water is collected, so the waste is unpublished.", profileKind: "hydro-seasonal", annualGeneration: { twh: 0.866, year: 2025 } },
  { id: "guyana", note: "No figure for curtailed solar is collected, so the waste is unpublished.", profileKind: "solar" },
  { id: "trinidad-and-tobago", note: "No figure for curtailed solar is collected, so the waste is unpublished.", profileKind: "solar" },
  { id: "aruba", note: "No figure for curtailed wind or solar is collected, so the waste is unpublished.", profileKind: "mixed", fuels: ["wind", "solar"] },
  { id: "curacao", note: "Output from the utility, Aqualectra: 331 GWh of wind and 9 of solar. No figure for curtailed output is collected, so the waste is unpublished.", profileKind: "mixed", fuels: ["wind", "solar"], annualGeneration: { twh: 0.34, year: 2025 } },
  { id: "caribbean-netherlands", note: "Bonaire, Sint Eustatius and Saba. Output from Statistics Netherlands: 26 GWh of wind and 23 of solar. No figure for curtailed output is collected, so the waste is unpublished.", profileKind: "mixed", fuels: ["wind", "solar"], annualGeneration: { twh: 0.049, year: 2024 } },
  { id: "cayman-islands", note: "No figure for curtailed solar is collected, so the waste is unpublished.", profileKind: "solar" },
  { id: "turks-and-caicos", note: "No figure for curtailed solar is collected, so the waste is unpublished.", profileKind: "solar" },
  { id: "british-virgin-islands", note: "No figure for curtailed solar is collected, so the waste is unpublished.", profileKind: "solar" },
  { id: "montserrat", note: "No figure for curtailed solar is collected, so the waste is unpublished.", profileKind: "solar" },
  { id: "cook-islands", note: "No figure for curtailed solar is collected, so the waste is unpublished.", profileKind: "solar" },
  { id: "mayotte", note: "Output from the energy regulator of France, which counts what the utility buys. No figure for curtailed solar is collected, so the waste is unpublished.", profileKind: "solar", annualGeneration: { twh: 0.031, year: 2024 } },
  { id: "falkland-islands", note: "Output of the Sand Bay wind farm in the year to June 2018, about 30% of Stanley's power. No figure for curtailed wind is collected, so the waste is unpublished.", profileKind: "wind", annualGeneration: { twh: 0.0055, year: 2018 } },
  { id: "congo-drc-solar", note: "This row first showed an output of 2.5 TWh in 2024, from Our World in Data. Ember's own table has 0.16. No figure for curtailed solar is collected, so the waste is unpublished.", profileKind: "solar" },
];

/**
 * Fleets that make 1 TWh a year or more and had no row until December 2026. Each
 * marker shows its country's yearly output, so that the gap can be seen at its
 * size. tests/data/national-fleets.test.ts keeps the list complete.
 */
const HYDRO_FLEETS = [
  "russia-mainland", "us-hydro", "india-hydro", "vietnam-hydro", "japan-hydro", "turkey-hydro", "venezuela-hydro",
  "france-hydro", "sweden-hydro", "austria-hydro", "switzerland-hydro", "laos-hydro",
  "pakistan-hydro", "spain-hydro", "indonesia-hydro", "germany-hydro", "mexico-hydro", "iran-hydro",
  "north-korea-hydro", "portugal-hydro", "egypt-hydro", "finland-hydro", "romania-hydro",
  "australia-hydro", "sudan-hydro", "kazakhstan-hydro", "ukraine-hydro", "angola-hydro",
  "serbia-hydro", "philippines-hydro", "myanmar-hydro", "nigeria-hydro", "ghana-hydro",
  "uzbekistan-hydro", "albania-hydro", "bosnia-and-herzegovina", "panama-hydro", "sri-lanka-hydro", "croatia-hydro",
  "thailand-hydro", "guatemala-hydro", "uk-hydro", "slovenia-hydro", "slovakia-hydro",
  "cambodia-hydro", "south-korea-hydro", "taiwan-hydro", "honduras-hydro", "greece-hydro",
  "bolivia-hydro", "latvia-hydro", "kenya-hydro", "cote-divoire-hydro", "azerbaijan-hydro",
  "bulgaria-hydro", "czech-republic-hydro", "el-salvador-hydro", "poland-hydro", "armenia-hydro",
  "iraq-hydro", "dominican-republic-hydro", "north-macedonia-hydro", "montenegro", "south-africa-hydro",
  "namibia-hydro",
];
const GEOTHERMAL_FLEETS = [
  "us-geo", "indonesia-geo", "philippines-geo", "turkey-geo", "italy-geo", "iceland-geo",
  "japan-geo", "mexico-geo", "costa-rica-geo", "el-salvador-geo",
];
const WIND_FLEETS = [
  "vietnam-wind", "egypt-wind", "thailand-wind", "uzbekistan-wind", "jordan-wind", "saudi-wind",
  "iran-wind", "costa-rica-wind", "ethiopia-wind",
];
const SOLAR_FLEETS = [
  "argentina-solar", "russia-solar", "kazakhstan-solar", "kenya-solar",
];

/** Output from the sources that these two rows name: the table has none for them. */
const FLEET_OUTPUT: Readonly<Record<string, AnnualGeneration>> = {
  "japan-geo": { twh: 3.9, year: 2024 },
  "mexico-geo": { twh: 3.5, year: 2024 },
};

/** What is known about a fleet's lost energy, where there is something to say. */
const FLEET_NOTES: Readonly<Record<string, string>> = {
  "russia-mainland": "Until December 2026 the site showed a typical spring shape for European Russia here, at about 1 TWh/yr. That figure had no source, so it was dropped.",
  "spain-hydro": "REE's daily files have 3.8 TWh of hydro turned down in 2025, to make room for other plants. They do not say how much of that water stayed in the reservoirs, so it is not counted as lost.",
};

function fleets(ids: readonly string[], fuel: string, profileKind: ProfileKind): TsoGridMarker[] {
  return ids.map((id) => ({
    id,
    note: [`One marker for the country's whole ${fuel} fleet.`, FLEET_NOTES[id]].filter(Boolean).join(" "),
    profileKind,
    annualGeneration: FLEET_OUTPUT[id],
  }));
}

const FLEETS: readonly TsoGridMarker[] = [
  ...fleets(HYDRO_FLEETS, "hydro", "hydro-seasonal"),
  ...fleets(GEOTHERMAL_FLEETS, "geothermal", "flat"),
  ...fleets(WIND_FLEETS, "wind", "wind"),
  ...fleets(SOLAR_FLEETS, "solar", "solar"),
];

export const TSO_GRID_MARKERS: readonly TsoGridMarker[] = [...GRIDS, ...FLEETS];

/** Region ids served as unpublished grid markers. */
export const TSO_GRID_MARKER_IDS: ReadonlySet<string> = new Set(TSO_GRID_MARKERS.map((m) => m.id));

/** The markers that each stand for a country's whole fleet of one fuel. */
export const FLEET_MARKER_IDS: ReadonlySet<string> = new Set(FLEETS.map((m) => m.id));
