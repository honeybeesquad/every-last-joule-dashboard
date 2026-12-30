/**
 * The relay pull's staging step and the stuck-PR alarm. Both exist because
 * relay data stopped reaching `main` without a useful alert: see #1680.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { NI_OFFSET_HOURS } from "../src/data/nicaragua.json";

const ROOT = join(__dirname, "..");
const workflow = (name: string) => readFileSync(join(ROOT, ".github/workflows", name), "utf8");

describe("colombia-relay-pull.yml", () => {
  const text = workflow("colombia-relay-pull.yml");

  it("stages the whole directory every relay file is copied into", () => {
    const adds = [...text.matchAll(/^ *git add (.*)$/gm)].map((m) => m[1]);
    expect(adds).toEqual(["data/historical/"]);
    // Nothing is copied from the relay clone to anywhere else.
    const joined = text.replace(/\\\n\s*/g, "");
    const copies = [...joined.matchAll(/(?:^ *cp |accept_append_only\.py )"?\/tmp\/relay\/\S+\s+"?(\S+)/gm)];
    expect(copies.length).toBeGreaterThan(4);
    for (const [, destination] of copies) expect(destination).toMatch(/^data\/historical\//);
    expect(joined).toContain('dst="data/historical/india-${state}-gen-daily.csv"');
  });
});

describe("relay-freshness.yml", () => {
  it("watches the relay tables, each with its own limit", () => {
    const limits = workflow("relay-freshness.yml").match(/RELAY_CSV_MAX_AGE_DAYS = \{\n([\s\S]*?)\n +\}/)![1];
    expect([...limits.matchAll(/"data\/historical\/(\S+)": (\d+),/g)].map(([, file, days]) => [file, Number(days)])).toEqual([
      ["colombia-vertimientos-daily.csv", 4],
      ["india-nldc-remc-vre-daily.csv", 10],
      ["india-nldc-tras-down-daily.csv", 10],
      ["hydro-quebec/*.csv", 4],
      ["ercot-hsl/*.csv", 4],
      ["nicaragua-cndc-solar-hourly.csv", 4],
    ]);
  });

  it("counts a day of Nicaragua only when it is whole, as the loader does", () => {
    const dir = mkdtempSync(join(tmpdir(), "relay-freshness-"));
    mkdirSync(join(dir, "data/historical"), { recursive: true });
    writeFileSync(join(dir, "stuck-prs.txt"), "");
    const script = /python3 <<'PY'\n([\s\S]*?)\n {10}PY\n/.exec(workflow("relay-freshness.yml"))![1]
      .replace(/^ {10}/gm, "")
      .replaceAll("/tmp/stuck-prs.txt", "stuck-prs.txt");
    expect(script).not.toContain("/tmp/");
    const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
    const save = (name: string, lines: string[]) => writeFileSync(join(dir, "data/historical", name), `${lines.join("\n")}\n`);
    const hours = (day: string, last: number) => Array.from({ length: last + 1 }, (_, h) => `${day},${h},1,x`);
    for (const name of ["colombia-vertimientos-daily.csv", "india-nldc-remc-vre-daily.csv", "india-nldc-tras-down-daily.csv"]) save(name, ["date,x", `${daysAgo(1)},1`]);
    const check = (lines: string[]) => {
      save("nicaragua-cndc-solar-hourly.csv", ["date_local,hour_local,solar_mw,captured_at", ...lines]);
      return execFileSync("python3", ["-"], { cwd: dir, input: script, encoding: "utf8", env: { ...process.env, GITHUB_OUTPUT: join(dir, "output") } });
    };
    expect(check(hours(daysAgo(1), 18))).toContain("nicaragua-cndc-solar-hourly.csv is fresh");
    expect(check([...hours(daysAgo(9), 23), ...hours(daysAgo(1), 17)])).toContain(`nicaragua-cndc-solar-hourly.csv is stale: ${daysAgo(9)}`);
  });
});

describe("nicaragua-capture.yml", () => {
  const text = workflow("nicaragua-capture.yml");

  it("follows the refresh of the site by the name that workflow has", () => {
    const followed = /workflow_run:\n +workflows: \["([^"]+)"\]/.exec(text)![1];
    expect(workflow("data-refresh.yml")).toContain(`name: ${followed}\n`);
  });

  it("starts after a refresh only from 18:00 to 23:59 in Nicaragua", () => {
    const utcHours = [...text.matchAll(/workflow_run\.updated_at, 'T(\d\d):'/g)].map((m) => Number(m[1]));
    expect(utcHours.map((h) => (h + 24 + NI_OFFSET_HOURS) % 24)).toEqual([18, 19, 20, 21, 22, 23]);
  });
});

describe("stuck automation PRs", () => {
  const pr = (number: number, headRefName: string, createdAt: string, isCrossRepository = false) => ({
    number,
    headRefName,
    createdAt,
    isCrossRepository,
    title: `title ${number}`,
  });

  function run(prs: unknown[]): string[] {
    const file = join(mkdtempSync(join(tmpdir(), "stuck-prs-")), "prs.json");
    writeFileSync(file, JSON.stringify(prs));
    const out = execFileSync(
      "python3",
      [join(ROOT, "scripts/ci/stuck_automation_prs.py"), file, "2026-12-17T00:00:00Z"],
      { encoding: "utf8" },
    );
    return out.split("\n").filter(Boolean);
  }

  it("reports only this repo's automation PRs older than 48 hours, oldest first", () => {
    const lines = run([
      pr(1, "automation/history-snapshot", "2026-12-16T21:00:00Z"),
      pr(2, "automation/nicaragua-capture", "2026-12-14T23:00:00Z"),
      pr(3, "automation/relay-pull", "2026-11-20T01:14:15Z"),
      pr(4, "fix/something", "2026-09-30T00:00:00Z"),
      pr(5, "automation/relay-pull", "2026-09-30T00:00:00Z", true),
    ]);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("PR #3 (automation/relay-pull) has been open 26.9 days");
    expect(lines[1]).toContain("PR #2 ");
  });

  it("prints nothing when none is stuck", () => {
    expect(run([pr(1, "automation/relay-pull", "2026-12-15T00:00:00Z")])).toEqual([]);
  });

  it("fails the freshness run only after the issue is updated", () => {
    const text = workflow("relay-freshness.yml");
    const order = [
      "- name: Find stuck automation PRs",
      "- name: Check relay CSV freshness",
      "- name: Open or update staleness issue",
      "- name: Fail the run when an automation PR is stuck",
    ].map((name) => text.indexOf(name));
    expect(order.every((i) => i > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // A failed PR lookup must not skip the CSV checks, and must still fail the run.
    expect(text.slice(order[0], order[1])).toContain("continue-on-error: true");
    // `count` is null then, and GitHub evaluates null == '0' as true, so both
    // conditions have to test the outcome.
    expect(text.slice(order[3])).toContain(
      "if: steps.stuck.outcome != 'success' || steps.stuck.outputs.count != '0'",
    );
    expect(text).toContain(
      "if: steps.freshness.outputs.all_fresh == 'true' && steps.stuck.outcome == 'success' && steps.stuck.outputs.count == '0'",
    );
  });
});
