import { readFileSync } from "node:fs";
import { mapWithConcurrency } from "../lib/concurrency.js";
import { join } from "node:path";
import { abortInflightFetches } from "../lib/fetch.js";
import { softStopMs } from "../lib/loader-deadline.js";
import { DEFAULT_STALENESS_THRESHOLD_HOURS, withFallback, type LoaderBudget } from "../lib/resilient.js";
import type { RegionData } from "../lib/types.js";
import { unpublishedEmptyRegion } from "../lib/waste-status.js";
import {
  acerNote,
  atTodaysRate,
  fetchEntsoeZone,
  noteWithRate,
  parseEntsoeXml as parseEntsoeXmlImpl,
  buildZoneData as buildZoneDataImpl,
} from "../lib/entsoe.js";
import { pathToFileURL } from "url";

/**
 * What Italy's grid operator Terna cut in 2025: 640 GWh of wind and 162 of solar, by the
 * regulator ARERA (report 301/2026, pp. 17-19). It gives the wind of the South and the
 * Centre-South and the solar of the Centre-South. The other zones share the rest by their
 * output. docs/data-source-log.md has the output that each volume is divided by.
 */
const arera = (volume: string) =>
  `${volume} was cut in 2025, by the regulator ARERA's count. It gives no months, so the share is the same all year.`;
const ITALY = {
  centreSouthWind: arera("272 GWh of the Centre-South's wind"),
  southWind: arera("257 GWh of the South's wind"),
  otherWind: arera("111 GWh of wind outside the South and the Centre-South"),
  centreSouthSolar: arera("101 GWh of the Centre-South's solar"),
  otherSolar: arera("61 GWh of solar outside the Centre-South"),
};

