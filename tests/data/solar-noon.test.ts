/**
 * A modelled solar row has no measurement to place its peak: the hour typed in
 * its loader is all there is. Until December 2026, 21 rows were one to eleven
 * hours out. Several had the country's UTC offset as the peak hour, such as 8
 * for Singapore, where solar noon is 05:00 UTC.
 */
import { describe, expect, it } from "vitest";
import { buildEgyptData } from "../../src/data/egypt.json";
import { buildHondurasData } from "../../src/data/honduras.json";
import { buildIndonesiaData } from "../../src/data/indonesia.json";
import { buildIranData } from "../../src/data/iran.json";
import { buildIraqMainlandData } from "../../src/data/iraq-mainland.json";
import { buildKurdistanData } from "../../src/data/kurdistan.json";
import { buildMalaysiaData } from "../../src/data/malaysia.json";
import { buildNamibiaData } from "../../src/data/namibia.json";
import { buildNtPilbaraData } from "../../src/data/nt-pilbara.json";
import { buildOmanData } from "../../src/data/oman.json";
import { buildPakistanData } from "../../src/data/pakistan.json";
import { buildSaudiSolarData } from "../../src/data/saudi-solar.json";
import { buildSouthKoreaData } from "../../src/data/south-korea.json";
import { STATIC_REGIONS, buildStaticRegion } from "../../src/data/statics.json";
import { buildTibetData } from "../../src/data/tibet.json";
import { REGIONS } from "../../src/lib/regions";
import type { RegionData } from "../../src/lib/types";

const roster = new Map(REGIONS.map((region) => [region.id, region]));

/** Hours from solar noon at a longitude to the centre of a UTC profile. */
function hoursFromSolarNoon(profile: number[], lon: number): number {
  let x = 0;
  let y = 0;
  profile.forEach((gw, hour) => {
    const angle = ((hour + 0.5) / 12) * Math.PI;
    x += gw * Math.cos(angle);
    y += gw * Math.sin(angle);
  });
  const centre = (Math.atan2(y, x) / Math.PI) * 12;
  const solarNoon = 12 - lon / 15;
  return ((((centre - solarNoon) % 24) + 36) % 24) - 12;
}

const modelled: [string, () => Promise<RegionData>][] = [
  ["egypt", buildEgyptData],
  ["honduras", buildHondurasData],
  ["indonesia", buildIndonesiaData],
  ["iran", buildIranData],
  ["iraq-mainland", buildIraqMainlandData],
  ["kurdistan", buildKurdistanData],
  ["malaysia", buildMalaysiaData],
  ["namibia", buildNamibiaData],
  ["nt-pilbara", buildNtPilbaraData],
  ["oman", buildOmanData],
  ["pakistan-solar", async () => (await buildPakistanData()).solar],
  ["saudi-solar", buildSaudiSolarData],
  ["south-korea-solar", async () => (await buildSouthKoreaData()).solar],
  ["tibet-solar", async () => (await buildTibetData()).solar],
];

const statics = Object.entries(STATIC_REGIONS).filter(([id, spec]) => spec.kind === "solar" && roster.has(id));

describe("a modelled solar profile", () => {
  it.each(statics)("%s peaks within an hour of its own solar noon", (id, spec) => {
    const offset = hoursFromSolarNoon(buildStaticRegion(id, spec).profile, roster.get(id)!.lon);
    expect(Math.abs(offset)).toBeLessThan(1);
  });

  it.each(modelled)("%s peaks within an hour of its own solar noon", async (id, build) => {
    const data = await build();
    expect(data.regionId).toBe(id);
    expect(Math.abs(hoursFromSolarNoon(data.profile, roster.get(id)!.lon))).toBeLessThan(1);
  });

  it("is not given to a region the roster lists as hydro", () => {
    expect(statics.filter(([id]) => roster.get(id)!.kind === "hydro").map(([id]) => id)).toEqual([]);
  });
});
