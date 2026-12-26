// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountGlobe } from "../src/globe.js";

// The home page's globe can be turned and zoomed, and is solid. The C2
// redesign (#1955) dropped the zoom buttons and took no touch on phones. #2065
// brought them back, and made the globe see-through, which Simon found
// confusing (2026-12-24).

/** The start and end of every line in the current picture, and the centre and radius of every circle. */
let lines: Array<[number, number]> = [];
let circles: Array<[number, number, number]> = [];
let frame: ((now: number) => void) | null = null;
let now = 1000;

function context() {
  const gradient = { addColorStop() {} };
  const store: Record<string | symbol, unknown> = {};
  return new Proxy(store, {
    get(target, name) {
      if (name in target) return target[name];
      if (name === "clearRect") return () => { lines = []; circles = []; };
      if (name === "lineTo") return (x: number, y: number) => { lines.push([x, y]); };
      if (name === "arc") return (x: number, y: number, r: number) => { circles.push([x, y, r]); };
      if (name === "getImageData") return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      if (String(name).startsWith("create")) return () => gradient;
      return () => {};
    },
  });
}

beforeEach(() => {
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => context() as never);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("Path2D", class { moveTo() {} arc() {} rect() {} });
  vi.stubGlobal("requestAnimationFrame", (callback: (now: number) => void) => { frame = callback; return 1; });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", async () => { throw new Error("no network here"); });
});
afterEach(() => { document.body.innerHTML = ""; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const hourly = (gw: number) => new Array<number>(24).fill(gw);
// At 00:00 UTC the globe opens on longitude -140, so 40 is the far side.
const region = (id: string, lon: number) => ({ id, name: id, country: "TST", lat: 0, lon, tier: "live", kind: "wind", source: "", sourceUrl: "" });
const data = (id: string) => ({
  regionId: id, profile: new Array(24).fill(4), latestProfile: null, totalTWh: 1, peakGW: 4,
  lastUpdated: "2026-12-01T00:00:00Z", lastSuccessAt: "2026-12-01T00:00:00Z",
});

async function mounted(lon: number, extra = {}) {
  document.body.innerHTML = "<canvas></canvas>";
  const canvas = document.querySelector("canvas")!;
  canvas.getBoundingClientRect = () => ({ width: 400, height: 400, left: 0, top: 0, right: 400, bottom: 400 }) as DOMRect;
  const globe = await mountGlobe(canvas, {
    look: "c2", regions: [region("r", lon)], regionData: { r: data("r") }, utcHour: 0, mode: "avg30d",
    topologyUrl: "nowhere.json", landOptional: true, ...extra,
  });
  return { globe, canvas };
}

const pointer = (canvas: Element, type: string, x: number, y: number, pointerType = "mouse") => {
  const event = new MouseEvent(type, { clientX: x, clientY: y, buttons: 1, bubbles: true, cancelable: true });
  Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: pointerType } });
  canvas.dispatchEvent(event);
};
const drag = (canvas: Element, dx: number, end = "pointerup", pointerType = "mouse", dy = 0) => {
  pointer(canvas, "pointerdown", 200, 200, pointerType);
  for (let i = 1; i <= 20; i++) pointer(canvas, "pointermove", 200 + (dx * i) / 20, 200 + (dy * i) / 20, pointerType);
  pointer(canvas, end, 200 + dx, 200 + dy, pointerType);
};
/** Run `ms` of idle frames and return the picture they end on. */
const idle = (ms: number) => {
  for (let t = 0; t < ms; t += 50) { now += 50; frame!(now); }
  return JSON.stringify(lines);
};
const still = (globe: { drawNow(): void }) => { globe.drawNow(); return JSON.stringify(lines); };

