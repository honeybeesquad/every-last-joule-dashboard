/**
 * GWh of wind and solar that Greek plants had to leave out in a month, for LOST_GWH in
 * src/data/greece.json.ts:
 *
 *   npx tsx scripts/research/greece-lost-by-month.ts 2026-11
 */
import { fetchSurplus, isDark } from "../../src/data/greece.json.js";
import { totalTWh30d } from "../../src/lib/profile.js";
import { addDays } from "../../src/lib/zoned-days.js";

const month = process.argv[2] ?? "";
if (!/^\d{4}-\d\d$/.test(month)) throw new Error("give a month, such as 2026-11");
const first = `${month}-01`;
const last = addDays(`${addDays(first, 31).slice(0, 7)}-01`, -1);
const points = await fetchSurplus(first, last);
const hours = points.reduce((sum, point) => sum + (point.intervalHours ?? 1), 0);
console.log(`${month}: ${(totalTWh30d(points) * 1000).toFixed(2)} GWh, ${(totalTWh30d(points.filter(isDark)) * 1000).toFixed(2)} of it in the dark, in ${(hours / 24).toFixed(1)} days`);
