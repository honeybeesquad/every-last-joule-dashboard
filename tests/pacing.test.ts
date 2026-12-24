// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { atMostEvery, watchOnScreen } from "../src/lib/pacing.js";
import { setText } from "../src/lib/set-text.js";
import { mountWave } from "../src/components/wave.js";

// Every reader of the clock used to run on every frame. On a mid-range phone
// that kept the processor at about 90% with all of them scrolled away.

beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("atMostEvery", () => {
  it("runs at once, then no more than once in each interval", () => {
    const fn = vi.fn();
    const paced = atMostEvery(100, fn);
    paced();
    expect(fn).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 60; i++) { vi.advanceTimersByTime(16); paced(); } // about a second of frames
    expect(fn.mock.calls.length).toBeGreaterThanOrEqual(9);
    expect(fn.mock.calls.length).toBeLessThanOrEqual(11);
  });

  it("always ends on the last call, so a stopped clock shows its own hour", () => {
    let hour = 1;
    const shown: number[] = [];
    const paced = atMostEvery(100, () => shown.push(hour));
    paced();
    hour = 2; paced();
    hour = 3; paced(); // the clock stops here
    expect(shown).toEqual([1]);
    vi.advanceTimersByTime(100);
    expect(shown).toEqual([1, 3]);
    vi.advanceTimersByTime(1000);
    expect(shown).toEqual([1, 3]);
  });

  it("drops a waiting run when cancelled, and can run again", () => {
    const fn = vi.fn();
    const paced = atMostEvery(100, fn);
    paced(); paced(); paced.cancel();
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(1);
    paced();
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

/** An IntersectionObserver the test drives. */
function stubObserver() {
  let notify: (onScreen: boolean) => void = () => {};
  const disconnect = vi.fn();
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
      notify = (isIntersecting) => callback([{ isIntersecting }]);
    }
    observe() {}
    disconnect = disconnect;
  });
  return { show: () => notify(true), hide: () => notify(false), disconnect };
}

describe("watchOnScreen", () => {
  it("passes on what the observer sees, and stops", () => {
    const observer = stubObserver();
    const seen: boolean[] = [];
    const stop = watchOnScreen(document.createElement("div"), (onScreen) => seen.push(onScreen));
    observer.hide(); observer.show();
    expect(seen).toEqual([false, true]);
    stop();
    expect(observer.disconnect).toHaveBeenCalled();
  });

  it("counts everything as on screen where the browser can't tell", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const seen: boolean[] = [];
    watchOnScreen(document.createElement("div"), (onScreen) => seen.push(onScreen));
    expect(seen).toEqual([true]);
  });
});

describe("the wave, scrolled away", () => {
  it("leaves the clock's ticks alone, and shows the clock's hour when it is back", () => {
    const observer = stubObserver();
    let tick: (hour: number) => void = () => {};
    const clock = { hour: 6, pause() {}, scrub() {}, subscribe(fn: (hour: number) => void) { tick = fn; fn(this.hour); return () => {}; } };
    const host = document.createElement("div");
    host.getBoundingClientRect = () => ({ width: 1000, height: 200 }) as DOMRect;
    mountWave(host, { clock, profile: () => new Array(24).fill(10) });
    const at = () => host.querySelector(".c2-wave-pill-text")?.textContent;
    expect(at()).toBe("06:00");
    clock.hour = 7; tick(7);
    vi.advanceTimersByTime(40); // it draws 30 times a second at most
    expect(at()).toBe("07:00");
    observer.hide();
    clock.hour = 9; tick(9);
    expect(at()).toBe("07:00");
    observer.show();
    expect(at()).toBe("09:00");
  });
});

describe("setText", () => {
  it("changes the text in place, keeping the node", () => {
    const el = document.createElement("p");
    setText(el, "08:00");
    const node = el.firstChild;
    setText(el, "08:01");
    expect(el.textContent).toBe("08:01");
    expect(el.firstChild).toBe(node);
  });

  it("replaces markup, and never reads any", () => {
    const el = document.createElement("p");
    el.innerHTML = "<b>08:00</b> UTC";
    setText(el, "<i>09:00</i>");
    expect(el.children).toHaveLength(0);
    expect(el.textContent).toBe("<i>09:00</i>");
  });
});
