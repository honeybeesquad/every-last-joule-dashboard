import { describe, expect, it } from "vitest";

import { evaluate, loadExceptions, type WindowException } from "../scripts/ci/check-window-ratio.js";
import { checkWindow, extractRegionRecords } from "../scripts/lib/window-ratio.js";

/** A record whose total covers `days` days of a flat profile of `gw` GW. */
const rec = (regionId: string, days: number, gw = 1, confidenceTier = "T1a-live-tso") => ({
  regionId,
  confidenceTier,
  profile: Array(24).fill(gw),
  totalTWh: (24 * gw * days) / 1000,
});

describe("checkWindow", () => {
  it("passes a 30-day total and calendar months", () => {
    for (const days of [28, 30, 31]) expect(checkWindow(rec("x", days)).status).toBe("ok");
  });

  it("fails the defects the review found", () => {
    for (const days of [1, 7, 20.7, 56, 61, 120]) {
      const result = checkWindow(rec("x", days));
      expect(result.status).toBe("out");
      if (result.status === "out") expect(result.days).toBeCloseTo(days, 6);
    }
  });

  it("does not fail a total that only rounding to four decimals moved", () => {
    // 0.0001 TWh published for a true 0.000149: 20 days as published, 30 as measured.
    const r = { profile: Array(24).fill(0.000149 / 30 / 24 * 1000), totalTWh: 0.0001 };
    expect(checkWindow(r).status).toBe("ok");
  });

  it("flags a total with no shape, and skips records with nothing to compare", () => {
    expect(checkWindow({ profile: Array(24).fill(0), totalTWh: 0.5 }).status).toBe("no-shape");
    expect(checkWindow({ profile: Array(24).fill(0), totalTWh: 0 }).status).toBe("skip");
    expect(checkWindow({ profile: [1, 2], totalTWh: 1 }).status).toBe("skip");
    expect(checkWindow({ profile: Array(24).fill(1) }).status).toBe("skip");
    expect(checkWindow({ profile: [...Array(23).fill(1), null], totalTWh: 1 }).status).toBe("skip");
  });
});

describe("extractRegionRecords", () => {
  it("reads one record, a map and an array, and ignores other values", () => {
    expect(extractRegionRecords(rec("a", 30)).map((r) => r.regionId)).toEqual(["a"]);
    expect(extractRegionRecords({ a: rec("a", 30), meta: { x: 1 } }).map((r) => r.regionId)).toEqual(["a"]);
    expect(extractRegionRecords([rec("a", 30), 5]).map((r) => r.regionId)).toEqual(["a"]);
    expect(extractRegionRecords("nope")).toEqual([]);
  });
});

describe("evaluate", () => {
  const listed: Record<string, WindowException> = {
    gb: { in: ["snapshot", "payload"], planItem: "1.2", reason: "half-hours as hours" },
    ie: { in: ["payload"], planItem: "1.5", reason: "averaged vs summed" },
  };

  it("passes listed failures and good records", () => {
    expect(evaluate([rec("gb", 56), rec("ok", 30)], listed, "snapshot")).toEqual([]);
  });

  it("fails an unlisted failure, and one listed only for the other source", () => {
    const failures = evaluate([rec("tr", 1), rec("ie", 120), rec("gb", 56)], listed, "snapshot");
    expect(failures).toHaveLength(2);
    expect(failures[0]).toMatch(/^tr: covers 1\.00 days/);
    expect(failures[1]).toMatch(/^ie: .*not a listed exception/);
  });

  it("fails a listed region that now passes, so a fix must remove its entry", () => {
    const failures = evaluate([rec("gb", 30)], listed, "payload");
    expect(failures).toEqual([expect.stringMatching(/^gb: now passes in the payload; remove "payload"/)]);
  });

  it("in the snapshot check, fails an entry whose region has no checked record", () => {
    const gone: Record<string, WindowException> = { old: { in: ["snapshot"], planItem: "1.4", reason: "short window, gone" } };
    expect(evaluate([rec("ok", 30)], gone, "snapshot")).toEqual([expect.stringMatching(/^old: listed for the snapshot but has no checked record/)]);
    expect(evaluate([rec("ok", 30)], gone, "payload")).toEqual([]);
  });

  it("checks only regions present, and only live tiers", () => {
    expect(evaluate([rec("other", 30)], listed, "payload")).toEqual([]);
    expect(evaluate([rec("t3", 365, 1, "T3-modelled"), rec("t2", 5, 1, "T2-annual-calibrated")], {}, "snapshot")).toEqual([]);
  });

  it("fails a region if any of its copies fails", () => {
    expect(evaluate([rec("dup", 30), rec("dup", 7)], {}, "snapshot")).toHaveLength(1);
  });
});

describe("the committed exception list", () => {
  it("parses, and every entry names where it fails, a plan item and a reason", () => {
    const exceptions = loadExceptions();
    expect(Object.keys(exceptions).length).toBeGreaterThan(0);
    for (const e of Object.values(exceptions)) {
      expect(e.in.length).toBeGreaterThan(0);
      expect(e.planItem).toMatch(/^\d\.\d$/);
      expect(e.reason.length).toBeGreaterThan(10);
    }
  });
});
