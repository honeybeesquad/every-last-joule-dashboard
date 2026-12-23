/**
 * The gold panel's 24-hour wave (C2 redesign, PR 1; see
 * docs/superpowers/plans/2026-12-17-c2-redesign.md and docs/design/c2/).
 *
 * Total curtailment by UTC hour is drawn as a night silhouette, and the
 * clock's hour as a gold line with a knob on the curve and an hour pill at
 * the top. The wave is the page's playback scrubber: a drag or a click moves
 * the clock, and as a slider it takes the arrow keys (an hour), Page Up and
 * Page Down (six hours), Home and End. A vertical swipe over it still scrolls
 * the page (touch-action: pan-y).
 *
 * It replaces the ribbon timeline on the dashboard. The play button, speeds
 * and Now stay in src/components/controls.js.
 *
 * @param {HTMLElement} host  An empty element; the wave fills its box.
 * @param {{ clock: any, profile: () => number[], describe?: (hour: number) => string }} opts
 *   `profile()` returns 24 GW totals, index = UTC hour, for the current time
 *   window; it is called again on update().
 * @returns {{ update(): void, destroy(): void }}
 */
import { atMostEvery, watchOnScreen } from "../lib/pacing.js";
import { setText } from "../lib/set-text.js";

const NS = "http://www.w3.org/2000/svg";

/** Hour pill text, "09:00" or "09:30". */
export function waveTime(hour) {
  const h = ((hour % 24) + 24) % 24;
  const hh = String(Math.floor(h)).padStart(2, "0");
  const mm = String(Math.floor((h % 1) * 60)).padStart(2, "0");
  return `${hh}:${mm}`;
}

/** The hour under an x position, clamped to [0, 24) and snapped to 5 minutes. */
export function hourAtX(x, width) {
  if (!(width > 0)) return 0;
  const h = Math.max(0, Math.min(24 - 1 / 12, (x / width) * 24));
  return Math.round(h * 12) / 12;
}

/** Linear interpolation of a 24-hour profile at a fractional hour (wraps at 24). */
export function valueAtHour(profile, hour) {
  const h = ((hour % 24) + 24) % 24;
  const i = Math.floor(h);
  const t = h - i;
  const a = profile[i] ?? 0;
  const b = profile[(i + 1) % 24] ?? 0;
  return a + (b - a) * t;
}

/**
 * Geometry for a profile in a box: the silhouette path, and the y scale.
 * The top `top` pixels are left for the hour pill.
 */
export function waveGeometry(profile, width, height, top) {
  const peak = Math.max(0, ...profile);
  const ymax = peak > 0 ? peak * 1.08 : 1;
  const y = (v) => height - ((height - top) * Math.max(0, v)) / ymax;
  const pts = [];
  for (let i = 0; i <= 24; i++) pts.push(`${((width * i) / 24).toFixed(1)} ${y(profile[i % 24] ?? 0).toFixed(1)}`);
  return { path: `M0 ${height} L${pts.join(" L")} L${width} ${height} Z`, y };
}

/** How far a finger must move sideways on the wave before it scrubs, in CSS px. */
export const TOUCH_SLOP_PX = 8;

/** Where a key moves the hour to, or null for a key the slider ignores. */
export function hourAfterKey(key, hour) {
  const h = ((hour % 24) + 24) % 24;
  switch (key) {
    case "ArrowRight": case "ArrowUp": return (Math.floor(h) + 1) % 24;
    case "ArrowLeft": case "ArrowDown": return (Math.ceil(h) - 1 + 24) % 24;
    case "PageUp": return (Math.floor(h) + 6) % 24;
    case "PageDown": return (Math.ceil(h) - 6 + 24) % 24;
    case "Home": return 0;
    case "End": return 23;
    default: return null;
  }
}