export const ZONES = [
  // Spain, Poland and Greece are not here: the volumes cut there are published
  // (spain-esios.json.ts, poland-curtailment.json.ts, greece.json.ts). Nor are the Netherlands,
  // Switzerland and Hungary's solar: what they lose goes by the price, not by the
  // output (europe-low-prices.json.ts).
  {
    id: "portugal-wind",
    domain: "10YPT-REN------W",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.005 }],
    sourceNote: "The renewables association APREN counts 108 GWh of lost wind and solar from April to September 2026, 1.2% of output, and next to nothing in winter. Over a year that is about 0.5%.",
  },
  {
    id: "portugal-solar",
    domain: "10YPT-REN------W",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0.005 }],
    sourceNote: "The renewables association APREN counts 108 GWh of lost wind and solar from April to September 2026, 1.2% of output, and next to nothing in winter. Over a year that is about 0.5%.",
  },
  // German TSO zones (germany-50hertz-*, germany-amprion-*, germany-tennet-de-*, germany-transnetbw-*)
  // removed 2026-06-25: replaced by germany-curtailment.json.ts (netztransparenz.de measured
  // renewable curtailment). The new loader is authoritative; its withFallback covers outages.
  {
    id: "finland-wind",
    domain: "10YFI-1--------U",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.0087 }],
    sourceNote: acerNote("Finland"),
  },
  {
    id: "finland-solar",
    domain: "10YFI-1--------U",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0.0087 }],
    sourceNote: acerNote("Finland"),
  },
  {
    id: "romania-wind",
    domain: "10YRO-TEL------P",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.0001 }],
    sourceNote: acerNote("Romania"),
  },
  {
    id: "romania-solar",
    domain: "10YRO-TEL------P",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0.0001 }],
    sourceNote: acerNote("Romania"),
  },
  {
    id: "italy-north-zone-wind",
    domain: "10Y1001A1001A73I",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.015 }],
    sourceNote: ITALY.otherWind,
  },
  {
    id: "italy-north-zone-solar",
    domain: "10Y1001A1001A73I",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0.0026 }],
    sourceNote: ITALY.otherSolar,
  },
  {
    id: "italy-sicily-wind",
    domain: "10Y1001A1001A75E",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.015 }],
    sourceNote: ITALY.otherWind,
  },
  {
    id: "italy-sicily-solar",
    domain: "10Y1001A1001A75E",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0.0026 }],
    sourceNote: ITALY.otherSolar,
  },
  {
    id: "italy-sardinia-wind",
    domain: "10Y1001A1001A74G",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.015 }],
    sourceNote: ITALY.otherWind,
  },
  {
    id: "italy-sardinia-solar",
    domain: "10Y1001A1001A74G",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0.0026 }],
    sourceNote: ITALY.otherSolar,
  },
  {
    id: "italy-cnord-wind",
    domain: "10Y1001A1001A70O",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.015 }],
    sourceNote: ITALY.otherWind,
  },
  {
    id: "italy-cnord-solar",
    domain: "10Y1001A1001A70O",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0.0026 }],
    sourceNote: ITALY.otherSolar,
  },
  {
    id: "italy-csud-wind",
    domain: "10Y1001A1001A71M",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.063 }],
    sourceNote: ITALY.centreSouthWind,
  },
  {
    id: "italy-csud-solar",
    domain: "10Y1001A1001A71M",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0.014 }],
    sourceNote: ITALY.centreSouthSolar,
  },
  {
    id: "italy-sud-wind",
    domain: "10Y1001A1001A788",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.027 }],
    sourceNote: ITALY.southWind,
  },
  {
    id: "italy-sud-solar",
    domain: "10Y1001A1001A788",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0.0026 }],
    sourceNote: ITALY.otherSolar,
  },
  {
    id: "italy-calabria-wind",
    domain: "10Y1001C--00096J",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.015 }],
    sourceNote: ITALY.otherWind,
  },
  {
    id: "italy-calabria-solar",
    domain: "10Y1001C--00096J",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0.0026 }],
    sourceNote: ITALY.otherSolar,
  },
  {
    id: "sweden-north",
    domain: "10Y1001A1001A46L",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.01 }],
    sourceNote: "Wind of the price area SE3, in the middle of Sweden. The rate is a regional default without a source.",
  },
  {
    id: "sweden-south-wind",
    domain: "10Y1001A1001A47J",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.02 }],
    sourceNote: "SE4 wind: regional default ~2%.",
  },
  {
    id: "sweden-south-solar",
    domain: "10Y1001A1001A47J",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0.07 }],
    sourceNote: "SE4 solar: PV-heavy per SE4 grid characteristics.",
  },
  {
    id: "hungary-wind",
    domain: "10YHU-MAVIR----U",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "We found no published figure for the wind output that Hungary loses.",
    wasteStatus: "unpublished",
  },
  {
    id: "czech-republic-wind",
    domain: "10YCZ-CEPS-----N",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "We found no published figure for the wind output that Czechia loses.",
    wasteStatus: "unpublished",
  },
  {
    id: "czech-republic-solar",
    domain: "10YCZ-CEPS-----N",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "We found no published figure for the solar output that Czechia loses.",
    wasteStatus: "unpublished",
  },
  {
    id: "bulgaria-wind",
    domain: "10YCA-BULGARIA-R",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "We found no published figure for the wind output that Bulgaria loses.",
    wasteStatus: "unpublished",
  },
  {
    id: "bulgaria-solar",
    domain: "10YCA-BULGARIA-R",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "We found no published figure for the solar output that Bulgaria loses.",
    wasteStatus: "unpublished",
  },
  {
    id: "serbia-wind",
    domain: "10YCS-SERBIATSOV",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "We found no published figure for the wind output that Serbia loses.",
    wasteStatus: "unpublished",
  },
  // serbia-solar removed 2026-06-06: ENTSO-E A75 B16 feed ceased ~2026-05-13.
  // EMS Serbia is a non-EU Energy Community TSO; EU Reg 543/2013 does not bind
  // it and reporting is voluntary. Reverted to estimated anchor in statics.json.ts.
  {
    id: "bosnia-and-herzegovina",
    domain: "10YBA-JPCC-----D",
    technologies: [],
    sourceNote: "BH Krajina A75 feed; hydro-dominated system. Structural hydro spill excluded per methodology.",
  },
  // BH wind+solar added (world-expansion, 2026-06-17): ENTSO-E A75 B16/B19 live-probed for 10YBA-JPCC (both non-empty). The hydro aggregate above stays empty (structural spill excluded); these add the VRE-curtailment fuels.
  {
    id: "north-macedonia-wind",
    domain: "10YMK-MEPSO----8",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "We found no published figure for the wind output that North Macedonia loses.",
    wasteStatus: "unpublished",
  },
  // north-macedonia-solar removed 2026-06-06: ENTSO-E A75 B16 feed ceased ~2026-05-13.
  // MEPSO is a non-EU Energy Community TSO; EnC Secretariat 2023 report found
  // transparency "well below required levels" with 543/2013 not transposed into
  // national law. Reverted to estimated anchor in statics.json.ts. Note: NMK solar
  // capacity grew to 833 MW (end-2024) → 1.2 GW (end-2025); curtailment is real
  // and growing but no machine-readable live source is available.
  {
    id: "montenegro",
    domain: "10YCS-CG-TSO---S",
    technologies: [],
    sourceNote: "CGES Montenegro A75 feed; hydro-dominated system. Structural hydro spill excluded per methodology.",
  },
  // montenegro-wind added (world-expansion, 2026-06-17): ENTSO-E A75 B19 live-probed non-empty.
  // montenegro-solar deliberately NOT added — B16 returns no data: CGES is a non-EU Energy Community
  // TSO, the same B16 gap that removed serbia-solar / north-macedonia-solar above. Wind only.
  {
    id: "croatia-wind",
    domain: "10YHR-HEP------M",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.0033 }],
    sourceNote: acerNote("Croatia"),
  },
  {
    id: "croatia-solar",
    domain: "10YHR-HEP------M",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0.0033 }],
    sourceNote: acerNote("Croatia"),
  },
  {
    id: "slovenia-wind",
    domain: "10YSI-ELES-----O",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "We found no published figure for the wind output that Slovenia loses.",
    wasteStatus: "unpublished",
  },
  {
    id: "slovenia-solar",
    domain: "10YSI-ELES-----O",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "We found no published figure for the solar output that Slovenia loses.",
    wasteStatus: "unpublished",
  },
  {
    id: "slovakia-wind",
    domain: "10YSK-SEPS-----K",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "We found no published figure for the wind output that Slovakia loses.",
    wasteStatus: "unpublished",
  },
  {
    id: "slovakia-solar",
    domain: "10YSK-SEPS-----K",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "We found no published figure for the solar output that Slovakia loses.",
    wasteStatus: "unpublished",
  },
  // Lithuania + Latvia were here until 2026-05-11. Removed because Litgrid/AST
  // publish no verifiable A75 curtailment rate; the loader was producing values
  // but they were always clobbered by the statics.json.ts IRENA 2024 anchor in
  // index.md (`...statics` spread runs after the explicit ENTSO-E wiring). Now
  // tier="estimated" in regions.ts and flowing purely from statics.
  {
    id: "estonia-wind",
    domain: "10Y1001A1001A39I",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "We found no published figure for the wind output that Estonia loses.",
    wasteStatus: "unpublished",
  },
  {
    id: "estonia-solar",
    domain: "10Y1001A1001A39I",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "We found no published figure for the solar output that Estonia loses.",
    wasteStatus: "unpublished",
  },
  {
    id: "luxembourg-wind",
    domain: "10YLU-CEGEDEL-NQ",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "We found no published figure for the wind output that Luxembourg loses.",
    wasteStatus: "unpublished",
  },
  {
    id: "luxembourg-solar",
    domain: "10YLU-CEGEDEL-NQ",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "We found no published figure for the solar output that Luxembourg loses.",
    wasteStatus: "unpublished",
  },
  {
    id: "moldova-wind",
    domain: "10Y1001A1001A990",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "We found no published figure for the wind output that Moldova loses.",
    wasteStatus: "unpublished",
  },
  {
    id: "moldova-solar",
    domain: "10Y1001A1001A990",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "We found no published figure for the solar output that Moldova loses.",
    wasteStatus: "unpublished",
  },
  // Malta was here until 2026-05-11. Enemalta's A75 feed returns zero curtailment
  // (the loader produced peakGW=0); reverted to estimated and flowing from statics.
  // Re-added 2026-09-20 as generation-only (rate 0, waste unpublished) so the
  // grid is collected without restamping live zero waste.
  {
    id: "malta",
    domain: "10Y1001A1001A93C",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "Enemalta A75 solar generation. Waste unpublished — A75 zero curtailment is not a measured-zero finding.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "austria-wind",
    domain: "10YAT-APG------L",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0.0002 }],
    sourceNote: acerNote("Austria"),
  },
  {
    id: "austria-solar",
    domain: "10YAT-APG------L",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0.0002 }],
    sourceNote: acerNote("Austria"),
  },
  {
    id: "latvia-wind",
    domain: "10YLV-1001A00074",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "AST Latvia A75 wind generation. Waste unpublished — prior live zeros were unverified.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "latvia-solar",
    domain: "10YLV-1001A00074",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "AST Latvia A75 solar generation. Waste unpublished.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "lithuania-wind",
    domain: "10YLT-1001A00070",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "Litgrid A75 wind generation. Waste unpublished — prior live zeros were unverified.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "lithuania-solar",
    domain: "10YLT-1001A00070",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "Litgrid A75 solar generation. Waste unpublished.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "sweden-se1-wind",
    domain: "10Y1001A1001A44P",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "Svenska kraftnät SE1 wind generation. sweden-north remains the existing SE3-labelled row; this id is new. Waste unpublished.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "sweden-se1-solar",
    domain: "10Y1001A1001A44P",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "Svenska kraftnät SE1 solar generation. Waste unpublished.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "sweden-se2-wind",
    domain: "10Y1001A1001A45N",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "Svenska kraftnät SE2 wind generation (real SE2 EIC). Waste unpublished.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "sweden-se2-solar",
    domain: "10Y1001A1001A45N",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "Svenska kraftnät SE2 solar generation. Waste unpublished.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "bosnia-wind",
    domain: "10YBA-JPCC-----D",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "NOS BiH A75 wind generation. Hydro spill stays unpublished. Waste unpublished.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "bosnia-solar",
    domain: "10YBA-JPCC-----D",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "NOS BiH A75 solar generation. Waste unpublished.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "montenegro-wind",
    domain: "10YCS-CG-TSO---S",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "CGES A75 wind generation. Waste unpublished.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "montenegro-solar",
    domain: "10YCS-CG-TSO---S",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "CGES A75 solar generation. Waste unpublished.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "albania",
    domain: "10YAL-KESH-----5",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "OST Albania A75 solar generation (observer). Waste unpublished; empty A75 stays a grid marker.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "kosovo-wind",
    domain: "10YCS-KOSTT-----B",
    technologies: [{ psrType: "B19", fuel: "wind", rate: 0 }],
    sourceNote: "KOSTT Kosovo A75 wind generation. Waste unpublished; empty A75 stays a grid marker.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
  {
    id: "kosovo-solar",
    domain: "10YCS-KOSTT-----B",
    technologies: [{ psrType: "B16", fuel: "solar", rate: 0 }],
    sourceNote: "KOSTT Kosovo A75 solar generation. Waste unpublished.",
    wasteStatus: "unpublished",
    allowEmpty: true,
  },
] as const;

