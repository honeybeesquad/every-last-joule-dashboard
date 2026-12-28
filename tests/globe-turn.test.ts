// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountGlobe } from "../src/globe.js";

// The home page's globe can be turned and zoomed, and is solid. The C2
// redesign (#1955) dropped the zoom buttons and took no touch on phones. #2065
// brought them back, and made the globe see-through, which Simon found
// confusing (2026-12-24).

/** The start and end of every line in the current picture, the daylight's apart. */
let lines: Array<[number, number]> = [];
/** The line of sunrise and sunset: the last path drawn in the daylit sea's colour. */
let dayEdge: Array<[number, number]> = [];
const DAY_SEA = "#4a3414";
/** Every circle in the current picture, and whether it is filled. */
let circles: Array<{ x: number; y: number; r: number; filled: boolean }> = [];
let frame: ((now: number) => void) | null = null;
let now = 1000;

function context() {
  const gradient = { addColorStop() {} };
  const store: Record<string | symbol, unknown> = {};
  return new Proxy(store, {
    get(target, name) {
      if (name in target) return target[name];
      if (name === "clearRect") return () => { lines = []; circles = []; };
      if (name === "lineTo") return (x: number, y: number) => { (target.fillStyle === DAY_SEA ? dayEdge : lines).push([x, y]); };
      if (name === "beginPath") return () => { if (target.fillStyle === DAY_SEA) dayEdge = []; };
      if (name === "arc") return (x: number, y: number, r: number) => { circles.push({ x, y, r, filled: false }); };
      if (name === "fill") return () => { const last = circles.at(-1); if (last) last.filled = true; };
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
afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("data-theme");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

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
/** A click, and the region whose card it opened, if any. */
const click = (canvas: Element, x: number, y: number) => { pointer(canvas, "pointerdown", x, y); pointer(canvas, "pointerup", x, y); };
/** The region sits south of the tilted globe's centre: 152 px radius x sin 18 degrees. */
const footY = (zoom: number) => 200 + 152 * zoom * Math.sin((18 * Math.PI) / 180);
/** The circles around the region's place, without the glow and the globe itself. */
const marks = (zoom: number) => circles.filter(({ x, y, r }) => Math.hypot(x - 200, y - footY(zoom)) < 1 && r < 20);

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

  it("draws the line between day and night, and moves it west with the clock", async () => {
    // The globe opens on longitude -140. At 00:00 UTC the sun is over 180 and
    // sets at -90, right of centre; three hours later it sets at -135.
    const { globe } = await mounted(-140);
    const edgeX = () => {
      globe.drawNow();
      expect(dayEdge.length).toBeGreaterThan(10);
      return dayEdge.reduce((a, b) => (Math.abs(b[1] - 200) < Math.abs(a[1] - 200) ? b : a))[0];
    };
    const midnight = edgeX();
    expect(midnight).toBeGreaterThan(260);
    globe.update({ utcHour: 3 });
    expect(edgeX()).toBeLessThan(midnight - 50);
    globe.destroy();
  });

  it("gives the paper figure no day line", async () => {
    dayEdge = [];
    const { globe } = await mounted(-140, { look: undefined });
    globe.drawNow();
    expect(dayEdge).toEqual([]);
    globe.destroy();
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

  describe("shows the losses alone, and the other regions once zoomed in", () => {
    const cases: Array<[string, string, object, boolean]> = [
      ["has no published figure", "wind", { profile: hourly(0), totalTWh: 0, wasteStatus: "unpublished", generationProfile: hourly(5) }, false],
      ["has a count of zero", "wind", { profile: hourly(0), totalTWh: 0, wasteStatus: "measured-zero" }, true],
      ["loses nothing at this hour", "wind", { profile: [...hourly(0).slice(12), ...hourly(1).slice(12)] }, true],
      ["loses too little for a pillar", "wind", { profile: hourly(0.008) }, true],
      ["loses too little of each fuel for a bar", "mixed",
        { profile: hourly(0.016), fuelShare: { solar: 0.5, wind: 0.5, hydro: 0 }, generationProfile: hourly(0.5) }, true],
    ];
    it.each(cases)("a region that %s", async (_case, kind, own, filled) => {
      const onRegionClick = vi.fn();
      const { globe, canvas } = await mounted(-140, {
        onRegionClick, regions: [{ ...region("r", -140), kind }], regionData: { r: { ...data("r"), ...own } },
      });
      still(globe);
      expect(marks(1)).toEqual([]);
      click(canvas, 200, footY(1));
      expect(onRegionClick.mock.lastCall?.[0]).toBeNull();

      globe.zoomIn();
      still(globe);
      // One dot, open where nobody publishes a figure, and no ring around it.
      expect(marks(1.25).some((mark) => mark.filled)).toBe(filled);
      expect(Math.max(...marks(1.25).map(({ r }) => r))).toBeLessThan(4);
      click(canvas, 200, footY(1.25));
      expect(onRegionClick.mock.lastCall?.[0]?.id).toBe("r");

      // The card is still open, so its dot stays on the whole globe.
      globe.zoomOut();
      still(globe);
      expect(marks(1).length).toBeGreaterThan(0);
      globe.destroy();
    });

    it.each([
      ["loses nothing at this hour", {}],
      ["has no published figure", { totalTWh: 0, wasteStatus: "unpublished" }],
    ])("a stopped feed's mark, on a region that %s", async (_case, own) => {
      const circlesWith = async (sourceStatus: string) => {
        const { globe } = await mounted(-140, { regionData: { r: { ...data("r"), profile: hourly(0), ...own, sourceStatus } } });
        globe.zoomIn();
        still(globe);
        globe.destroy();
        return marks(1.25).length;
      };
      expect(await circlesWith("degraded")).toBe(await circlesWith("live") + 1);
    });

    it("an open dot with that mark, where a region's data did not load", async () => {
      const { globe } = await mounted(-140, { regionData: {} });
      still(globe);
      expect(marks(1)).toEqual([]);
      globe.zoomIn();
      still(globe);
      expect(marks(1.25).filter((mark) => mark.filled)).toEqual([]);
      expect(marks(1.25).length).toBe(3);
      globe.destroy();
    });

    it("marks the selected region on the whole globe, also one that shares its place", async () => {
      const empty = { ...data("r"), profile: hourly(0), totalTWh: 0, wasteStatus: "unpublished" };
      const { globe } = await mounted(-140, {
        regions: [region("r", -140), region("m", -140)], regionData: { r: empty, m: empty },
      });
      globe.update({ selectedRegionId: "m" });
      still(globe);
      expect(marks(1).filter(({ r }) => r < 4).length).toBeGreaterThan(0);
      expect(marks(1).filter(({ r }) => r >= 4).length).toBe(1);
      globe.destroy();
    });

    it("keeps the mark of a region whose card is open when its pillar goes, until the card closes", async () => {
      const onRegionClick = vi.fn();
      const profile = [...hourly(4).slice(12), ...hourly(0).slice(12)]; // a loss until noon
      const { globe, canvas } = await mounted(-140, { onRegionClick, regionData: { r: { ...data("r"), profile } } });
      globe.update({ cardIds: ["r"] });
      globe.update({ utcHour: 15 });
      still(globe);
      expect(marks(1).length).toBeGreaterThan(0);
      click(canvas, 200, footY(1));
      expect(onRegionClick.mock.lastCall?.[0]?.id).toBe("r");
      globe.update({ selectedRegionId: null, cardIds: [] });
      expect(marks(1)).toEqual([]);
      globe.destroy();
    });

    it("draws no ring round a pillar for the output, as the paper's figure does", async () => {
      const regionData = { r: { ...data("r"), generationProfile: hourly(16) } };
      const ofTheOutput = () => circles.filter(({ r }) => r === 5.5 + 3.5 * Math.sqrt(16)).length;
      const { globe } = await mounted(-140, { regionData });
      still(globe);
      expect(marks(1).length).toBe(1);
      expect(ofTheOutput()).toBe(0);
      globe.destroy();
      document.documentElement.setAttribute("data-theme", "embed");
      const paper = await mounted(10, { regionData, look: undefined }); // it opens on 10 degrees east
      still(paper.globe);
      expect(ofTheOutput()).toBe(1);
      paper.globe.destroy();
    });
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