describe("the home page's globe", () => {
  it("is solid: a pillar on the far side does not show", async () => {
    const near = await mounted(-140);
    near.globe.drawNow();
    expect(lines.length).toBeGreaterThan(0);
    near.globe.destroy();
    const far = await mounted(40);
    far.globe.drawNow();
    expect(lines).toEqual([]);
    far.globe.destroy();
  });

  it("turns with a drag and stays where it was put before it spins again", async () => {
    const { globe, canvas } = await mounted(-140);
    const before = still(globe);
    drag(canvas, 100);
    const after = still(globe);
    expect(after).not.toBe(before);
    idle(10_000);
    expect(still(globe)).toBe(after);
    idle(10_000);
    expect(still(globe)).not.toBe(after);
    globe.destroy();
  });

  it("does not turn for a finger that goes on to scroll the page, or stop spinning for it", async () => {
    const { globe, canvas } = await mounted(-140);
    const before = still(globe);
    drag(canvas, 0, "pointercancel", "touch", 8);
    expect(still(globe)).toBe(before);
    idle(1000);
    expect(still(globe)).not.toBe(before);
    globe.destroy();
  });

  it("closes a region's card when a finger on the globe scrolls the page", async () => {
    const onRegionClick = vi.fn();
    const { globe, canvas } = await mounted(-140, { onRegionClick });
    // The region sits south of the tilted globe's centre: 152 px radius x sin 18 degrees.
    pointer(canvas, "pointerdown", 200, 247, "touch");
    pointer(canvas, "pointerup", 200, 247, "touch");
    expect(onRegionClick.mock.lastCall?.[0]?.id).toBe("r");
    drag(canvas, 0, "pointercancel", "touch", 8);
    expect(onRegionClick.mock.lastCall?.[0]).toBeNull();
    globe.destroy();
  });

  it.each([
    ["loses too little for a pillar", "wind", { profile: hourly(0.008) }],
    ["loses too little of each fuel for a bar", "mixed",
      { profile: hourly(0.016), fuelShare: { solar: 0.5, wind: 0.5, hydro: 0 }, generationProfile: hourly(0.5) }],
    ["loses nothing at this hour", "wind", { profile: [...hourly(0).slice(12), ...hourly(1).slice(12)] }],
    ["has a count of zero", "wind", { profile: hourly(0), totalTWh: 0, wasteStatus: "measured-zero" }],
  ])("keeps the dot of a region that %s, and opens its card", async (_case, kind, own) => {
    const onRegionClick = vi.fn();
    const { globe, canvas } = await mounted(-140, {
      onRegionClick, regions: [{ ...region("r", -140), kind }], regionData: { r: { ...data("r"), ...own } },
    });
    still(globe);
    // A dot, without the ring of a grid that has no waste figure.
    const radii = circles.filter(([x, y]) => Math.hypot(x - 200, y - 247) < 1).map(([, , r]) => r);
    expect(radii.length).toBeGreaterThan(0);
    expect(Math.max(...radii)).toBeLessThan(4);
    pointer(canvas, "pointerdown", 200, 247);
    pointer(canvas, "pointerup", 200, 247);
    expect(onRegionClick.mock.lastCall?.[0]?.id).toBe("r");
    globe.destroy();
  });

  it("leaves a region without a pillar or an output out of the paper's figure", async () => {
    const { globe } = await mounted(-140, { look: undefined, regionData: { r: { ...data("r"), profile: hourly(0.008) } } });
    still(globe);
    expect(circles.filter(([, , r]) => r < 4)).toEqual([]);
    globe.destroy();
  });

  it("opens the card of a region's dot, not that of an empty marker beside it", async () => {
    const onRegionClick = vi.fn();
    const empty = { ...data("m"), profile: hourly(0), totalTWh: 0, peakGW: 0, wasteStatus: "unpublished" };
    const { globe, canvas } = await mounted(-140, {
      onRegionClick, regions: [region("r", -140), { ...region("m", -140), lat: -0.5 }],
      regionData: { r: { ...data("r"), profile: hourly(0.008) }, m: empty },
    });
    // The marker is a pixel below the dot at y = 247, so it is the nearer one to the pointer.
    pointer(canvas, "pointerdown", 200, 249);
    pointer(canvas, "pointerup", 200, 249);
    expect(onRegionClick.mock.lastCall?.[0]?.id).toBe("r");
    globe.destroy();
  });

  it("opens a pillar's card, not that of an empty marker beside its foot", async () => {
    const onRegionClick = vi.fn();
    const empty = { ...data("m"), profile: new Array(24).fill(0), totalTWh: 0, peakGW: 0, wasteStatus: "unpublished" };
    const { globe, canvas } = await mounted(-140, {
      onRegionClick, regions: [region("r", -140), { ...region("m", -140), lat: -0.5 }], regionData: { r: data("r"), m: empty },
    });
    // The pillar's foot is at y = 247 and it leans down from there. The marker is
    // a pixel further down, so it is the nearer one to a pointer on the pillar.
    pointer(canvas, "pointerdown", 200, 257);
    pointer(canvas, "pointerup", 200, 257);
    expect(onRegionClick.mock.lastCall?.[0]?.id).toBe("r");
    globe.destroy();
  });

  it("zooms between the whole globe and 4x, holds while zoomed, and resets", async () => {
    const scales: number[] = [];
    const { globe } = await mounted(-140, { onZoomChange: (scale: number) => scales.push(scale) });
    const home = still(globe);
    globe.zoomOut();
    expect(scales.at(-1)).toBe(1);
    globe.zoomIn();
    expect(scales.at(-1)).toBe(1.25);
    const zoomed = still(globe);
    idle(20_000);
    expect(still(globe)).toBe(zoomed);
    globe.resetView();
    expect(scales.at(-1)).toBe(1);
    expect(still(globe)).toBe(home);
    globe.destroy();
  });
});
