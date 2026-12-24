import { describe, expect, it } from "vitest";
import { deflateRawSync } from "node:zlib";
import { endOfOverlongQuiet, measuredWasteRegion, unpublishedGenerationRegion } from "../../src/lib/waste-status.js";
import { unzipFirstText } from "../../src/lib/unzip.js";
import type { CurtailmentPoint } from "../../src/lib/types.js";

function hourPoints(n = 24, mw = 100): CurtailmentPoint[] {
  return Array.from({ length: n }, (_, i) => ({
    utcTimestamp: `2026-09-19T${String(i).padStart(2, "0")}:00:00.000Z`,
    mw,
  }));
}

describe("unpublishedGenerationRegion", () => {
  it("zeros waste and keeps generation", () => {
    const row = unpublishedGenerationRegion("test-solar", "solar", hourPoints(), "note");
    expect(row.profile.every((v) => v === 0)).toBe(true);
    expect(row.totalTWh).toBe(0);
    expect(row.wasteStatus).toBe("unpublished");
    expect(row.generationProfile).toHaveLength(24);
    expect(row.generationTotalTWh).toBeGreaterThan(0);
    expect(row.confidenceTier).toBe("T3-modelled");
    expect(row.sourceProvenance).toBe("official-lead");
  });

  it("throws on a short window", () => {
    expect(() => unpublishedGenerationRegion("x", "solar", hourPoints(3), "n")).toThrow(/fewer than/);
  });
});

describe("measuredWasteRegion", () => {
  // The last hour in hourPoints() is 23:00 on 19 September.
  const opts = { now: new Date("2026-09-20T09:00:00Z"), staleAfterDays: 2 };

  it("carries the operator's volume as waste", () => {
    const row = measuredWasteRegion("test-wind", hourPoints(), "note", opts);
    expect(row).toMatchObject({ regionId: "test-wind", sourceStatus: "live", wasteStatus: "measured", sourceNote: "note" });
    expect(row.totalTWh).toBeCloseTo(0.0024, 12);
    expect(row.profile).toEqual(Array(24).fill(0.1));
    expect(row.latestProfile).toEqual(Array(24).fill(0.1));
    expect(row.lastUpdated).toBe("2026-09-19T23:00:00.000Z");
  });

  it("calls a window without a cut a measured zero", () => {
    const row = measuredWasteRegion("test-wind", hourPoints(24, 0), "note", opts);
    expect(row).toMatchObject({ totalTWh: 0, sourceStatus: "live", wasteStatus: "measured-zero" });
  });

  it("does not call a series live once it has stopped", () => {
    const later = { ...opts, now: new Date("2026-09-22T09:00:00Z") };
    expect(measuredWasteRegion("test-wind", hourPoints(), "note", later).sourceStatus).toBe("degraded");
  });

  it("does not call a window with a doubtful gap live", () => {
    const row = measuredWasteRegion("test-wind", hourPoints(), "note.", { ...opts, mayHaveGaps: true });
    expect(row.sourceStatus).toBe("degraded");
    expect(row.sourceNote).toMatch(/^note\. It has more days in a row without a cut/);
  });

  it("carries the operator's output for the same window, if it is given", () => {
    expect(measuredWasteRegion("test-wind", hourPoints(), "note", opts)).not.toHaveProperty("generationBasis");
    const row = measuredWasteRegion("test-wind", hourPoints(), "note", { ...opts, generation: hourPoints(24, 500) });
    expect(row).toMatchObject({ generationProfile: Array(24).fill(0.5), generationBasis: "measured-independent" });
    expect(row.generationTotalTWh).toBeCloseTo(0.012, 12);
  });

  it("throws when the window has no intervals", () => {
    expect(() => measuredWasteRegion("test-wind", [], "note", opts)).toThrow(/test-wind: no intervals/);
  });
});

describe("endOfOverlongQuiet", () => {
  /** Days written as one letter each, numbered from 0: x has a cut, - has none. */
  const end = (days: string, longest: (day: string) => number = () => 2) =>
    endOfOverlongQuiet([...days].map((_, i) => String(i)), (day) => days[Number(day)] === "x", longest);

  it("lets a spell as long as the longest real one pass", () => {
    expect(end("--x--x--")).toBeNull();
  });

  it("gives the last day of the latest spell that is longer", () => {
    expect(end("x--x---")).toBe("6"); // the newest day: the feed has stopped
    expect(end("---x--x")).toBe("2"); // the cuts came back
    expect(end("---x---")).toBe("6");
    expect(end("---x---x-")).toBe("6");
  });

  it("goes by the time of year of each day", () => {
    const strictFromDay3 = (day: string) => (Number(day) < 3 ? 10 : 2);
    expect(end("-----x", strictFromDay3)).toBeNull(); // the first three days don't count against the stricter limit
    expect(end("------x", strictFromDay3)).toBe("5");
    const laxFromDay3 = (day: string) => (Number(day) < 3 ? 2 : 4);
    expect(end("x----", laxFromDay3)).toBeNull();
    expect(end("x-----", laxFromDay3)).toBe("5");
  });

  it("does not let a new season make a stopped feed look alive", () => {
    expect(end("x---", (day) => (Number(day) < 3 ? 1 : 10))).toBe("3");
    expect(end("x-----", (day) => (Number(day) < 5 ? 3 : 2))).toBe("5");
  });
});

describe("unzipFirstText", () => {
  it("inflates a deflate-method ZIP local file", () => {
    const name = Buffer.from("a.csv");
    const raw = Buffer.from("hello,zip\n");
    const compressed = deflateRawSync(raw);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0, 6);
    header.writeUInt16LE(8, 8);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(raw.length, 22);
    header.writeUInt16LE(name.length, 26);
    header.writeUInt16LE(0, 28);
    const zip = Buffer.concat([header, name, compressed]);
    expect(unzipFirstText(zip)).toBe("hello,zip\n");
  });
});