type Zone = (typeof ZONES)[number];

export const parseEntsoeXml = parseEntsoeXmlImpl;
export const buildZoneData = buildZoneDataImpl;

/** A zone's record of an earlier build, with the rate and the note that ZONES has today. */
function withZonesRate(record: RegionData, zone: Zone): RegionData {
  const [technology] = zone.technologies;
  if (!technology) return record;
  return atTodaysRate(record, {
    rate: technology.rate,
    sourceNote: noteWithRate(zone),
    wasteStatus: "wasteStatus" in zone ? zone.wasteStatus : undefined,
  });
}

const FAILED_NOTE = "ENTSO-E fetch failed with no last-good cache; waste unpublished.";
const NOT_REACHED_NOTE =
  "ENTSO-E was not fetched before the loader's time budget ran out, and there is no last-good cache; waste unpublished.";

/**
 * One record per zone, fetched a few at a time, longest since its last fetch first.
 *
 * A zone whose requests did not all answer keeps its last-good record (cached,
 * or degraded past 24 h); an allowEmpty zone with none becomes an unpublished
 * marker; any other zone with none fails the loader. The loader stops itself
 * at `softStopMs` of the budget withFallback gives it, aborts every request
 * still open, and treats the zones it did not finish the same way, so a slow
 * ENTSO-E costs those zones their freshness and nothing else.
 *
 * On 2026-09-29 (run 36572293601) requests timed out zone by zone and the
 * loader hit withFallback's 180 s deadline. withFallback threw away every zone
 * fetched by then and served the 54-zone snapshot from 17 Jun as `degraded`,
 * dropping the 18 zones that snapshot lacks.
 */
