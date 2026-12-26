import { describe, it, expect, afterAll } from "vitest";
import { mkdtempSync, writeFileSync, rmSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  buildAnchors,
  rateWindow,
  rateBasis,
  parseBulletinCsv,
  parseNationalCsv,
  latestYtdPeriod,
  NEA_TO_CENTRE_POINTS,
  RATE_FLOOR,
  WIRED_PROVINCES,
  syncRegionsText,
  regionSourceFromText,
  syncValidationDoc,
  rateFragment,
  regionSourceUrlFromText,
  REGIONS_PATH,
  VALIDATION_DOCS_DIR,
} from "../scripts/refresh-china.js";
import { chinaAnchor, parseEmberMonthlyCsv } from "../src/lib/chinaParse.js";

// Ember fixture, 2025-01..2026-07. TWh a month: Xinjiang wind 1 and solar 0.5, Gansu
// wind 3 and solar 0.5, and the national rows that they add up to.
const MONTHLY_TWH: Record<string, [wind: number, solar: number]> = {
  Xinjiang: [1, 0.5],
  Gansu: [3, 0.5],
  "China (total)": [4, 1],
};
function emberCsv(monthly = MONTHLY_TWH): string {
  const lines = ["Area,ISO 3 code,Province,Province code,Date,Electricity source,Is aggregated source,Generation (TWh)"];
  for (let t = 2025 * 12; t <= 2026 * 12 + 6; t++) {
    const ym = `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}-01`;
    for (const [province, [wind, solar]] of Object.entries(monthly)) {
      lines.push(`China,CHN,${province},XX,${ym},Wind,False,${wind}`, `China,CHN,${province},XX,${ym},Solar,False,${solar}`);
    }
  }
  return lines.join("\n");
}

const HEADER =
  "province_zh,province,period,basis,window,wind_utilisation_pct,solar_utilisation_pct,centre_published,source_url,table_image_url,note";
type Row = [zh: string, period: string, basis: "monthly" | "ytd", wind: number | "", solar: number | ""];
const bulletinCsv = (rows: Row[]): string => [HEADER, ...rows.map(([zh, period, basis, w, s]) => `${zh},x,${period},${basis},x,${w},${s},x,u,i,`)].join("\n");

const MONTHS_2025 = Array.from({ length: 12 }, (_, i) => `2025-${String(i + 1).padStart(2, "0")}`);
// 2025: a monthly table each month. 2026: year-to-date tables to March, with a national row.
const ROWS: Row[] = [
  ...MONTHS_2025.flatMap((m): Row[] => [["新疆", m, "monthly", 80, 90], ["甘肃", m, "monthly", 95, 90]]),
  ["新疆", "2026-01", "ytd", 80, 90], ["新疆", "2026-02", "ytd", 75, 90], ["新疆", "2026-03", "ytd", 80, 90],
  ["甘肃", "2026-01", "ytd", 95, 90], ["甘肃", "2026-02", "ytd", 95, 90], ["甘肃", "2026-03", "ytd", 95, 90],
  ["全国", "2026-03", "ytd", 90, 90],
];
const BULLETINS = bulletinCsv(ROWS);

const NATIONAL_HEADER = "period,window,wind_utilisation_pct,solar_utilisation_pct,published,source_url,note";
const NATIONAL = `${NATIONAL_HEADER}\n2026-06,x,85,88,x,u,`;

const curtailed = (u: number, g: number) => (g * (100 - u)) / u;

const WIRED = { Xinjiang: "新疆", Gansu: "甘肃" };

