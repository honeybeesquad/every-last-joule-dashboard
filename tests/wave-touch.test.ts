// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { mountWave, TOUCH_SLOP_PX } from "../src/components/wave.js";

// A finger on the wave scrubs only on a sideways move or a tap, so a page
// scroll that starts on the wave leaves the clock alone (review of #1955).

function pointer(type: string, init: { x: number; y: number; id?: number; kind?: string }) {
  const event = new MouseEvent(type, { bubbles: true, clientX: init.x, clientY: init.y, button: 0 });
  Object.defineProperty(event, "pointerId", { value: init.id ?? 1 });
  Object.defineProperty(event, "pointerType", { value: init.kind ?? "touch" });
  return event;
}

function setup() {
  document.body.innerHTML = '<div id="wave"></div>';
  const host = document.getElementById("wave")!;
  host.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 150, right: 240, bottom: 150, x: 0, y: 0, toJSON() {} });
  const clock = { hour: 9, pause: vi.fn(), scrub: vi.fn(), subscribe: () => () => {} };
  const wave = mountWave(host, { clock, profile: () => Array.from({ length: 24 }, (_, h) => h) });
  return { host, clock, wave };
}

afterEach(() => { document.body.innerHTML = ""; });

describe("mountWave on a touch screen", () => {
  it("leaves the clock alone when a finger moves vertically and the browser takes the scroll", () => {
    const { host, clock } = setup();
    host.dispatchEvent(pointer("pointerdown", { x: 100, y: 60 }));
    host.dispatchEvent(pointer("pointermove", { x: 102, y: 90 }));
    host.dispatchEvent(pointer("pointercancel", { x: 102, y: 90 }));
    expect(clock.pause).not.toHaveBeenCalled();
    expect(clock.scrub).not.toHaveBeenCalled();
  });

  it("scrubs once the finger moves sideways past the slop", () => {
    const { host, clock } = setup();
    host.dispatchEvent(pointer("pointerdown", { x: 100, y: 60 }));
    host.dispatchEvent(pointer("pointermove", { x: 100 + TOUCH_SLOP_PX - 1, y: 60 }));
    expect(clock.scrub).not.toHaveBeenCalled();
    host.dispatchEvent(pointer("pointermove", { x: 120, y: 62 }));
    expect(clock.pause).toHaveBeenCalled();
    expect(clock.scrub).toHaveBeenLastCalledWith(12);
    host.dispatchEvent(pointer("pointermove", { x: 180, y: 70 }));
    expect(clock.scrub).toHaveBeenLastCalledWith(18);
    host.dispatchEvent(pointer("pointerup", { x: 180, y: 70 }));
  });

  it("scrubs to a tap", () => {
    const { host, clock } = setup();
    host.dispatchEvent(pointer("pointerdown", { x: 60, y: 60 }));
    host.dispatchEvent(pointer("pointerup", { x: 60, y: 62 }));
    expect(clock.scrub).toHaveBeenCalledWith(6);
  });

  it("scrubs a mouse press straight away", () => {
    const { host, clock } = setup();
    host.dispatchEvent(pointer("pointerdown", { x: 30, y: 60, kind: "mouse" }));
    expect(clock.scrub).toHaveBeenCalledWith(3);
  });
});
