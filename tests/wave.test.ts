// @vitest-environment jsdom

import { describe, it, expect } from "vitest";
import { hourAfterKey, hourAtX, valueAtHour, waveGeometry, waveTime } from "../src/components/wave.js";

// The gold wave is the C2 home page's playback scrubber
// (docs/superpowers/plans/2026-12-17-c2-redesign.md, PR 1). These pin the
// arithmetic its drawing and its slider behaviour rest on.

describe("waveTime", () => {
  it("formats an hour as HH:MM and wraps", () => {
    expect(waveTime(9)).toBe("09:00");
    expect(waveTime(9.5)).toBe("09:30");
    expect(waveTime(24.25)).toBe("00:15");
    expect(waveTime(-1)).toBe("23:00");
  });
});

describe("hourAtX", () => {
  it("maps x across the width to 0-24 h, snapped to five minutes and kept under 24", () => {
    expect(hourAtX(0, 1200)).toBe(0);
    expect(hourAtX(450, 1200)).toBe(9);
    expect(hourAtX(1200, 1200)).toBeCloseTo(24 - 1 / 12, 10);
    expect(hourAtX(-30, 1200)).toBe(0);
    expect(hourAtX(10, 0)).toBe(0);
  });
});

describe("valueAtHour", () => {
  const profile = Array.from({ length: 24 }, (_, h) => h);
  it("interpolates between hours and wraps from 23 to 0", () => {
    expect(valueAtHour(profile, 9)).toBe(9);
    expect(valueAtHour(profile, 9.5)).toBe(9.5);
    expect(valueAtHour(profile, 23.5)).toBe(11.5);
  });
});

describe("waveGeometry", () => {
  it("closes the silhouette along the bottom and leaves the top for the hour pill", () => {
    const profile = Array.from({ length: 24 }, () => 10);
    const g = waveGeometry(profile, 240, 100, 30);
    expect(g.path.startsWith("M0 100 L0.0 ")).toBe(true);
    expect(g.path.endsWith("L240 100 Z")).toBe(true);
    expect(g.y(0)).toBe(100);
    expect(g.y(10)).toBeGreaterThan(30);
    expect(g.y(10 * 1.08)).toBeCloseTo(30, 6);
  });

  it("draws a flat zero day without dividing by zero", () => {
    const g = waveGeometry(new Array(24).fill(0), 240, 100, 30);
    expect(g.path).not.toMatch(/NaN|Infinity/);
  });
});

describe("hourAfterKey", () => {
  it("steps whole hours, six with Page Up/Down, and wraps the day", () => {
    expect(hourAfterKey("ArrowRight", 9)).toBe(10);
    expect(hourAfterKey("ArrowRight", 9.4)).toBe(10);
    expect(hourAfterKey("ArrowLeft", 9.4)).toBe(9);
    expect(hourAfterKey("ArrowLeft", 0)).toBe(23);
    expect(hourAfterKey("ArrowRight", 23)).toBe(0);
    expect(hourAfterKey("PageUp", 20)).toBe(2);
    expect(hourAfterKey("PageDown", 3)).toBe(21);
    expect(hourAfterKey("Home", 15)).toBe(0);
    expect(hourAfterKey("End", 3)).toBe(23);
    expect(hourAfterKey("a", 3)).toBeNull();
  });
});
