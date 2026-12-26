// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountGlobe } from "../src/globe.js";

// The home page's globe stops drawing while it is scrolled away, so its canvas
// can hold an hour from minutes ago. A printed page and a saved image are made
// from that canvas (review of #1955 and #1956, 2026-12-24).

let draws = 0;
let scrolledAway: (away: boolean) => void = () => {};
/** How each picture starts: "cleared", or the colour its ground is painted in. */
let starts: unknown[] = [];
/** Every point the current picture draws a line to: the pillars' sides and tips. */
let tips: Array<[number, number]> = [];

/** A canvas context that takes every call. A picture starts with the whole canvas cleared or painted. */
function context() {
  const gradient = { addColorStop() {} };
  const target: Record<string | symbol, unknown> = {};
  return new Proxy(target, {
    get(store, name) {
      if (name in store) return store[name];
      if (name === "clearRect" || name === "fillRect") {
        return (x: number, y: number, w: number, h: number) => {
          if (x !== 0 || y !== 0 || w !== 400 || h !== 400) return;
          draws += 1;
          tips = [];
          starts.push(name === "clearRect" ? "cleared" : store.fillStyle);
        };
      }
      if (name === "lineTo") return (x: number, y: number) => { tips.push([x, y]); };
      if (name === "getImageData") return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      if (name === "measureText") return () => ({ width: 10 });
      if (String(name).startsWith("create")) return () => gradient;
      return () => {};
    },
  });
}

beforeEach(() => {
  draws = 0;
  starts = [];
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => context() as never);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("Path2D", class { moveTo() {} lineTo() {} rect() {} arc() {} closePath() {} addPath() {} });
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
      scrolledAway = (away) => callback([{ isIntersecting: !away }]);
    }
    observe() {}
    disconnect() {}
  });
  // No frames unless a test asks for one, so only what is called for draws.
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", async () => { throw new Error("no network here"); });
});
afterEach(() => { document.body.innerHTML = ""; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

/** Eight solar regions round the equator, so some face the viewer whichever way the globe opens. */
const regions = Array.from({ length: 8 }, (_, i) => ({
  id: `r${i}`, name: `Region ${i}`, country: "TST", lat: 0, lon: i * 45 - 180, tier: "live", kind: "solar", source: "", sourceUrl: "",
}));
const regionData = Object.fromEntries(regions.map(({ id }) => [id, {
  regionId: id, profile: new Array(24).fill(4), latestProfile: null, totalTWh: 1, peakGW: 4,
  lastUpdated: "2026-12-01T00:00:00Z", lastSuccessAt: "2026-12-01T00:00:00Z",
}]));

async function mounted(options = {}) {
  document.body.innerHTML = `<section><canvas></canvas></section>`;
  const canvas = document.querySelector("canvas")!;
  canvas.getBoundingClientRect = () => ({ width: 400, height: 400, left: 0, top: 0, right: 400, bottom: 400 }) as DOMRect;
  return mountGlobe(canvas, {
    look: "c2", regions, regionData, utcHour: 0, mode: "avg30d",
    topologyUrl: "nowhere.json", landOptional: true, pauseOffscreen: true, ...options,
  });
}

it("tells a screen reader the hour's total and the three largest regions", async () => {
  const globe = await mounted({ describe: true });
  expect(document.querySelector("canvas")!.getAttribute("aria-label")).toBe(
    "Globe of curtailed renewable energy at 00:00 UTC: 32.0 GW in all. Largest: Region 0 4.0 GW, Region 1 4.0 GW, Region 2 4.0 GW.",
  );
  globe.destroy();
});

describe("drawNow", () => {
  it("draws a globe that is scrolled away, once, and leaves it paused", async () => {
    const globe = await mounted();
    scrolledAway(true);
    draws = 0;
    globe.update({ utcHour: 5, mode: "last24h" });
    expect(draws).toBe(0);
    globe.drawNow();
    expect(draws).toBe(1);
    globe.update({ utcHour: 6, mode: "avg30d" });
    expect(draws).toBe(1);
    // Back in view, it catches up by itself, as before.
    scrolledAway(false);
    expect(draws).toBe(2);
    globe.destroy();
  });

  // A pillar that comes round the edge grows for a third of a second. The
  // globe turns on while it is scrolled away, so a single frame drawn then
  // had the pillars of a whole continent at no length at all.
  it("draws every pillar at its full length, not as it starts to grow", async () => {
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const globe = await mounted();
    globe.drawNow();
    const still = tips;
    expect(still.length).toBeGreaterThan(0);
    now += 1000;
    globe.update({ selectedRegionId: null });
    expect(tips).toEqual(still);
    globe.destroy();
  });

  // Chrome prints a cleared canvas as white, and the white shows at the edge
  // even under a painted ground, so with one nothing is cleared.
  it("paints the ground it is given instead of clearing the canvas", async () => {
    const globe = await mounted();
    starts = [];
    globe.drawNow({ ground: "#0a0f1c" });
    globe.drawNow();
    expect(starts).toEqual(["#0a0f1c", "cleared"]);
    globe.destroy();
  });
});
