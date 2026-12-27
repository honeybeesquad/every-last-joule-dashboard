import { describe, it, expect } from "vitest";
import { buildAllStatics } from "../src/data/statics.json";
import { REGIONS } from "../src/lib/regions";
import { buildTypicalMixedRegion } from "../src/lib/typical-profiles";
import {
  FUEL_ORDER,
  fuelShare,
  fuelShareAtHour,
  dominantFuel,
  UNSPLIT_MIXED_FUEL,
} from "../src/lib/fuel";
import { snapshotRecords } from "./lib/snapshot-records";

/**
 * Three defects shipped together once, all of them producing a number that
 * cannot be true rather than a number that is merely uncertain. Each gets an
 * invariant here.
 */
describe("fuel attribution cannot state the impossible", () => {
  const localHour = (utc: number, lon: number) =>
    (((utc + lon / 15) % 24) + 24) % 24;
  const isDark = (utc: number, lon: number) =>
    localHour(utc, lon) < 6 || localHour(utc, lon) >= 19;

  it("never attributes solar curtailment while the sun is down, unless the operator counted it then or it has solar thermal plants", () => {
    const offenders: string[] = [];
    for (const region of REGIONS.filter((r) => r.tier !== "live" && r.id !== "south-africa-solar")) {
      for (let utc = 0; utc < 24; utc += 1) {
        if (!isDark(utc, region.lon)) continue;
        if (fuelShareAtHour(region, "solar", utc) > 0) {
          offenders.push(`${region.id} @ ${utc}Z (local ${localHour(utc, region.lon).toFixed(1)})`);
        }
      }
    }
    expect(offenders).toEqual([]);
    // Counted hours are real ones: in December the sun is up at 04:50 solar time in New South Wales.
    // South Africa's solar thermal plants run after dark from stored heat.
    for (const [id, utc] of [["aemo-nsw-solar", 19], ["south-africa-solar", 18]] as const) {
      const region = REGIONS.find((r) => r.id === id)!;
      expect(isDark(utc, region.lon), id).toBe(true);
      expect(fuelShareAtHour(region, "solar", utc), id).toBe(1);
    }
  });

  it("leaves wind and hydro alone — they do run at night", () => {
    const night = REGIONS.find((r) => r.kind === "wind");
    expect(night).toBeDefined();
    const anyDark = [...Array(24).keys()].find((h) => isDark(h, night!.lon))!;
    expect(fuelShareAtHour(night!, "wind", anyDark)).toBe(
      fuelShare(night!, "wind"),
    );
  });

  it("splits a mixed region hour by hour from its fuel profiles without moving solar to wind", () => {
    // With fuelProfiles, wind's 24-hour total equals its profile exactly; solar
    // in local darkness is dropped (never reassigned), and every non-masked hour
    // is fully attributed.
    const region = { id: "__mixed__", kind: "mixed", lon: 117 } as never;
    const data = buildTypicalMixedRegion("__mixed__", 1, { wind: 0.29, solar: 0.71 }, "test", "2024", 4, 15);
    const fp = data.fuelProfiles!;
    const totals = { solar: 0, wind: 0, hydro: 0 };
    let solarProfileLit = 0;
    for (let h = 0; h < 24; h++) {
      const shares = FUEL_ORDER.map((f) => fuelShareAtHour(region, f, h, data));
      const dark = isDark(h, 117);
      if (!dark) expect(shares.reduce((a, b) => a + b, 0), `hour ${h}`).toBeCloseTo(1, 10);
      FUEL_ORDER.forEach((f, i) => (totals[f] += data.profile[h] * shares[i]));
      if (!dark) solarProfileLit += fp.solar![h];
    }
    const sum = (a?: number[]) => (a ?? []).reduce((x, y) => x + y, 0);
    expect(totals.wind).toBeCloseTo(sum(fp.wind), 10); // exact: no solar credited to wind
    expect(totals.solar).toBeCloseTo(solarProfileLit, 10); // solar minus its dark-hour tail
    expect(totals.hydro).toBe(0);
    expect(sum(fp.wind) / sum(data.profile)).toBeCloseTo(0.29, 10);
  });

  it("keeps the flat split for mixed regions without fuel profiles", () => {
    const region = { id: "__mixed__", kind: "mixed", lon: 117 } as never;
    const data = { fuelShare: { wind: 0.6, solar: 0.4 } } as never;
    const noon = [...Array(24).keys()].find((h) => localHour(h, 117) > 11 && localHour(h, 117) < 13)!;
    expect(fuelShareAtHour(region, "wind", noon, data)).toBeCloseTo(0.6, 10);
  });

  it("never credits a single-fuel row to a different fuel", () => {
    // Split zones (Norway NO1-NO4, Belgium) carry the parent zone's combined
    // share on every child row. Applying it re-splits an already-split row
    // and double-counts the same volume across two fuel columns.
    const parentShare = { hydro: 0.75, wind: 0.25 };
    const offenders: string[] = [];
    for (const region of REGIONS) {
      if (region.kind === "mixed" || region.kind === "geo") continue;
      for (const fuel of FUEL_ORDER) {
        const share = fuelShare(region, fuel, { fuelShare: parentShare } as never);
        if (fuel !== region.kind && share > 0) {
          offenders.push(`${region.id} (${region.kind}) credited ${fuel} ${share}`);
        }
        if (fuel === region.kind && share !== 1) {
          offenders.push(`${region.id} (${region.kind}) own fuel only ${share}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("does not silently call an unsplit mixed region solar", () => {
    // FUEL_ORDER[0] is solar and dominantFuel used to seed bestShare at -1,
    // so a region with no split at all won on the first iteration. Georgia
    // is ~95% hydro by its own cited capacity and was drawn as solar.
    const unsplit = { id: "__no_split__", kind: "mixed", lon: 0 } as never;
    expect(dominantFuel(unsplit)).toBe(UNSPLIT_MIXED_FUEL);
    expect(UNSPLIT_MIXED_FUEL).not.toBe("solar");
  });

  it("knows the fuels of every mixed region, but for three whose output it has no figure of", () => {
    const served = new Map([...snapshotRecords(), ...Object.values(buildAllStatics())].map((record) => [record.regionId, record]));
    const unsplit = REGIONS.filter((region) => region.kind === "mixed"
      && FUEL_ORDER.every((fuel) => fuelShare(region, fuel, served.get(region.id)) === 0));
    expect(unsplit.map(({ id }) => id)).toEqual(["manitoba", "new-brunswick", "nunavut"]);
  });

  it("gives every mixed region a split that sums to at most 1", () => {
    for (const region of REGIONS.filter((r) => r.kind === "mixed")) {
      const total = FUEL_ORDER.reduce((s, f) => s + fuelShare(region, f), 0);
      expect(total, `${region.id} split sums to ${total}`).toBeLessThanOrEqual(1.0001);
    }
  });
});
