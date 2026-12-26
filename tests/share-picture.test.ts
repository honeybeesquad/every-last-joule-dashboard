import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { publishSharePicture } from "../scripts/build/publish-share-picture.js";
import { dashboardToken } from "../scripts/lib/headless-globe.js";
import {
  atDayAverage, averageDayPct, drawSharePicture, SHARE_PICTURE_HEIGHT, SHARE_PICTURE_WIDTH, sharePictureWords,
} from "../scripts/lib/share-picture.js";
import type { CBECIData, Region, RegionData } from "../src/lib/types.js";

const NOW = new Date("2026-12-26T21:30:00Z");

/** A grid in China that loses 4 GW from 02:00 to 08:00 UTC: 1 GW over the day. */
const region: Region = {
  id: "gansu-solar", name: "Gansu Solar", country: "CHN", lat: 38, lon: 102, tier: "estimated", kind: "solar", source: "", sourceUrl: "",
};
const midday = Array.from({ length: 24 }, (_, hour) => (hour >= 2 && hour < 8 ? 4 : 0));
const record: RegionData = {
  regionId: region.id, profile: midday, latestProfile: null, totalTWh: 0.72, peakGW: 4,
  lastUpdated: "2026-12-26T00:00:00Z", lastSuccessAt: "2026-12-26T00:00:00Z", sourceStatus: "cached",
};
const network = (hashrateEHps: number): CBECIData =>
  ({ hashrateEHps, annualisedConsumptionTWh: 0, btcSpotUSD: 0, blockReward: 3.125, lastUpdated: "2026-12-26T00:00:00Z" });

describe("the figure on the shared picture", () => {
  it("is the average of the day's 24 hours, over the network", () => {
    // 1 GW runs 62.5 EH/s at 16 J/TH.
    expect(averageDayPct({ [region.id]: record }, network(125))).toBeCloseTo(50, 6);
  });

  it("is what the pillars show: each region at its own day's average", () => {
    const flat = atDayAverage({ ...record, generationProfile: midday, fuelProfiles: { solar: midday } });
    expect(flat.profile).toEqual(new Array(24).fill(1));
    expect(flat.generationProfile).toEqual(new Array(24).fill(1));
    expect(flat.fuelProfiles).toEqual({ solar: new Array(24).fill(1) });
    expect(record.profile[3]).toBe(4);
  });
});

describe("the words on the shared picture", () => {
  it("date the figure", () => {
    expect(sharePictureWords(240.2, NOW)).toMatchObject({
      label: "Average day · last 30 days · 26 Dec 2026",
      figure: "240%",
    });
  });

  it("hold no number without a figure, so that the repository's copy cannot go out of date", () => {
    expect(Object.values(sharePictureWords(null, NOW)).join(" ")).not.toMatch(/\d/);
  });
});

/** How many pixels in a part of the picture have a colour close to `hex`. */
function pixelsLike(data: Uint8ClampedArray, hex: string): number {
  const [r, g, b] = hex.slice(1).match(/../g)!.map((part) => parseInt(part, 16));
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) < 24) count += 1;
  }
  return count;
}

describe("drawSharePicture", () => {
  it("draws the figure in gold beside the home page's globe, and leaves no browser stand-ins behind", async () => {
    const canvas = await drawSharePicture({ pct: 240, date: NOW, regions: [region], regionData: { [region.id]: record } });
    expect([canvas.width, canvas.height]).toEqual([SHARE_PICTURE_WIDTH, SHARE_PICTURE_HEIGHT]);
    const ctx = canvas.getContext("2d");
    expect(pixelsLike(ctx.getImageData(50, 150, 550, 170).data, dashboardToken("--c2-gold"))).toBeGreaterThan(20_000);
    // The left half is the page's night, the globe's own colours are to the right.
    expect(pixelsLike(ctx.getImageData(0, 470, 550, 60).data, dashboardToken("--c2-night"))).toBe(550 * 60);
    expect(pixelsLike(ctx.getImageData(700, 100, 450, 430).data, dashboardToken("--c2-night"))).toBeLessThan(450 * 430 * 0.3);
    expect(typeof window).toBe("undefined");
    expect(typeof document).toBe("undefined");
  });
});

