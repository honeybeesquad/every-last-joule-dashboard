// Buckets co-located regions into render units anchored at the shared
// centroid (offsetPx always 0). Co-location is rare and undesirable now
// that per-fuel regions carry resource-appropriate centroids inside their
// country (see regions.ts). If two regions happen to share a centroid,
// they stack into one composite pillar — visually less ideal than adjacent
// pillars but unconditionally inside-country, which is the invariant.
//
// The earlier 44px screen-x offset approach (PR #62) was reverted because
// at low zoom 44px maps to several degrees of longitude, putting bar bases
// across country borders (e.g., spain-wind in Portugal). No screen-px or
// fixed-degree offset works for all country sizes; the data layer is the
// right place to differentiate fuels.

export const PILLAR_SEPARATION_PX = 0;

const KIND_ORDER: Record<string, number> = {
  wind: 0,
  solar: 1,
  hydro: 2,
  geo: 3,
  mixed: 4,
};

export interface PillarRegion {
  id: string;
  lat: number;
  lon: number;
  kind: string;
}

export interface PillarUnit<R extends PillarRegion = PillarRegion> {
  regions: R[];
  offsetPx: number;
}

function compareRegion(a: PillarRegion, b: PillarRegion): number {
  const ka = KIND_ORDER[a.kind] ?? 99;
  const kb = KIND_ORDER[b.kind] ?? 99;
  if (ka !== kb) return ka - kb;
  return a.id.localeCompare(b.id);
}

/**
 * How near a pointer has to be to what it means, in px. The first is the size
 * of the ring that a marker without any figure gets, so the pointer is on it.
 * The second allows for a finger, or a mouse on its way.
 */
export const REACH_PX = [7, 20] as const;

/**
 * The unit that a pointer means: the nearest one that it is on, or else the
 * nearest one within reach. At either distance a marker without any figure to
 * show at this hour, neither a loss nor an output, gives way to units that have
 * one, because it can stand right beside the foot of a pillar. Zooming in brings
 * the two apart.
 */
export function pickUnit<U>(units: readonly { unit: U; px: number; hasFigure: boolean }[]): U | null {
  for (const reach of REACH_PX) {
    for (const hasFigure of [true, false]) {
      const nearest = units
        .filter((u) => u.px < reach && u.hasFigure === hasFigure)
        .reduce<(typeof units)[number] | null>((best, u) => (best && best.px <= u.px ? best : u), null);
      if (nearest) return nearest.unit;
    }
  }
  return null;
}

export function buildPillarUnits<R extends PillarRegion>(regions: R[]): PillarUnit<R>[] {
  const buckets = new Map<string, R[]>();
  for (const region of regions) {
    const key = `${region.lat.toFixed(4)},${region.lon.toFixed(4)}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = [];
      buckets.set(key, bucket);
    }
    bucket.push(region);
  }

  const units: PillarUnit<R>[] = [];
  for (const bucket of buckets.values()) {
    units.push({ regions: [...bucket].sort(compareRegion), offsetPx: 0 });
  }
  return units;
}
