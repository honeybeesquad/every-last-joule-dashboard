/**
 * Output from ENTSO-E beside a loss that comes from somewhere else. ENTSO-E leaves
 * many builds without an answer. The loss does not depend on it, so such a build
 * keeps the output of an earlier one.
 */

import { fetchEntsoeZone, inferFromPsrType } from "./entsoe.js";
import type { RegionData } from "./types.js";

/** Where ENTSO-E has a region's output. */
export interface EntsoeOutputSource {
  domain: string;
  psrTypes: readonly string[];
}

/** Output over 30 days, up to the day `upTo`: the average day in GW, and TWh in all. */
export interface Output {
  profile: number[];
  totalTWh: number;
  upTo: string;
}

/** The output that a record of an earlier build has, with the day from its note. */
export function outputOf(record: RegionData | undefined): Output | undefined {
  const upTo = /Output from ENTSO-E, up to (\S+)\./.exec(record?.sourceNote ?? "")?.[1];
  if (!record?.generationProfile || record.generationTotalTWh === undefined || !upTo) return undefined;
  return { profile: record.generationProfile, totalTWh: record.generationTotalTWh, upTo };
}

/** The output of the 30 days up to now, or the `earlier` one if ENTSO-E does not answer. */
export async function fetchOutput(
  id: string,
  source: EntsoeOutputSource | undefined,
  earlier: Output | undefined,
): Promise<Output | undefined> {
  if (!source) return undefined;
  try {
    const { generationProfile, generationTotalTWh, lastUpdated } = await fetchEntsoeZone({
      id,
      domain: source.domain,
      technologies: source.psrTypes.map((psrType) => ({ psrType, fuel: inferFromPsrType(psrType), rate: 0 })),
      sourceNote: "",
      wasteStatus: "unpublished",
    });
    return { profile: generationProfile!, totalTWh: generationTotalTWh!, upTo: lastUpdated.slice(0, 10) };
  } catch (err) {
    console.warn(`${id}: ${(err as Error).message}; keeping the output of an earlier build`);
    return earlier;
  }
}

/** A record of a loss, with the output beside it. The loss is not a share of that output. */
export function withOutput(record: RegionData, output: Output | undefined): RegionData {
  if (!output) return record;
  return {
    ...record,
    sourceNote: `${record.sourceNote} Output from ENTSO-E, up to ${output.upTo}.`,
    generationProfile: output.profile,
    generationTotalTWh: output.totalTWh,
    generationBasis: "anchor-implied",
  };
}