export async function collectEntsoeZones(
  budget: LoaderBudget = { deadlineMs: 0, startedAt: Date.now() },
): Promise<Record<string, RegionData>> {
  // Every request needs it. Failing here, before any zone, lets withFallback
  // serve the snapshot whole, as it did when every zone failed on it.
  if (!process.env.ENTSOE_API_TOKEN) throw new Error("ENTSOE_API_TOKEN not set");

  const cachePath = join(process.cwd(), "data", "snapshots", "last-good", "entsoe.json");
  let previous: Record<string, RegionData> = {};
  try {
    previous = JSON.parse(readFileSync(cachePath, "utf-8")) as Record<string, RegionData>;
  } catch { /* no previous cache */ }

  const answeredInMs: number[] = []; // how long each zone took whose requests all answered
  let keptLastGood = 0; // zones that kept their last-good record
  let markers = 0; // allowEmpty zones with none, made unpublished markers

  const fallback = (zone: Zone, note: string): RegionData => {
    const prev = previous[zone.id] && withZonesRate(previous[zone.id], zone);
    if (!prev) {
      if ("allowEmpty" in zone && zone.allowEmpty) {
        markers++;
        // `degraded`, not the `cached` an estimated-tier zone otherwise gets:
        // nothing was fetched, and the marker's lastSuccessAt is only the time
        // it was made. A `cached` marker read as a fresh reading to anything
        // counting regions that report (the dashboard's reporting figure,
        // scripts/silent_regions.py), which hid exactly the outage it stands in for.
        return { ...unpublishedEmptyRegion(zone.id, `${zone.sourceNote} ${note}`), sourceStatus: "degraded" };
      }
      throw new Error(`ENTSO-E zone ${zone.id} failed and no cached data available`);
    }
    keptLastGood++;
    const lastSuccessAt = prev.lastSuccessAt ?? prev.lastUpdated ?? "";
    const ageHours = lastSuccessAt
      ? (Date.now() - new Date(lastSuccessAt).getTime()) / 3_600_000
      : Infinity;
    // A record stored as `degraded` stood in for a failed fetch (a marker, or
    // an old copy) and stays `degraded`: its lastSuccessAt may be only the time
    // it was made. Since snapshots roll from build to build
    // (scripts/lib/rolling-last-good.ts), the previous build's marker is
    // exactly what `previous` holds after a second failure.
    const stale = prev.sourceStatus === "degraded" || ageHours > DEFAULT_STALENESS_THRESHOLD_HOURS;
    return { ...prev, sourceStatus: stale ? "degraded" : "cached" };
  };

  let stopped = false;
  const stopAfterMs = softStopMs(budget.deadlineMs);
  const stopTimer = stopAfterMs > 0
    ? setTimeout(() => {
        stopped = true;
        // Every request still open is this loader's: nothing else runs in its process.
        abortInflightFetches(`entsoe stopped at its ${stopAfterMs / 1000}s budget`);
      }, Math.max(0, budget.startedAt + stopAfterMs - Date.now()))
    : undefined;

  const fetchZone = async (zone: (typeof ZONES)[number]): Promise<RegionData> => {
    const askedAt = Date.now();
    const data = await fetchEntsoeZone(zone);
    answeredInMs.push(Date.now() - askedAt);
    return data;
  };

  // Zones are fetched a few at a time. Serially, a stalled ENTSO-E API costs
  // (timeout × attempts) per zone — 126 s × 52 zones on 2026-09-10, past
  // Vercel's 45-minute build limit. With 20 at a time the budget reaches the whole list
  // when an answer takes up to 50 s. ENTSO-E allows 400 requests a minute, and a build
  // makes about 80.
  const zoneConcurrency = Number(process.env.ENTSOE_ZONE_CONCURRENCY) || 20;

  // The zone whose last fetch is longest ago goes first. A slow ENTSO-E costs the zones
  // at the end their turn, and in the order of the table those were the same ones every
  // time: on 25 December 2026 the last 11 still had their data of 20 December. A zone
  // without a record, or with the marker of a failed fetch, was never fetched. Zones that
  // never answer stay in front, but 40 of them still leave the other 20 a turn.
  const fetchedAt = ({ id }: (typeof ZONES)[number]): number => {
    const prev = previous[id];
    const isMarker = prev?.sourceStatus === "degraded" && !prev.generationTotalTWh;
    return isMarker ? 0 : Date.parse(prev?.lastSuccessAt ?? "") || 0;
  };
  const oldestFirst = ZONES.map((_, i) => i).sort((a, b) => fetchedAt(ZONES[a]) - fetchedAt(ZONES[b]));

  const failedOnce: number[] = []; // ZONES indexes whose first attempt failed
  let retriedOk = 0;
  const perZone: (RegionData | undefined)[] = [];
  try {
    const firstPass = await mapWithConcurrency(oldestFirst, zoneConcurrency, async (zoneIndex): Promise<RegionData | undefined> => {
      const zone = ZONES[zoneIndex];
      if (zone.technologies.length === 0) {
        // Zones where structural spill is excluded per methodology.
        // Preserve previous cache if available; otherwise emit honest zero.
        return previous[zone.id] ?? {
          regionId: zone.id,
          profile: Array(24).fill(0),
          latestProfile: null,
          totalTWh: 0,
          peakGW: 0,
          lastUpdated: new Date().toISOString(),
          lastSuccessAt: new Date().toISOString(),
          sourceNote: zone.sourceNote,
          wasteStatus: "unpublished",
          generationProfile: Array(24).fill(0),
          generationTotalTWh: 0,
        };
      }
      if (stopped) return fallback(zone, NOT_REACHED_NOTE);
      try {
        return await fetchZone(zone);
      } catch (err) {
        console.warn(`ENTSO-E zone ${zone.id} failed: ${(err as Error).message}`);
        failedOnce.push(zoneIndex);
        return undefined; // settled in the second pass below
      }
    });
    oldestFirst.forEach((zoneIndex, j) => { perZone[zoneIndex] = firstPass[j]; });

    // Second pass: a zone that failed in the first pass gets one more try while
    // the budget lasts. Most failures are single requests timing out in a busy
    // minute (about six zones a build in Nov 2026), and the fallback they cost
    // is the committed last-good record, which can be months old.
    // Skipped when no zone answered at all (an outage, or a bad token: retrying
    // would only double the load on ENTSO-E).
    const retry = failedOnce.length > 0 && answeredInMs.length > 0;
    if (failedOnce.length > 0) {
      const retried = await mapWithConcurrency(failedOnce, zoneConcurrency, async (i): Promise<RegionData> => {
        const zone = ZONES[i];
        // These zones made a request that failed, so FAILED_NOTE, even when the stop fell first.
        if (!retry || stopped) return fallback(zone, FAILED_NOTE);
        try {
          const data = await fetchZone(zone);
          retriedOk++;
          return data;
        } catch (err) {
          console.warn(`ENTSO-E zone ${zone.id} failed again on retry: ${(err as Error).message}`);
          return fallback(zone, FAILED_NOTE);
        }
      });
      failedOnce.forEach((zoneIndex, j) => { perZone[zoneIndex] = retried[j]; });
      if (retry) console.warn(`ENTSO-E second pass recovered ${retriedOk} of ${failedOnce.length} zones`);
    }
  } finally {
    clearTimeout(stopTimer);
  }

  if (answeredInMs.length > 0) {
    const s = answeredInMs.sort((a, b) => a - b).map((ms) => (ms / 1000).toFixed(1));
    console.warn(`ENTSO-E answered in ${s[0]} to ${s.at(-1)} s per zone, half of them within ${s[Math.floor(s.length / 2)]} s`);
  }
  if (stopped) {
    console.error(
      `ENTSO-E stopped at ${stopAfterMs / 1000}s of its ${budget.deadlineMs / 1000}s budget: ${answeredInMs.length} zones fetched, ` +
        `${keptLastGood} kept from the last-good snapshot, ${markers} unpublished markers`,
    );
  } else if (answeredInMs.length === 0) {
    // Zones that fall back are still served, and this line is where the outage
    // shows. A throw stood here ("All ENTSO-E zones failed") until the allowEmpty
    // zones began counting a failed request as an answer on 20 Sep, which left it
    // reachable only by a missing token, now checked first. Throwing would serve
    // the snapshot whole and drop the unpublished markers it lacks.
    console.error(
      `ENTSO-E answered no zone: serving the last-good snapshot for ${keptLastGood} zones and ${markers} unpublished markers`,
    );
  }

  const out: Record<string, RegionData> = {};
  ZONES.forEach((zone, i) => {
    const record = perZone[i];
    if (!record) throw new Error(`ENTSO-E zone ${zone.id} has no record after both passes`);
    out[zone.id] = record;
  });
  return out;
}