export function mountWave(host, { clock, profile, describe = (h) => `${waveTime(h)} UTC` }) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "c2-wave-svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  // The drawing is in whole pixels and the box may not be: fit it edge to edge.
  svg.setAttribute("preserveAspectRatio", "none");
  const area = document.createElementNS(NS, "path");
  area.setAttribute("class", "c2-wave-area");
  const line = document.createElementNS(NS, "line");
  line.setAttribute("class", "c2-wave-line");
  const knob = document.createElementNS(NS, "circle");
  knob.setAttribute("class", "c2-wave-knob");
  const pill = document.createElementNS(NS, "rect");
  pill.setAttribute("class", "c2-wave-pill");
  const label = document.createElementNS(NS, "text");
  label.setAttribute("class", "c2-wave-pill-text");
  label.setAttribute("text-anchor", "middle");
  label.setAttribute("dominant-baseline", "central");
  svg.append(area, line, knob, pill, label);
  host.replaceChildren(svg);

  host.setAttribute("role", "slider");
  host.setAttribute("tabindex", "0");
  host.setAttribute("aria-label", "Hour of the day, UTC: drag the line, or use the arrow keys");
  host.setAttribute("aria-valuemin", "0");
  host.setAttribute("aria-valuemax", "23");

  let values = profile();
  let geom = null;
  let size = { w: 0, h: 0 };

  function measure() {
    const r = host.getBoundingClientRect();
    size = { w: Math.round(r.width), h: Math.round(r.height) };
    svg.setAttribute("viewBox", `0 0 ${size.w} ${size.h}`);
  }

  // On a large monitor the wave stands taller than the board's 300px, and its
  // pill and knob grow with it.
  const grow = () => Math.max(1, size.h / 300);
  function pillMetrics() {
    const font = size.w < 600 ? 12 : Math.round(15 * grow());
    return { font, w: font * 4.4, h: font * 1.9 };
  }

  /** What a resize or a new time window changes: the silhouette, and the size of everything on it. */
  function drawShape() {
    if (!size.w || !size.h) return;
    const pm = pillMetrics();
    geom = waveGeometry(values, size.w, size.h, pm.h + 12);
    area.setAttribute("d", geom.path);
    line.setAttribute("y1", String(pm.h + 1));
    line.setAttribute("y2", String(size.h));
    knob.setAttribute("r", size.w < 600 ? "11" : (10 * grow()).toFixed(1));
    pill.setAttribute("y", "1");
    pill.setAttribute("width", pm.w.toFixed(1));
    pill.setAttribute("height", pm.h.toFixed(1));
    pill.setAttribute("rx", (pm.h / 2).toFixed(1));
    label.setAttribute("y", (1 + pm.h / 2).toFixed(1));
    label.setAttribute("font-size", String(pm.font));
    drawn = null;
  }

  /**
   * What the clock moves. At the default speed the line crosses a phone at
   * about 3px a second, so most ticks would redraw the panel for a twentieth
   * of a pixel: those are skipped.
   */
  let drawn = null; // { x, time } as last drawn
  function drawHour(hour) {
    if (!geom) return;
    const h = ((hour % 24) + 24) % 24;
    const x = (size.w * h) / 24;
    const time = waveTime(h);
    if (drawn && drawn.time === time && Math.abs(drawn.x - x) < 0.5) return;
    drawn = { x, time };
    const pm = pillMetrics();
    const cx = Math.max(pm.w / 2 + 1, Math.min(size.w - pm.w / 2 - 1, x));
    line.setAttribute("x1", x.toFixed(1));
    line.setAttribute("x2", x.toFixed(1));
    knob.setAttribute("cx", x.toFixed(1));
    knob.setAttribute("cy", geom.y(valueAtHour(values, h)).toFixed(1));
    pill.setAttribute("x", (cx - pm.w / 2).toFixed(1));
    label.setAttribute("x", cx.toFixed(1));
    setText(label, time);
    host.setAttribute("aria-valuenow", String(Math.floor(h)));
    host.setAttribute("aria-valuetext", describe(h));
  }

  function redraw() {
    measure();
    drawShape();
    drawHour(clock.hour);
  }

  // Scrubbing: a drag or click pauses playback and moves the clock. A finger
  // scrubs only once it moves sideways, or on a tap, so a page scroll that
  // starts on the wave leaves the clock alone: touch-action: pan-y hands
  // vertical moves to the browser, which then cancels the pointer.
  let dragging = null;
  let pending = null; // a touch that has not yet moved sideways: { id, x, y }
  const scrubTo = (event) => {
    const r = host.getBoundingClientRect();
    clock.pause();
    clock.scrub(hourAtX(event.clientX - r.left, r.width));
  };
  const startScrub = (event) => {
    dragging = event.pointerId;
    host.setPointerCapture?.(event.pointerId);
    host.classList.add("is-scrubbing");
    scrubTo(event);
  };
  const onDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    if (event.pointerType === "touch") {
      pending = { id: event.pointerId, x: event.clientX, y: event.clientY };
      return;
    }
    startScrub(event);
  };
  const onMove = (event) => {
    if (dragging === event.pointerId) {
      scrubTo(event);
      return;
    }
    if (pending?.id !== event.pointerId) return;
    const dx = Math.abs(event.clientX - pending.x);
    const dy = Math.abs(event.clientY - pending.y);
    if (dx >= TOUCH_SLOP_PX && dx > dy) {
      pending = null;
      startScrub(event);
    }
  };
  const onUp = (event) => {
    if (pending?.id === event.pointerId) {
      const tap = event.type === "pointerup"
        && Math.hypot(event.clientX - pending.x, event.clientY - pending.y) < TOUCH_SLOP_PX;
      pending = null;
      if (tap) scrubTo(event);
      return;
    }
    if (dragging !== event.pointerId) return;
    dragging = null;
    host.classList.remove("is-scrubbing");
  };
  const onKey = (event) => {
    const next = hourAfterKey(event.key, clock.hour);
    if (next == null) return;
    event.preventDefault();
    clock.pause();
    clock.scrub(next);
  };
  host.addEventListener("pointerdown", onDown);
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerup", onUp);
  host.addEventListener("pointercancel", onUp);
  host.addEventListener("keydown", onKey);

  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(redraw) : null;
  ro?.observe(host);
  // About 30 draws a second at most, which a drag or the 8x speed can ask for. And
  // scrolled away, the wave leaves the clock's ticks alone and catches up on
  // the way back.
  const drawSoon = atMostEvery(32, () => drawHour(clock.hour));
  let onScreen = true;
  const unwatch = watchOnScreen(host, (now) => {
    onScreen = now;
    if (now) drawHour(clock.hour);
  });
  const unsubscribe = clock.subscribe(() => { if (onScreen) drawSoon(); });
  redraw();

  return {
    /** The time window changed: redraw the silhouette from profile(). */
    update() {
      values = profile();
      redraw();
    },
    destroy() {
      ro?.disconnect();
      unwatch();
      unsubscribe?.();
      drawSoon.cancel();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onUp);
      host.removeEventListener("keydown", onKey);
    },
  };
}
