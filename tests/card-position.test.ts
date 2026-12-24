import { describe, expect, it } from "vitest";
import { dockCard, placeCard } from "../src/lib/card-position.js";

// The region card used to assume it was 180px tall. Real ones run to 320, so
// they ran off the bottom of laptop screens and phones (audit of 2026-12-23).

const area = (width: number, height: number, bottom = 8) => ({ left: 8, top: 8, right: width - 8, bottom: height - bottom });
const inside = (at: { left: number; top: number }, card: { width: number; height: number }, a: ReturnType<typeof area>) =>
  at.left >= a.left && at.top >= a.top && at.left + card.width <= a.right && at.top + card.height <= a.bottom;

describe("placeCard", () => {
  const laptop = area(1366, 633);
  const card = { width: 280, height: 322 };

  it("sits to the right of the point, centred on it", () => {
    expect(placeCard({ x: 600, y: 300 }, card, laptop)).toEqual({ left: 614, top: 139 });
  });

  it("flips to the left where the right has no room", () => {
    expect(placeCard({ x: 1200, y: 300 }, card, laptop)).toEqual({ left: 1200 - 14 - 280, top: 139 });
  });

  it("goes under or over the point on a phone, and leaves the point in view", () => {
    const phone = area(390, 664, 78);
    const small = { width: 280, height: 240 };
    const under = placeCard({ x: 200, y: 200 }, small, phone);
    expect(under).toEqual({ left: 60, top: 214 });
    const over = placeCard({ x: 200, y: 450 }, small, phone);
    expect(over).toEqual({ left: 60, top: 450 - 14 - 240 });
  });

  it("stays wholly inside for any point, at any size that can hold it", () => {
    for (const [w, h] of [[1440, 789], [1366, 633], [844, 400], [390, 664], [375, 553], [320, 454]] as const) {
      const a = area(w, h);
      for (let x = 0; x <= w; x += 23) {
        for (let y = 0; y <= h; y += 19) {
          expect(inside(placeCard({ x, y }, card, a), card, a), `${w}x${h} at ${x},${y}`).toBe(true);
        }
      }
    }
  });

  it("starts at the top left of its space when it is larger than that", () => {
    expect(placeCard({ x: 300, y: 150 }, card, area(260, 300))).toEqual({ left: 8, top: 8 });
  });

  it("is centred when nothing was clicked", () => {
    expect(placeCard(null, card, laptop)).toEqual({ left: (1366 - 280) / 2, top: (633 - 322) / 2 });
  });
});

describe("dockCard", () => {
  const sideways = area(844, 340);
  const card = { width: 300, height: 280 };

  it("takes the side away from the point, so the pillar that was tapped stays in view", () => {
    expect(dockCard({ x: 500, y: 200 }, card, sideways)).toEqual({ left: 8, top: 30 });
    expect(dockCard({ x: 340, y: 200 }, card, sideways)).toEqual({ left: 844 - 8 - 300, top: 30 });
  });

  it("stays at the top of its space when it is taller", () => {
    expect(dockCard({ x: 500, y: 200 }, { width: 300, height: 400 }, sideways).top).toBe(8);
  });
});
