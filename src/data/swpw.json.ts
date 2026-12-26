import { fetchEiaOutput, measuredWithOutput } from "../lib/eia-iso.js";
import { withFallback } from "../lib/resilient.js";
import type { RegionData } from "../lib/types.js";
import { fetchSppVerCurtailments, SPP_BAAS } from "./spp.json.js";
import { pathToFileURL } from "url";

/**
 * SPP RTO West (`swpw-wind` / `swpw-solar`). SPP took over the former WACM
 * balancing authority on 2026-04-01 as SWPW. SPP's VER Curtailments report
 * carries SWPW as its own BAA, with the same measured 5-minute columns as the
 * SPP BA, so the curtailment here is measured the same way as `spp-*` (see
 * parseSppVerCurtailments). Generation is EIA-930 respondent SWPW, the same BA.
 *
 * When the report cannot be read (portal.spp.org drops traffic from some
 * networks), run throws, so withFallback serves the last measured snapshot,
 * stamped cached. A generation-only record is never served under the live
 * tier, and a failed fetch never overwrites the measured snapshot.
 */
const run = () => measuredWithOutput("SWPW", fetchSppVerCurtailments("SWPW"), fetchEiaOutput("SWPW", true));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  withFallback<{ wind: RegionData; solar: RegionData }>(SPP_BAAS.SWPW.cacheName, run, {
    regionTier: "live" as const,
    tagLive: (r) => r,
    tagCached: (c) => c,
  })
    .then((data) => process.stdout.write(JSON.stringify(data)))
    .catch((err) => {
      console.error("swpw loader failed", err);
      process.exit(1);
    });
}
