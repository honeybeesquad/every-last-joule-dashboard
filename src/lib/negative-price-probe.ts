// Temporary: works out the output in hours with a negative price, for the loss rates. Not to be merged.
import { fetchText } from "./fetch.js";
import { isNegative } from "./negative-prices.js";
import { fetchSmardHourly, SMARD_PRICES, SMARD_SERIES, type SmardArea } from "./smard.js";
import { loadFrance, parseEco2mix } from "../data/france-negative-prices.json.js";
import { loadGermanyNegativePrices } from "../data/germany-negative-prices.json.js";

const at = Date.parse;
const PERIODS: Record<string, [number, number]> = {
  "2025": [at("2024-12-31T23:00Z"), at("2025-12-31T23:00Z")],
  "H1 2025": [at("2024-12-31T23:00Z"), at("2025-06-30T22:00Z")],
  "H1 2026": [at("2025-12-31T23:00Z"), at("2026-06-30T22:00Z")],
  "Jan-Oct 2026": [at("2025-12-31T23:00Z"), at("2026-10-31T23:00Z")],
};
const log = (text: string) => console.error(`[probe] ${text}`);
const twh = (n: number) => (n / 1e6).toFixed(3);

function report(name: string, price: Map<number, number>, output: Record<string, Map<number, number>>) {
  for (const [label, [from, to]] of Object.entries(PERIODS)) {
    const hours = [...price.keys()].filter((t) => t >= from && t < to);
    if (hours.length === 0) continue;
    const negative = hours.filter((t) => isNegative(price.get(t)!));
    const minusZero = hours.filter((t) => Object.is(price.get(t)!, -0)).length;
    const zero = hours.filter((t) => Object.is(price.get(t)!, 0)).length;
    const parts = Object.entries(output).map(([fuel, series]) => {
      const all = hours.filter((t) => series.has(t));
      const inNegative = negative.filter((t) => series.has(t));
      const sum = (list: number[]) => list.reduce((s, t) => s + series.get(t)!, 0);
      return `${fuel} ${twh(sum(all))} TWh in ${all.length} h, ${twh(sum(inNegative))} in ${inNegative.length} negative h`;
    });
    log(`${name} ${label}: ${hours.length} h priced, ${negative.length} negative (${minusZero} at -0, ${zero} at 0); ${parts.join("; ")}`);
    const months = new Map<string, number[]>();
    for (const t of negative) {
      const key = new Date(t).toISOString().slice(0, 7);
      months.set(key, [...(months.get(key) ?? []), t]);
    }
    if (label === "2025" || label === "Jan-Oct 2026") {
      log(`${name} by month: ${[...months].sort().map(([m, list]) => `${m} ${list.length}h ${Object.values(output).map((s) => twh(list.reduce((x, t) => x + (s.get(t) ?? 0), 0))).join("/")}`).join(", ")}`);
    }
  }
}

async function attempt(name: string, run: () => Promise<void>) {
  const t0 = Date.now();
  try {
    await run();
  } catch (err) {
    log(`${name} failed: ${(err as Error).message}`);
  }
  log(`${name} took ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

export async function probe(): Promise<void> {
  const [from] = PERIODS["2025"];
  const [, to] = PERIODS["Jan-Oct 2026"];
  let area: SmardArea = "DE-LU";
  await attempt("price areas", async () => {
    for (const candidate of ["DE", "DE-LU"] as const) {
      for (const series of Object.values(SMARD_PRICES)) {
        try {
          const hours = await fetchSmardHourly(series, candidate, at("2026-12-01T00:00Z"), at("2026-12-27T00:00Z"));
          log(`price ${series} in ${candidate}: ${hours.size} h, last ${new Date(Math.max(...hours.keys())).toISOString()}, ${[...hours.values()].slice(0, 3)}`);
          area = candidate;
        } catch (err) {
          log(`price ${series} in ${candidate}: ${(err as Error).message}`);
        }
      }
    }
  });
  await attempt("Germany", async () => {
    const [price, offshore, onshore, solar] = await Promise.all([
      fetchSmardHourly(SMARD_PRICES.germany, area, from, to),
      fetchSmardHourly(SMARD_SERIES.offshoreWind, "DE", from, to),
      fetchSmardHourly(SMARD_SERIES.onshoreWind, "DE", from, to),
      fetchSmardHourly(SMARD_SERIES.solar, "DE", from, to),
    ]);
    report("Germany", price, { offshore, onshore, solar });
  });
  await attempt("France", async () => {
    const price = await fetchSmardHourly(SMARD_PRICES.france, area, from, to);
    const read = async (set: string, start: string, end: string) => {
      const query = new URLSearchParams({ select: "date_heure,eolien,solaire", where: `date_heure >= date'${start}' and date_heure < date'${end}'` });
      const csv = await fetchText(`https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/${set}/exports/csv?${query}`, { timeoutMs: 60_000 });
      const lines = csv.trim().split(/\r?\n/);
      log(`${set} ${start} to ${end}: ${lines.length} lines, ${csv.length} characters; ${lines[0]} | ${lines[1]} | ${lines.at(-1)}`);
      return parseEco2mix(csv);
    };
    const consolidated = await read("eco2mix-national-cons-def", "2024-12-31", "2026-11-01");
    const realTime = await read("eco2mix-national-tr", "2024-12-31", "2026-12-27");
    const spans = (m: Map<number, number>) => (m.size ? `${new Date(Math.min(...m.keys())).toISOString()} to ${new Date(Math.max(...m.keys())).toISOString()}, ${m.size} h` : "none");
    log(`consolidated: ${spans(consolidated.wind)}; real time: ${spans(realTime.wind)}`);
    const merged = { wind: new Map([...realTime.wind, ...consolidated.wind]), solar: new Map([...realTime.solar, ...consolidated.solar]) };
    report("France", price, merged);
  });
  await attempt("loaders", async () => {
    for (const load of [loadFrance, loadGermanyNegativePrices]) {
      for (const r of Object.values(await load())) {
        log(`${r.regionId}: ${r.totalTWh} TWh, output ${r.generationTotalTWh?.toFixed(3)}, ${r.lastUpdated}, ${r.sourceStatus}, ${r.sourceNote}`);
      }
    }
  });
}
