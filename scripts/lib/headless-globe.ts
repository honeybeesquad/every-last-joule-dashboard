/**
 * The home page's globe as a still picture, drawn without a browser.
 *
 * It runs the page's own renderer, mountGlobe() in src/globe.js, on a canvas
 * from @napi-rs/canvas, with stand-ins for the few things the renderer asks a
 * browser for. So the picture follows the page when the globe changes.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { createCanvas, Path2D, type Canvas } from "@napi-rs/canvas";

import { mountGlobe } from "../../src/globe.js";
import type { Region, RegionData } from "../../src/lib/types.js";

/** The site's sources: its stylesheet, fonts, mark and coastline. */
export const SRC = fileURLToPath(new URL("../../src", import.meta.url));

/**
 * The value of a custom property in the site's stylesheet, as the dashboard
 * has it: the page's own colours (`:root`) and the dark theme's, with var()
 * followed. "" for one that neither sets, as a browser answers.
 */
export function dashboardToken(name: string, css = readFileSync(join(SRC, "style.css"), "utf8")): string {
  const tokens = new Map<string, string>();
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [, body] of plain.matchAll(/^:root(?:\[data-theme="dark"\])? \{([^}]*)\}/gm)) {
    for (const [, key, value] of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) tokens.set(key, value.trim());
  }
  const read = (key: string): string => {
    const value = tokens.get(key) ?? "";
    const reference = /^var\((--[\w-]+)\)$/.exec(value);
    return reference ? read(reference[1]) : value;
  };
  return read(name);
}

/** Sets globals for as long as `work` runs, then puts back what was there. */
async function withGlobals<T>(globals: Record<string, unknown>, work: () => Promise<T>): Promise<T> {
  const before = Object.keys(globals).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  try {
    return await work();
  } finally {
    for (const [name, descriptor] of before) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
}

export interface GlobePicture {
  regions: readonly Region[];
  regionData: Readonly<Record<string, RegionData>>;
  /** Hour (UTC) of the figures and the sun. The globe shows its day side, a little to the evening of noon. */
  utcHour: number;
  /** Edge of the square picture in CSS pixels, which sets the size of the marks. */
  size: number;
  /** Pixels per CSS pixel. */
  scale: number;
}

export async function drawGlobe({ regions, regionData, utcHour, size, scale }: GlobePicture): Promise<Canvas> {
  const css = readFileSync(join(SRC, "style.css"), "utf8");
  const listening = { addEventListener() {}, removeEventListener() {} };
  const canvas = Object.assign(createCanvas(size * scale, size * scale), listening, {
    clientWidth: size,
    clientHeight: size,
    getBoundingClientRect: () => ({ left: 0, top: 0, right: size, bottom: size, width: size, height: size }),
  });
  const globals = {
    window: {
      ...listening,
      devicePixelRatio: scale,
      // Without motion the renderer draws one finished picture and starts no loop.
      matchMedia: (query: string) => ({ ...listening, matches: query.includes("prefers-reduced-motion") }),
    },
    document: { ...listening, documentElement: { getAttribute: () => "dark" }, createElement: () => createCanvas(1, 1) },
    getComputedStyle: () => ({ getPropertyValue: (name: string) => dashboardToken(name, css) }),
    ResizeObserver: class { observe() {} disconnect() {} },
    Element: class {},
    Path2D,
  };
  return withGlobals(globals, async () => {
    const atlas = readFileSync(join(SRC, "data", "countries-110m.json"));
    const globe = await mountGlobe(canvas, {
      look: "c2",
      regions,
      regionData,
      utcHour,
      topologyUrl: `data:application/json;base64,${atlas.toString("base64")}`,
    });
    globe.drawNow();
    globe.destroy();
    return canvas;
  });
}