describe("dashboardToken", () => {
  it("reads the dark theme's value, follows a reference, and answers an unknown name as a browser does", () => {
    expect(dashboardToken("--globe-body-hi")).toBe("#4a3414");
    expect(dashboardToken("--brand-text")).toBe(dashboardToken("--brand"));
    expect(dashboardToken("--no-such-token")).toBe("");
  });
});

/** Width and height from a PNG's header. */
const pngSize = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];

describe("publishSharePicture", () => {
  const siteWith = (files: Record<string, unknown>) => {
    const root = mkdtempSync(join(tmpdir(), "elj-share-"));
    const data = join(root, "dist", "_file", "data");
    mkdirSync(data, { recursive: true });
    for (const [name, content] of Object.entries(files)) writeFileSync(join(data, name), JSON.stringify(content));
    writeFileSync(join(root, "dist", "og-image.png"), "the copy without a figure");
    return root;
  };
  const picture = (root: string) => readFileSync(join(root, "dist", "og-image.png"));

  it("replaces the build's copy with one that has this build's figure", async () => {
    const root = siteWith({ "gansu.1a2b3c4d.json": record, "cbeci.5e6f7a8b.json": network(125) });
    expect(await publishSharePicture(root, { regions: [region], now: NOW })).toBe("drew dist/og-image.png with 50%");
    expect(pngSize(picture(root))).toEqual([SHARE_PICTURE_WIDTH, SHARE_PICTURE_HEIGHT]);
  });

  const stopped = { ...record, regionId: "gansu-wind", sourceStatus: "degraded" as const };
  it.each<[flaw: string, files: Record<string, unknown>]>([
    ["no current hashrate", { "gansu.1a2b3c4d.json": [record, stopped] }],
    ["no current hashrate", { "gansu.1a2b3c4d.json": [record, stopped], "cbeci.5e6f7a8b.json": network(0) }],
    ["no current hashrate", { "gansu.1a2b3c4d.json": [record, stopped], "cbeci.5e6f7a8b.json": { ...network(125), sourceStatus: "degraded" } }],
    ["no data for gansu-wind", { "gansu.1a2b3c4d.json": record, "cbeci.5e6f7a8b.json": network(125) }],
    ["50% of the lost energy is from feeds that have stopped", { "gansu.1a2b3c4d.json": [record, stopped], "cbeci.5e6f7a8b.json": network(125) }],
  ])("keeps the copy without a figure: %s", async (flaw, files) => {
    const root = siteWith(files);
    const regions = [region, { ...region, id: "gansu-wind" }];
    expect(await publishSharePicture(root, { regions, now: NOW })).toBe(`kept the picture without a figure: ${flaw}`);
    expect(picture(root).toString()).toBe("the copy without a figure");
  });

  it("draws nothing without a build", async () => {
    expect(await publishSharePicture(mkdtempSync(join(tmpdir(), "elj-share-")))).toMatch(/did the build run/);
  });
});

it("the pages name the picture at its real size, and the build serves it", () => {
  const config = readFileSync("observablehq.config.ts", "utf8");
  expect(pngSize(readFileSync("src/og-image.png"))).toEqual([SHARE_PICTURE_WIDTH, SHARE_PICTURE_HEIGHT]);
  expect(config).toContain(`og:image:width" content="${SHARE_PICTURE_WIDTH}"`);
  expect(config).toContain(`og:image:height" content="${SHARE_PICTURE_HEIGHT}"`);
  expect(config).toContain('"/og-image.png",');
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
  expect(scripts.postbuild).toContain("(tsx scripts/build/publish-share-picture.ts || true)");
});
