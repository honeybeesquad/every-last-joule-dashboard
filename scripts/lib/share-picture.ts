/**
 * The picture that a link to the site shows in a chat or a feed (og:image). It
 * follows the board docs/design/c2/card-home.jpg, with the figure of the build
 * that draws it and the home page's own globe.
 *
 * The figure is the whole day's average, not one hour's, and it carries its
 * date, because such a picture stays in a feed for days (decision 9 in
 * docs/superpowers/plans/2026-12-17-c2-redesign.md). Without a figure the
 * picture asks the question instead: that is the copy in the repository, which
 * the site serves when a build cannot draw its own.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createCanvas, GlobalFonts, loadImage, type Canvas, type SKRSContext2D } from "@napi-rs/canvas";

import { wrapLines } from "../../src/components/share-image.js";
import { ehsFromGW, perHourAggregate } from "../../src/lib/calc.js";
import type { CBECIData, Region, RegionData } from "../../src/lib/types.js";
import { dashboardToken, drawGlobe, SRC } from "./headless-globe.js";

export const SHARE_PICTURE_WIDTH = 1200;
export const SHARE_PICTURE_HEIGHT = 630;

/** The share of the Bitcoin network that the average hour's lost energy could run. */
export function averageDayPct(regionData: Record<string, RegionData>, network: CBECIData): number {
  const hours = perHourAggregate(regionData, network);
  const gw = hours.reduce((sum, { totalGW }) => sum + totalGW, 0) / hours.length;
  return (ehsFromGW(gw) / network.hashrateEHps) * 100;
}

/** The part of the lost energy that comes from feeds that have stopped: records that the site marks "degraded". */
export function staleShare(regionData: Record<string, RegionData>): number {
  const lost = (records: RegionData[]) => records.reduce((sum, { totalTWh }) => sum + totalTWh, 0);
  const records = Object.values(regionData);
  return lost(records.filter(({ sourceStatus }) => sourceStatus === "degraded")) / lost(records);
}

/** The same record with every hour at the day's average, so that the pillars show what the figure says. */
export function atDayAverage(data: RegionData): RegionData {
  const flat = (profile: number[]) => profile.map(() => profile.reduce((sum, gw) => sum + gw, 0) / profile.length);
  return {
    ...data,
    profile: flat(data.profile),
    ...(data.generationProfile && { generationProfile: flat(data.generationProfile) }),
    ...(data.fuelProfiles && {
      fuelProfiles: Object.fromEntries(Object.entries(data.fuelProfiles).map(([fuel, profile]) => [fuel, flat(profile)])),
    }),
  };
}

export interface SharePictureWords {
  label: string;
  figure: string | null;
  lead: string;
  site: string;
  note: string | null;
}

export function sharePictureWords(pct: number | null, date: Date): SharePictureWords {
  const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const known = pct !== null;
  return {
    label: known ? `Average day · last 30 days · ${day}` : "Curtailed, spilled or zero-priced",
    figure: known ? `${pct.toFixed(0)}%` : null,
    lead: known
      ? "of the Bitcoin network could run on renewable energy that grids wasted."
      : "How much of the Bitcoin network could run on renewable energy that grids waste?",
    site: "everylastjoule.com",
    note: known ? "Lower bound: regions without a figure count as zero." : null,
  };
}

let fontsReady = false;
function readyFonts(): void {
  if (fontsReady) return;
  for (const [file, family] of [["SchibstedGrotesk-Variable", "Schibsted Grotesk"], ["IBMPlexMono-Medium", "IBM Plex Mono"]]) {
    if (!GlobalFonts.registerFromPath(join(SRC, "fonts", `${file}.woff2`), family)) throw new Error(`cannot read the font ${file}`);
  }
  fontsReady = true;
}

/** Sets the face for the next text. The canvas takes a variable font's weight from its axis, not from the CSS font. */
function face(ctx: SKRSContext2D, weight: number, size: number, tracking = 0, family = "Schibsted Grotesk"): void {
  ctx.fontVariationSettings = `'wght' ${weight}`;
  ctx.font = `400 ${size}px "${family}"`;
  ctx.letterSpacing = `${size * tracking}px`;
}

/** The site's mark as an image of `size` pixels. Scaled down from a larger one, its thin bars break up. */
function markAt(size: number) {
  const svg = readFileSync(join(SRC, "brand", "mark-still.svg"), "utf8");
  return loadImage(Buffer.from(svg.replace(/ width="\d+" height="\d+"/, ` width="${size}" height="${size}"`)));
}

export interface SharePicture {
  /** Null draws the picture without a figure. */
  pct: number | null;
  date: Date;
  regions: readonly Region[];
  regionData: Record<string, RegionData>;
}

export async function drawSharePicture({ pct, date, regions, regionData }: SharePicture): Promise<Canvas> {
  readyFonts();
  const words = sharePictureWords(pct, date);
  const [night, gold, cream] = ["--c2-night", "--c2-gold", "--c2-cream"].map((name) => dashboardToken(name));
  const canvas = createCanvas(SHARE_PICTURE_WIDTH, SHARE_PICTURE_HEIGHT);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, SHARE_PICTURE_WIDTH, SHARE_PICTURE_HEIGHT);

  // Asia faces the reader at 08:00 UTC, with China, where the most is lost, in the middle.
  const size = 640;
  const globe = await drawGlobe({
    regions,
    regionData: Object.fromEntries(Object.entries(regionData).map(([id, data]) => [id, atDayAverage(data)])),
    utcHour: 8,
    size,
    scale: 2,
  });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(globe, SHARE_PICTURE_WIDTH - size + 46, -5, size, size);

  const X = 56;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = cream;
  face(ctx, 500, 17, 0.08, "IBM Plex Mono");
  ctx.fillText(words.label.toUpperCase(), X, 61);

  const lines = (width: number) => wrapLines(words.lead, width, (text: string) => ctx.measureText(text).width);
  if (words.figure) {
    ctx.fillStyle = gold;
    face(ctx, 900, 200, -0.065);
    ctx.fillText(words.figure, X - 6, 304);
    ctx.fillStyle = cream;
    face(ctx, 800, 37, -0.02);
    lines(555).forEach((line, i) => ctx.fillText(line, X, 372 + i * 40));
  } else {
    ctx.fillStyle = gold;
    face(ctx, 900, 64, -0.035);
    const rows = lines(600);
    rows.forEach((line, i) => ctx.fillText(line, X, 330 + (i - (rows.length - 1) / 2) * 68));
  }

  ctx.drawImage(await markAt(36), X - 1, 551);
  ctx.fillStyle = cream;
  face(ctx, 900, 25, -0.02);
  ctx.fillText(words.site, X + 46, 578);
  if (words.note) {
    const noteX = X + 46 + ctx.measureText(words.site).width + 24;
    face(ctx, 700, 17);
    ctx.fillText(words.note, noteX, 577);
  }
  return canvas;
}
