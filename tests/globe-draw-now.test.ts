// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountGlobe } from "../src/globe.js";

// The home page's globe stops drawing while it is scrolled away, so its canvas
// can hold an hour from minutes ago. A printed page and a saved image are made
// from that canvas (review of #1955 and #1956, 2026-12-24).

let draws = 0;
let scrolledAway: (away: boolean) => void = () => {};

/** A canvas context that takes every call; one fillRect or clearRect starts each picture. */
function context() {
  const gradient = { addColorStop() {} };
  const target: Record<string | symbol, unknown> = {};
  return new Proxy(target, {
    get(store, name) {
      if (name in store) return store[name];
      if (name === "clearRect") return () => { draws += 1; };
      if (name === "getImageData") return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      if (name === "measureText") return () => ({ width: 10 });
      if (String(name).startsWith("create")) return () => gradient;
      return () => {};
    },
  });
}

beforeEach(() => {
  draws = 0;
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
  // No idle loop: only what is asked for draws.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion"), addEventListener() {}, removeEventListener() {},
  }));
  vi.stubGlobal("fetch", async () => { throw new Error("no network here"); });
});
afterEach(() => { document.body.innerHTML = ""; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("drawNow", () => {
  it("draws a globe that is scrolled away, once, and leaves it paused", async () => {
    document.body.innerHTML = `<section><canvas></canvas></section>`;
    const canvas = document.querySelector("canvas")!;
    canvas.getBoundingClientRect = () => ({ width: 400, height: 400, left: 0, top: 0, right: 400, bottom: 400 }) as DOMRect;
    const globe = await mountGlobe(canvas, {
      look: "c2", regions: [], regionData: {}, utcHour: 0, mode: "avg30d",
      topologyUrl: "nowhere.json", landOptional: true, pauseOffscreen: true,
    });
    scrolledAway(true);
    draws = 0;
    globe.update({ utcHour: 5 });
    expect(draws).toBe(0);
    globe.drawNow();
    const one = draws;
    expect(one).toBeGreaterThan(0);
    globe.update({ utcHour: 6 });
    expect(draws).toBe(one);
    // Back in view, it catches up by itself, as before.
    scrolledAway(false);
    expect(draws).toBeGreaterThan(one);
    globe.destroy();
  });
});
