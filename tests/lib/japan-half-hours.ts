import type { AreaPoint } from "../../src/lib/japan-area-csv.js";

/** One point for every half hour from `from` up to and without `to`, each with the given values. */
export function halfHours(from: string, to: string, values: Partial<AreaPoint> = {}): AreaPoint[] {
  const points: AreaPoint[] = [];
  for (let ms = Date.parse(from); ms < Date.parse(to); ms += 1_800_000) {
    const p = { solarMw: 0, windMw: 0, solarGenMw: 0, windGenMw: 0, ...values };
    points.push({ utcTimestamp: new Date(ms).toISOString(), intervalHours: 0.5, mw: p.solarMw + p.windMw, ...p });
  }
  return points;
}