/** Keep the status a zone's own fallback stamped; only zones fetched fresh become live. */
function tagZonesLive(r: Record<string, RegionData>): Record<string, RegionData> {
  const tagged: Record<string, RegionData> = {};
  for (const [k, v] of Object.entries(r)) {
    // Preserve "cached"/"degraded" stamped by per-zone fallback in
    // collectEntsoeZones(); only promote truly-live zones to "live".
    tagged[k] = {
      ...v,
      sourceStatus: (v.sourceStatus === "cached" || v.sourceStatus === "degraded")
        ? v.sourceStatus
        : "live",
    };
  }
  return tagged;
}

/** The last-good snapshot. It can still hold a zone that has moved to another loader: only today's are served. */
function tagZonesCached(c: Record<string, RegionData>): Record<string, RegionData> {
  return Object.fromEntries(
    ZONES.filter((zone) => c[zone.id])
      .map((zone) => [zone.id, { ...withZonesRate(c[zone.id], zone), sourceStatus: "cached" }]),
  );
}

export function loadEntsoe(): Promise<Record<string, RegionData>> {
  return withFallback<Record<string, RegionData>>("entsoe", collectEntsoeZones, {
    regionTier: "live" as const,
    tagLive: tagZonesLive,
    tagCached: tagZonesCached,
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  loadEntsoe()
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("entsoe loader failed", err);
      process.exit(1);
    });
}
