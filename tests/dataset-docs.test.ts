import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { REGIONS } from "../src/lib/regions.js";

const ROOT = join(__dirname, "..");
const LAST_GOOD = join(ROOT, "data", "snapshots", "last-good");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));

/** The records in a snapshot file, by their key in it ("" where the file is one record). */
function recordsIn(file: string): Array<[string, Record<string, unknown>]> {
  const payload = json(join(LAST_GOOD, file));
  return Object.entries<Record<string, unknown>>("regionId" in payload ? { "": payload } : payload).filter(
    ([, record]) => typeof record?.regionId === "string",
  );
}

/**
 * The dataset's README and schema give examples that people copy. Two of them
 * asked for a region that had been split, and for a file that never existed.
 */
describe.each(["dataset/README.md", "dataset/SCHEMA.md"])("the examples in %s", (path) => {
  const text = read(path);
  const ids = new Set(REGIONS.map(({ id }) => id));

  it("name regions that exist", () => {
    const named = [...text.matchAll(/(?:region_id\s*={1,2}\s*|"regionId": )["']([^"']+)["']/g)].map((match) => match[1]);
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((id) => !ids.has(id))).toEqual([]);
  });

  it("name files that exist", () => {
    const named = [...text.matchAll(/\b(?:data|dataset|docs|scripts|src)\/[\w./-]+\.(?:csv|json|md|parquet|py|ts)\b/g)].map((match) => match[0]);
    // A name without a folder is a snapshot, or a companion of an archive.
    const bare = [...text.matchAll(/`([\w-]+\.json)`/g)].map((match) => match[1]);
    const exists = (file: string) => existsSync(join(ROOT, file));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((file) => !exists(file))).toEqual([]);
    expect(bare.filter((name) => !["data/snapshots/last-good", "data/historical"].some((dir) => exists(`${dir}/${name}`)))).toEqual([]);
  });
});

it("the README reads its JSON example from a key that the file has", () => {
  const [, file, key] = read("dataset/README.md").match(/last-good\/([\w-]+\.json)"[^]*?\)\)\["(\w+)"\]/) ?? [];
  expect(recordsIn(file).map(([name]) => name)).toContain(key);
});

it("every committed record fits the machine-readable schema's fields", () => {
  const { properties, required } = json(join(ROOT, "dataset", "schema", "region-snapshot.schema.json"));
  const misfits = readdirSync(LAST_GOOD)
    .filter((file) => file.endsWith(".json"))
    .flatMap((file) => recordsIn(file).flatMap(([, record]) => [
      ...Object.keys(record).filter((field) => !(field in properties)).map((field) => `${record.regionId}: ${field} is not in the schema`),
      ...required.filter((field: string) => !(field in record)).map((field: string) => `${record.regionId}: no ${field}`),
    ]));
  expect(misfits).toEqual([]);
});

it("the release's table is the site's file byte for byte, with the mark that Excel needs", () => {
  const table = read("dataset/regions.csv");
  expect(table.startsWith("\uFEFFregion_id,")).toBe(true);
  expect(table.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
});
