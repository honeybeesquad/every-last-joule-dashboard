/**
 * What colombia-relay-pull.yml takes from the relay: accept_append_only.py guards abed's
 * append-only copies (PREPA, CAMMESA, CENACE), and merge_days.py merges Grid-India's
 * daily tables, of which parse_tras_down.py makes the second. unittest, because CI has no pytest.
 */

import { spawnSync } from "node:child_process";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");
const hasPython = spawnSync("python3", ["--version"]).status === 0;

describe.each(["accept_append_only.py", "merge_days.py", "parse_tras_down.py"])("scripts/relay/%s", (script) => {
  it.skipIf(!hasPython)("passes its unittest suite", () => {
    const r = spawnSync("python3", [join("scripts", "relay", `test_${script}`)], {
      cwd: ROOT,
      encoding: "utf8",
    });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toMatch(/Ran \d+ tests[\s\S]*OK/);
  });
});
