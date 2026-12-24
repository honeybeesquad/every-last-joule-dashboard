/**
 * Where the region card goes: beside the point that opened it, and wholly
 * inside the space it has. Sizes are CSS pixels in the window.
 */
export interface Point { x: number; y: number }
export interface Size { width: number; height: number }
export interface Area { left: number; top: number; right: number; bottom: number }

/** `v` within [lo, hi]; `lo` when the card is larger than its space. */
const within = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));

/**
 * To the right of the point if the card fits there, else to its left. On a
 * phone neither side has the width, so it goes under or over the point,
 * whichever has the room, and the pillar that was tapped stays in view.
 */
export function placeCard(point: Point | null, card: Size, area: Area, gap = 14): { left: number; top: number } {
  const lastLeft = area.right - card.width;
  const lastTop = area.bottom - card.height;
  if (!point) {
    return {
      left: within((area.left + area.right - card.width) / 2, area.left, lastLeft),
      top: within((area.top + area.bottom - card.height) / 2, area.top, lastTop),
    };
  }
  const beside = within(point.y - card.height / 2, area.top, lastTop);
  const right = point.x + gap;
  if (right >= area.left && right <= lastLeft) return { left: right, top: beside };
  const left = point.x - gap - card.width;
  if (left >= area.left && left <= lastLeft) return { left, top: beside };

  const roomUnder = area.bottom - (point.y + gap);
  const roomOver = point.y - gap - area.top;
  const under = roomUnder >= card.height || roomUnder >= roomOver;
  return {
    left: within(point.x - card.width / 2, area.left, lastLeft),
    top: within(under ? point.y + gap : point.y - gap - card.height, area.top, lastTop),
  };
}

/** Whether a card placed there hides the point that opened it. */
export function hides(at: { left: number; top: number }, card: Size, point: Point): boolean {
  return point.x > at.left && point.x < at.left + card.width && point.y > at.top && point.y < at.top + card.height;
}

/**
 * At the side of the space away from the point, for the explorer on a phone
 * held sideways: the globe stands in the middle with room at both sides, and a
 * card beside the point would cover it.
 */
export function dockCard(point: Point, card: Size, area: Area): { left: number; top: number } {
  const pointIsRight = point.x > (area.left + area.right) / 2;
  return {
    left: pointIsRight ? area.left : Math.max(area.left, area.right - card.width),
    top: within((area.top + area.bottom - card.height) / 2, area.top, area.bottom - card.height),
  };
}
