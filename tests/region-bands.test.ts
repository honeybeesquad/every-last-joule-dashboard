import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REGIONS } from "../src/lib/regions.js";
import { envelopeFraction, TIER_DEFAULT_FRACTION } from "../src/lib/uncertainty.js";

// The dataset's Python scripts take the rows with a band of their own from
// uncertainty.ts with a pattern, so a change of that table's layout has to fail here.
const hasPython = spawnSync("python3", ["--version"]).status === 0;

describe("scripts/lib/region_bands.py", () => {
  it.skipIf(!hasPython)("reads the same bands as the site", () => {
    const python = "import json, region_bands; print(json.dumps(region_bands.load_region_fractions()))";
    const r = spawnSync("python3", ["-B", "-c", python], { cwd: join(__dirname, "../scripts/lib"), encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    const bands: Record<string, number> = JSON.parse(r.stdout);
    const tier = "T2-annual-calibrated";
    const own = REGIONS.map(({ id }) => id).filter((id) => envelopeFraction(tier, id) !== TIER_DEFAULT_FRACTION[tier]);
    expect(Object.keys(bands).sort()).toEqual(own.sort());
    for (const id of own) expect(bands[id], id).toBe(envelopeFraction(tier, id));
  });
});