describe("refresh-china rateWindow", () => {
  const rates = (bulletins = BULLETINS, national = NATIONAL, ember = emberCsv()) =>
    rateWindow(parseEmberMonthlyCsv(ember), parseBulletinCsv(bulletins), parseNationalCsv(national), WIRED);
  /** BULLETINS without the rows that match. */
  const without = (drop: (r: Row) => boolean) => bulletinCsv(ROWS.filter((r) => !drop(r)));

  it("covers the 12 months to the newest figure, provincial or national", () => {
    expect(latestYtdPeriod(parseBulletinCsv(BULLETINS))).toBe("2026-03");
    const r = rates();
    expect([r.months[0], r.months.length, r.months[11], r.provincialTo]).toEqual(["2025-07", 12, "2026-06", "2026-03"]);
    // Without a newer national figure the window ends with the provincial tables.
    expect(rates(BULLETINS, NATIONAL_HEADER).months[11]).toBe("2026-03");
  });

  it("takes a month's own table first", () => {
    expect(rates().ratio("Xinjiang", "wind", "2025-10")).toBeCloseTo(curtailed(80, 1), 10);
  });

  it("takes the difference of two year-to-date tables where there is no monthly figure", () => {
    const r = rates();
    expect(r.ratio("Xinjiang", "wind", "2026-01")).toBeCloseTo(curtailed(80, 1), 10); // January: its own table
    expect(r.ratio("Xinjiang", "wind", "2026-02")).toBeCloseTo(curtailed(75, 2) - curtailed(80, 1), 10);
    // Rounded tables can put a month just below zero; that month is served as zero.
    const dip = BULLETINS.replace("新疆,x,2026-03,ytd,x,80", "新疆,x,2026-03,ytd,x,90");
    expect(rates(dip).ratio("Xinjiang", "wind", "2026-03")).toBe(0);
  });

  it("shares the national curtailment out between the provinces, on their pattern a year earlier", () => {
    const r = rates();
    const months = ["2026-04", "2026-05", "2026-06"];
    const sum = (province: "Xinjiang" | "Gansu", twh: number) => months.reduce((t, m) => t + r.ratio(province, "wind", m) * twh, 0);
    // The provinces add up to January-June at the NEA's rate, on the centre's basis, less January-March at the centre's.
    expect(sum("Xinjiang", 1) + sum("Gansu", 3)).toBeCloseTo(curtailed(85 + NEA_TO_CENTRE_POINTS.wind, 24) - curtailed(90, 12), 10);
    // Each ratio is last year's times one shared factor.
    const factor = r.ratio("Xinjiang", "wind", "2026-05") / r.ratio("Xinjiang", "wind", "2025-05");
    expect(factor).toBeGreaterThan(1);
    expect(r.ratio("Gansu", "wind", "2026-05") / r.ratio("Gansu", "wind", "2025-05")).toBeCloseTo(factor, 10);
  });

  it("starts the national year again in January, and needs December's figure to do it", () => {
    const fullYear = `${NATIONAL}\n2026-12,x,86,88,x,u,`;
    const long = emberCsv() + "\n" + Array.from({ length: 8 }, (_, i) => {
      const ym = i < 5 ? `2026-${String(i + 8).padStart(2, "0")}-01` : `2027-0${i - 4}-01`;
      return Object.entries(MONTHLY_TWH).map(([p, [w, s]]) => `China,CHN,${p},XX,${ym},Wind,False,${w}\nChina,CHN,${p},XX,${ym},Solar,False,${s}`).join("\n");
    }).join("\n");
    const r = rates(BULLETINS, `${fullYear}\n2027-03,x,88,88,x,u,`, long);
    const q1 = ["2027-01", "2027-02", "2027-03"].reduce((t, m) => t + r.ratio("Xinjiang", "wind", m) + r.ratio("Gansu", "wind", m) * 3, 0);
    expect(q1).toBeCloseTo(curtailed(88 + NEA_TO_CENTRE_POINTS.wind, 12), 10);
    expect(() => rates(BULLETINS, `${NATIONAL}\n2027-03,x,88,88,x,u,`, long).ratio("Xinjiang", "wind", "2027-01")).toThrow(/figure for 2026-12 is missing/);
  });

  it("throws, naming the gap, instead of guessing", () => {
    const noOctober = without(([zh, period]) => zh === "新疆" && period === "2025-10");
    expect(() => rates(noOctober).ratio("Xinjiang", "wind", "2025-10")).toThrow(/新疆 wind: no monthly utilisation for 2025-10/);
    const noNational = without(([zh]) => zh === "全国");
    expect(() => rates(noNational).ratio("Xinjiang", "wind", "2026-04")).toThrow(/national wind: no year-to-date utilisation for 2026-03/);
    const noMay = emberCsv().split("\n").filter((l) => !l.includes("Gansu,XX,2026-05-01,Wind")).join("\n");
    expect(() => rates(BULLETINS, NATIONAL, noMay).ratio("Xinjiang", "wind", "2026-04")).toThrow(/Gansu wind: Ember generation missing for 2026-05/);
  });

  it("refuses to share the national figure out when a province is missing", () => {
    // Tibet was left out for months because Ember calls it "Tibet (Xizang)".
    const extra = emberCsv({ ...MONTHLY_TWH, "Tibet (Xizang)": [1, 0.1], "China (total)": [5, 1.1] });
    expect(() => rates(BULLETINS, NATIONAL, extra).ratio("Xinjiang", "wind", "2026-04")).toThrow(/does not add up to Ember's national row/);
  });
});

describe("refresh-china parseNationalCsv", () => {
  it("sorts the figures and rejects malformed, partial or repeated ones", () => {
    const parse = (...rows: string[]) => parseNationalCsv([NATIONAL_HEADER, ...rows].join("\n"));
    expect(parse("2026-09,x,92.1,93.1,x,u,", "2026-06,x,90.9,91.4,x,u,").map((r) => r.period)).toEqual(["2026-06", "2026-09"]);
    expect(() => parse("2026-6,x,90,91,x,u,")).toThrow(/YYYY-MM/);
    expect(() => parse("2026-06,x,90,,x,u,")).toThrow(/both wind and solar/);
    expect(() => parse("2026-06,x,90%,91,x,u,")).toThrow(/not a plain percentage/);
    expect(() => parse("2026-06,x,90,91,x,u,", "2026-06,x,91,91,x,u,")).toThrow(/2026-06 appears twice/);
  });
});

describe("refresh-china parseBulletinCsv", () => {
  it("rejects a non-numeric utilisation instead of producing NaN", () => {
    for (const bad of ["NA", "96.2%", "abc", "96..2"]) {
      const csv = [HEADER, `新疆,Xinjiang,2026-03,ytd,2026-01..2026-03,${bad},90.0,2026-05-08,u,i,`].join("\n");
      expect(() => parseBulletinCsv(csv), bad).toThrow(/not a plain percentage/);
    }
  });

  it("rejects utilisation outside (0, 100] and malformed period or basis", () => {
    const row = (w: string, period = "2026-03", basis = "ytd") =>
      [HEADER, `新疆,Xinjiang,${period},${basis},x,${w},90.0,2026-05-08,u,i,`].join("\n");
    expect(() => parseBulletinCsv(row("100.1"))).toThrow(/outside/);
    expect(() => parseBulletinCsv(row("0"))).toThrow(/outside/);
    expect(() => parseBulletinCsv(row("90", "2026-3"))).toThrow(/YYYY-MM/);
    expect(() => parseBulletinCsv(row("90", "2026-03", "annual"))).toThrow(/basis/);
  });

  it("rejects a duplicate province/period/basis row instead of letting the first win", () => {
    const dup = [HEADER, "新疆,x,2026-03,ytd,x,80,90,x,u,i,", "新疆,x,2026-03,ytd,x,87,85,x,u,i,corrected"].join("\n");
    expect(() => parseBulletinCsv(dup)).toThrow(/duplicates row 2/);
  });

  it("keeps a blank cell as an explicit gap (null)", () => {
    expect(parseBulletinCsv(bulletinCsv([["新疆", "2026-03", "ytd", 88, ""]]))[0].solar).toBeNull();
  });
});

describe("refresh-china buildAnchors", () => {
  /** Every table at 100%, so the computed rate is zero. */
  const ALL_CLEAR = bulletinCsv(ROWS.map(([zh, period, basis]) => [zh, period, basis, 100, 100]));
  const build = (bulletins = BULLETINS, national = NATIONAL, wired: Record<string, string> = WIRED) => buildAnchors(emberCsv(), bulletins, national, wired);

  it("takes each calendar month's newest generation at its newest rate", () => {
    const xjWind = build().find((a) => a.regionId === "xinjiang-wind")!;
    // Generation runs to July 2026 and rates to June 2026, so July is July 2026 at July 2025's rate.
    expect(xjWind.latestMonth).toBe("2026-07");
    expect([xjWind.rateWindow, xjWind.rateProvincialTo]).toEqual(["2025-07..2026-06", "2026-03"]);
    expect(xjWind.monthlyTWh[6]).toBeCloseTo(curtailed(80, 1), 6);
    expect(xjWind.monthlyTWh[1]).toBeCloseTo(curtailed(75, 2) - curtailed(80, 1), 6); // February 2026
    const C = xjWind.monthlyTWh.reduce((a, b) => a + b, 0);
    expect(xjWind.annualTWh).toBeCloseTo(C, 3);
    expect(xjWind.annualGenerationTWh).toBe(12);
    expect(xjWind.monthlyGenerationTWh).toEqual(Array(12).fill(1));
    // rate = C / (G + C), so G × rate / (1 − rate) recovers C.
    expect(xjWind.curtailmentRate).toBe(Math.round((C / (12 + C)) * 10000) / 10000);
    expect(xjWind.source).toContain("国能发电力〔2024〕44号");
  });

  it("says in the source which months rest on provincial tables and which on the national rate", () => {
    expect(build()[0].source).toMatch(/12 months 2025-07\.\.2026-06: monitoring-centre provincial tables to 2026-03, then the NEA national rate shared out/);
    const provincialOnly = build(BULLETINS, NATIONAL_HEADER)[0].source;
    expect(provincialOnly).toContain("12 months 2025-04..2026-03: monitoring-centre provincial tables;");
    expect(provincialOnly).not.toContain("NEA national rate");
  });

  it("skips provinces whose loaders do not consume the store", () => {
    // Gansu has generation and rates but is not wired. No national step, which needs every province.
    const anchors = build(BULLETINS, NATIONAL_HEADER, { Xinjiang: "新疆" });
    expect(anchors.map((a) => a.regionId).sort()).toEqual(["xinjiang-solar", "xinjiang-wind"]);
  });

  it("throws, naming the gap, when a wired province cannot be computed", () => {
    const blank = bulletinCsv(ROWS.map((r): Row => (r[0] === "新疆" && r[1] === "2026-03" ? [r[0], r[1], r[2], r[3], ""] : r)));
    expect(() => build(blank, NATIONAL_HEADER)).toThrow(/新疆 solar: no monthly utilisation for 2026-03, and no year-to-date one for 2026-03/);
    expect(() => build(BULLETINS, NATIONAL_HEADER, { ...WIRED, Yunnan: "云南" })).toThrow(/云南 wind: no Ember generation rows/);
  });

  it("applies the 0.05% floor only below it, and labels it as a placeholder, not a published rate", () => {
    const xjWind = build(ALL_CLEAR, NATIONAL_HEADER).find((a) => a.regionId === "xinjiang-wind")!;
    expect(xjWind.rateFloored).toBe(true);
    expect(xjWind.floorMonths).toHaveLength(12);
    expect(xjWind.curtailmentRate).toBe(RATE_FLOOR);
    expect(xjWind.annualTWh).toBeCloseTo((12 * RATE_FLOOR) / (1 - RATE_FLOOR), 3);
    expect(xjWind.source).toContain("placeholder floor");
    expect(xjWind.source).toContain("not a published rate");
    expect(build().every((a) => !a.rateFloored)).toBe(true);
    const row = { regionId: "x", curtailmentRate: RATE_FLOOR, rateWindow: "2025-07..2026-06", rateProvincialTo: "2026-03" };
    const frag = rateFragment({ ...row, rateFloored: true });
    expect(frag).toContain("placeholder floor");
    expect(frag).not.toMatch(/floor[^(]*\(.*\(/); // one "(" only, so the sync regex still matches
    // A rate equal to the floor but not floored is shown as that rate (two decimals under 1%).
    expect(rateFragment({ ...row, rateFloored: false })).toContain("rate 0.05%");
    // An older store row with no flag falls back to comparing against the floor.
    expect(rateFragment(row)).toContain("placeholder floor");
  });

  it("gives a single month at 100.0% the floor too, names it, and leaves the year's rate as published", () => {
    const clearOctober = bulletinCsv(ROWS.map((r): Row => (r[0] === "新疆" && r[1] === "2025-10" ? [r[0], r[1], r[2], 100, r[4]] : r)));
    const xjWind = build(clearOctober, NATIONAL_HEADER).find((a) => a.regionId === "xinjiang-wind")!;
    expect(xjWind.floorMonths).toEqual([10]);
    expect(xjWind.monthlyTWh[9]).toBeCloseTo(RATE_FLOOR / (1 - RATE_FLOOR), 6);
    expect(xjWind.rateFloored).toBe(false);
    const C = xjWind.monthlyTWh.reduce((a, b) => a + b, 0) - xjWind.monthlyTWh[9];
    expect(xjWind.curtailmentRate).toBe(Math.round((C / (12 + C)) * 10000) / 10000);
    expect(xjWind.source).toContain("month by month; October at a 0.05% placeholder floor (published utilisation ~100%), not a published rate");
    expect(build().every((a) => a.floorMonths.length === 0 && !a.source.includes("placeholder"))).toBe(true);
  });

  it("uses the 蒙西 rate on whole-province Inner Mongolia generation and labels the scope", () => {
    // The bulletins report 蒙西 and 蒙东 separately, and no settled generation split exists.
    const rows = MONTHS_2025.flatMap((m): Row[] => [["蒙西", m, "monthly", 90, 90], ["蒙东", m, "monthly", 99, 99]]);
    const ember = emberCsv({ "Inner Mongolia": [1, 1] });
    const ytd: Row[] = [["蒙西", "2025-12", "ytd", 90, 90]];
    const wind = buildAnchors(ember, bulletinCsv([...rows, ...ytd]), NATIONAL_HEADER, { "Inner Mongolia": WIRED_PROVINCES["Inner Mongolia"] }).find(
      (a) => a.regionId === "inner-mongolia-wind",
    )!;
    expect(wind.curtailmentRate).toBe(0.1); // 蒙西 90.0% utilisation; 蒙东 ignored
    expect(wind.source).toContain("the rate is 蒙西 (Mengxi)-only and the generation is whole-province");
  });
});

describe("committed sources stay in step with the store", () => {
  const store = JSON.parse(readFileSync(join(process.cwd(), "data", "china-anchors.json"), "utf-8")).anchors;
  const regions = readFileSync(REGIONS_PATH, "utf-8");

  it("no region reads zero in any month", () => {
    for (const a of store) expect(Math.min(...a.monthlyTWh), a.regionId).toBeGreaterThan(0);
  });

  it("regions.ts China rate/window fragments match data/china-anchors.json", () => {
    const { text, touched } = syncRegionsText(regions, store);
    expect(touched.length).toBe(52);
    expect(text, "run `npm run refresh-china` to resync regions.ts").toBe(regions);
  });

  it("is idempotent: syncing twice changes nothing more than syncing once", () => {
    // Guards against a fragment the regex cannot fully match (e.g. one containing
    // parentheses), which would make every refresh append text.
    const once = syncRegionsText(regions, store).text;
    expect(syncRegionsText(once, store).text).toBe(once);
    const bumped = store.map((a: { curtailmentRate: number }) => ({ ...a, curtailmentRate: a.curtailmentRate + 0.01 }));
    const changed = syncRegionsText(regions, bumped).text;
    expect(syncRegionsText(changed, store).text).toBe(regions);
  });

  it("syncs the validation page's Source URL as well as its Source line", () => {
    const doc = "- **Source:** old\n- **Source URL:** [https://old](https://old)\n";
    expect(syncValidationDoc(doc, "new", "https://csv")).toBe("- **Source:** new\n- **Source URL:** [https://csv](https://csv)\n");
    for (const id of syncRegionsText(regions, store).touched) {
      const path = join(VALIDATION_DOCS_DIR, `${id}.md`);
      expect(existsSync(path), `${id} has no validation page`).toBe(true); // every synced region must have one
      const page = readFileSync(path, "utf-8");
      expect(syncValidationDoc(page, regionSourceFromText(regions, id)!, regionSourceUrlFromText(regions, id)), id).toBe(page);
    }
  });

  it("labels a mixed region whose rates are placeholder floors", () => {
    const line = '  { id: "zz-mixed", source: "x at month-by-month curtailment rates (2025-04..2026-03: y; system-caused limits only) — y", sourceUrl: "u" },';
    const row = { curtailmentRate: RATE_FLOOR, rateWindow: "2025-10..2026-09", rateProvincialTo: "2026-03", rateFloored: true };
    const anchors = [{ regionId: "zz-mixed-wind", ...row }, { regionId: "zz-mixed-solar", ...row }];
    const { text } = syncRegionsText(line, anchors);
    expect(text).toContain(`curtailment rates (2025-10..2026-09: ${rateBasis(row)}; `);
    expect(text).toContain(`both rates a ${(RATE_FLOOR * 100).toFixed(2)}% placeholder floor`);
    expect(syncRegionsText(text, anchors).text).toBe(text); // still idempotent
  });

  it("copies $ sequences literally rather than expanding them", () => {
    const line = '  { id: "xinjiang-wind", source: "x × curtailment rate 1.0% (12 months 2025-04..2026-03: y; system-caused limits only); US$&1", sourceUrl: "u" },';
    const { text } = syncRegionsText(line, store);
    expect(text).toContain("US$&1");
    expect(syncValidationDoc("- **Source:** old", "cost $& and $1")).toBe("- **Source:** cost $& and $1");
  });

  it("each synced region's validation page quotes the same source string", () => {
    for (const id of syncRegionsText(regions, store).touched) {
      const doc = readFileSync(join(VALIDATION_DOCS_DIR, `${id}.md`), "utf-8");
      expect(doc, id).toContain(`- **Source:** ${regionSourceFromText(regions, id)}`);
    }
  });
});

describe("committed utilisation tables", () => {
  const read = (file: string) => readFileSync(join(process.cwd(), "data", file), "utf-8");
  const rows = parseBulletinCsv(read("china-curtailment-bulletins.csv"));

  it("give every wired province a wind and a solar rate for each month of the store's window", () => {
    // Level generation, because Ember's file is not in the repo: this checks for gaps, not for amounts.
    const provinces = Object.keys(WIRED_PROVINCES);
    const months = Array.from({ length: 24 }, (_, i) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
    const generation = months.flatMap((date) =>
      (["wind", "solar"] as const).flatMap((fuel) => [
        ...provinces.map((province) => ({ province, fuel, date, generationTWh: 1 })),
        { province: "China (total)", fuel, date, generationTWh: provinces.length },
      ]),
    );
    const window = rateWindow(generation, rows, parseNationalCsv(read("china-national-utilisation.csv")));
    const store = JSON.parse(read("china-anchors.json")).anchors[0];
    expect(`${window.months[0]}..${window.months[11]}`).toBe(store.rateWindow);
    for (const province of provinces) {
      for (const fuel of ["wind", "solar"] as const) {
        for (const month of window.months) expect(window.ratio(province, fuel, month), `${province} ${fuel} ${month}`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("each YTD value lies between the previous YTD and the new month (transcription check)", () => {
    // YTD_n is a weighted average of YTD_(n-1) and month n, so it must lie between
    // them, allowing 0.15 points for the bulletin's one-decimal rounding.
    const get = (zh: string, period: string, basis: string) => rows.find((r) => r.provinceZh === zh && r.period === period && r.basis === basis);
    const violations: string[] = [];
    let checked = 0;
    for (const cur of rows.filter((r) => r.basis === "monthly")) {
      const [y, m] = cur.period.split("-").map(Number);
      if (m === 1) continue;
      const prevPeriod = `${y}-${String(m - 1).padStart(2, "0")}`;
      const prev = get(cur.provinceZh, prevPeriod, "ytd");
      const ytd = get(cur.provinceZh, cur.period, "ytd");
      if (!prev || !ytd) continue; // e.g. Feb 2025 not retrieved
      for (const fuel of ["wind", "solar"] as const) {
        const [a, b, c] = [prev[fuel], cur[fuel], ytd[fuel]];
        if (a === null || b === null || c === null) continue;
        checked++;
        if (c < Math.min(a, b) - 0.15 || c > Math.max(a, b) + 0.15) violations.push(`${cur.provinceZh} ${cur.period} ${fuel}: prev ${a}, month ${b}, ytd ${c}`);
      }
    }
    expect(checked).toBeGreaterThan(500);
    expect(violations).toEqual([]);
  });

  it("keeps every utilisation within 0–100%", () => {
    for (const r of rows) for (const v of [r.wind, r.solar]) if (v !== null) expect(v >= 0 && v <= 100).toBe(true);
  });
});

describe("chinaAnchor store reader", () => {
  const dir = mkdtempSync(join(tmpdir(), "china-anchor-"));
  const store = join(dir, "china-anchors.json");
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("returns null when the store is absent", () => {
    expect(chinaAnchor("xinjiang-wind", store)).toBeNull();
  });

  it("reads a region anchor from a written store", () => {
    writeFileSync(
      store,
      JSON.stringify({
        generatedAt: "2026-08-20T00:00:00Z",
        anchors: [{ regionId: "xinjiang-wind", annualTWh: 12, monthlyTWh: Array(12).fill(1), latestMonth: "2024-12", source: "x" }],
      }),
    );
    const a = chinaAnchor("xinjiang-wind", store);
    expect(a).not.toBeNull();
    expect(a!.annualTWh).toBe(12);
    expect(a!.monthlyTWh).toHaveLength(12);
    expect(chinaAnchor("atlantis-wind", store)).toBeNull();
  });
});
