import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { publishLastGood } from "../scripts/build/publish-last-good.js";
import { pullLastGood } from "../scripts/ci/pull-last-good.js";
import { committedOnlyRows, decide, newestStamp, parseIndex } from "../scripts/lib/rolling-last-good.js";

const NOW = new Date("2026-12-18T12:00:00Z");
const rec = (id: string, at: string) => ({ regionId: id, totalTWh: 1, lastSuccessAt: at, lastUpdated: at });

describe("newestStamp", () => {
  it("reads one record or a map of records, preferring lastSuccessAt", () => {
    expect(newestStamp(rec("a", "2026-12-01T00:00:00Z"))).toBe(Date.parse("2026-12-01T00:00:00Z"));
    expect(newestStamp({ a: rec("a", "2026-11-01T00:00:00Z"), b: rec("b", "2026-12-02T00:00:00Z") })).toBe(
      Date.parse("2026-12-02T00:00:00Z"),
    );
    expect(newestStamp({ lastUpdated: "2026-10-01T00:00:00Z" })).toBe(Date.parse("2026-10-01T00:00:00Z"));
    expect(newestStamp({ x: 1 })).toBeNull();
    expect(newestStamp({ lastSuccessAt: "garbage" })).toBeNull();
  });
});

describe("decide", () => {
  const base = { name: "x.json", knownName: true, now: NOW };
  const old = rec("x", "2026-06-01T00:00:00Z");
  const fresh = rec("x", "2026-12-18T09:00:00Z");

  it("takes a newer copy, or a new file of a known name", () => {
    expect(decide({ ...base, remote: fresh, local: old }).take).toBe(true);
    expect(decide({ ...base, remote: fresh, local: undefined }).take).toBe(true);
  });

  it("never makes a fallback older, and skips an identical stamp", () => {
    expect(decide({ ...base, remote: old, local: fresh })).toEqual({ take: false, reason: "older than the local copy" });
    expect(decide({ ...base, remote: fresh, local: fresh }).take).toBe(false);
  });

  it("takes newer data whose fetch time looks older, as that of a record of old data does", () => {
    // Uruguay: the committed copy has September, read in November. Production has
    // October, and in February that is `degraded` with the data's own time as its fetch time.
    const september = { regionId: "x", lastUpdated: "2026-10-01T02:00:00Z", lastSuccessAt: "2026-11-22T11:00:00Z" };
    const october = { ...rec("x", "2026-11-01T02:00:00Z"), sourceStatus: "degraded" };
    expect(decide({ ...base, remote: { x: october }, local: { x: september } })).toEqual({ take: true, reason: "newer data" });
    expect(decide({ ...base, remote: { x: { ...october, ...rec("x", "2026-09-01T02:00:00Z") } }, local: { x: september } }).take).toBe(false);
  });

  it("takes newer data of a relay's copy too, with a date without an hour, or a row fetched before its counts end", () => {
    // Colombia's record from the relay is `cached`. India's national row ends with its last count, but its fetch is that of the oldest sheet.
    const local = { a: { regionId: "a", lastUpdated: "2026-12-12", lastSuccessAt: "2026-12-16T03:00:00Z" } };
    const colombia = { regionId: "a", lastUpdated: "2026-12-15", lastSuccessAt: "2026-12-15T00:00:00.000Z", sourceStatus: "cached" };
    const india = { regionId: "b", lastUpdated: "2026-11-30T18:30:00Z", lastSuccessAt: "2026-10-15T18:30:00Z", sourceStatus: "degraded" };
    expect(decide({ ...base, remote: { a: colombia, b: india }, local }).reason).toBe("newer data");
  });

  it("goes by the fetch when a record says when it was, whatever the end of its data", () => {
    // The marker of a zone that failed has the time of the build as `lastUpdated`, and
    // a file with rows written in advance can name an hour that has not come yet.
    const local = { a: { regionId: "a", lastUpdated: "2026-12-18T07:00:00Z", lastSuccessAt: "2026-12-18T10:00:00Z" } };
    const remote = { a: { regionId: "a", lastUpdated: "2026-12-18T09:00:00Z", lastSuccessAt: "2026-12-18T09:00:00Z", sourceStatus: "live" } };
    expect(decide({ ...base, remote, local })).toEqual({ take: false, reason: "older than the local copy" });
    const partlyOld = { ...remote, b: { ...rec("b", "2026-12-18T08:00:00Z"), sourceStatus: "degraded" } };
    expect(decide({ ...base, remote: partlyOld, local }).take).toBe(false);
  });

  it("refuses an unknown name, a changed shape, no stamp, a future stamp and a non-object", () => {
    expect(decide({ ...base, knownName: false, remote: fresh, local: undefined }).take).toBe(false);
    expect(decide({ ...base, remote: [fresh], local: old }).reason).toMatch(/shape changed/);
    expect(decide({ ...base, remote: { a: 1 }, local: old }).reason).toBe("records no fetch time");
    expect(decide({ ...base, remote: rec("x", "2026-12-18T14:00:00Z"), local: old }).reason).toBe("fetch time in the future");
    expect(decide({ ...base, remote: 5, local: old }).take).toBe(false);
  });
});

describe("committedOnlyRows", () => {
  const recent = "2026-12-15T00:00:00Z";
  const a = rec("a", recent);
  const b = rec("b", recent);

  it("returns the rows that production's map lacks, by key", () => {
    expect(committedOnlyRows({ remote: { a }, local: { a, b }, now: NOW })).toEqual({ b });
    // Some loaders key their rows by fuel.
    expect(committedOnlyRows({ remote: { wind: a }, local: { wind: a, solar: b }, now: NOW })).toEqual({ solar: b });
    expect(committedOnlyRows({ remote: { a, b }, local: { a }, now: NOW })).toEqual({});
  });

  it("leaves out a row fetched more than 30 days ago, or with no fetch time", () => {
    const local = { a, old: rec("old", "2026-11-17T00:00:00Z"), undated: { regionId: "undated" } };
    expect(committedOnlyRows({ remote: { a }, local, now: NOW })).toEqual({});
  });

  it("finds nothing in a single record, another shape or no local file", () => {
    expect(committedOnlyRows({ remote: a, local: { ...a, extra: 1 }, now: NOW })).toEqual({});
    expect(committedOnlyRows({ remote: { price: 1 }, local: { price: 1, b }, now: NOW })).toEqual({});
    expect(committedOnlyRows({ remote: { a }, local: undefined, now: NOW })).toEqual({});
    expect(committedOnlyRows({ remote: { a }, local: {}, now: NOW })).toEqual({});
  });
});

describe("parseIndex", () => {
  it("keeps only snapshot file names", () => {
    expect(parseIndex({ builtAt: "t", files: ["a.json", "../etc/passwd", "B.json", "x.txt", 3, "ok-1.json"] })).toEqual({
      builtAt: "t",
      files: ["a.json", "ok-1.json"],
    });
    expect(parseIndex({ files: [] })).toBeNull();
    expect(parseIndex("nope")).toBeNull();
  });
});

function project(): string {
  const root = mkdtempSync(join(tmpdir(), "elj-rolling-"));
  mkdirSync(join(root, "data", "snapshots", "last-good"), { recursive: true });
  mkdirSync(join(root, "src", "data"), { recursive: true });
  return root;
}
const snap = (root: string, name: string) => join(root, "data", "snapshots", "last-good", name);

describe("publishLastGood", () => {
  it("copies every snapshot unchanged, with an index", () => {
    const root = project();
    mkdirSync(join(root, "dist"));
    writeFileSync(snap(root, "a.json"), '{"regionId":"a"}');
    writeFileSync(snap(root, "a.json.123.tmp"), "partial");
    const result = publishLastGood(root, NOW);
    expect(result.published).toBe(1);
    expect(readFileSync(join(root, "dist", "_last-good", "a.json"), "utf-8")).toBe('{"regionId":"a"}');
    expect(JSON.parse(readFileSync(join(root, "dist", "_last-good", "index.json"), "utf-8"))).toEqual({
      builtAt: NOW.toISOString(),
      files: ["a.json"],
    });
  });

  it("does nothing without dist/", () => {
    expect(publishLastGood(project(), NOW).published).toBe(0);
  });
});

describe("pullLastGood", () => {
  const BASE = "https://example.test";

  it("replaces older committed snapshots with the published bytes, and keeps the rest", async () => {
    const root = project();
    writeFileSync(join(root, "src", "data", "newloader.json.ts"), "");
    writeFileSync(snap(root, "stale.json"), JSON.stringify(rec("stale", "2026-06-01T00:00:00Z")));
    writeFileSync(snap(root, "newer-here.json"), JSON.stringify(rec("n", "2026-12-18T10:00:00Z")));
    const published: Record<string, string> = {
      "index.json": JSON.stringify({
        builtAt: "2026-12-18T09:30:00Z",
        files: ["stale.json", "newer-here.json", "newloader.json", "gone.json", "broken.json"],
      }),
      "stale.json": `{ "regionId": "stale", "lastSuccessAt": "2026-12-18T09:00:00Z" }`,
      "newer-here.json": JSON.stringify(rec("n", "2026-12-17T00:00:00Z")),
      "newloader.json": JSON.stringify(rec("new", "2026-12-18T09:00:00Z")),
      "gone.json": JSON.stringify(rec("gone", "2026-12-18T09:00:00Z")),
    };
    const get = async (url: string) => {
      const name = url.slice(`${BASE}/_last-good/`.length);
      if (!(name in published)) throw new Error("HTTP 404");
      return published[name];
    };

    const result = await pullLastGood({ root, base: BASE, now: NOW, get });

    expect(result.taken).toEqual(["newloader.json", "stale.json"]);
    expect(result.completed).toEqual([]);
    expect(readFileSync(snap(root, "stale.json"), "utf-8")).toBe(published["stale.json"]);
    expect(JSON.parse(readFileSync(snap(root, "newer-here.json"), "utf-8")).lastSuccessAt).toBe("2026-12-18T10:00:00Z");
    expect(existsSync(snap(root, "gone.json"))).toBe(false);
    expect(Object.fromEntries(result.kept.map((k) => [k.name, k.reason]))).toEqual({
      "broken.json": "download failed: HTTP 404",
      "gone.json": "no committed snapshot or loader of that name",
      "newer-here.json": "older than the local copy",
    });
  });

  it("adds the rows of a change that production has not built yet", async () => {
    const root = project();
    const published = { a: rec("a", "2026-12-18T09:00:00Z") };
    const added = rec("b", "2026-12-17T09:00:00Z");
    writeFileSync(snap(root, "map.json"), JSON.stringify({ a: rec("a", "2026-12-17T09:00:00Z"), b: added }));
    const get = async (url: string) =>
      JSON.stringify(url.endsWith("index.json") ? { builtAt: "t", files: ["map.json"] } : published);

    const result = await pullLastGood({ root, base: BASE, now: NOW, get });

    expect(result.taken).toEqual(["map.json"]);
    expect(result.completed).toEqual([{ name: "map.json", rows: 1 }]);
    expect(JSON.parse(readFileSync(snap(root, "map.json"), "utf-8"))).toEqual({ ...published, b: added });
  });

  it("changes nothing when there is no published index", async () => {
    const root = project();
    writeFileSync(snap(root, "a.json"), "{}");
    const result = await pullLastGood({ root, base: BASE, now: NOW, get: async () => { throw new Error("HTTP 404"); } });
    expect(result.taken).toEqual([]);
    expect(result.note).toMatch(/no published snapshots \(HTTP 404\)/);
    expect(readFileSync(snap(root, "a.json"), "utf-8")).toBe("{}");
  });

  it("keeps the committed files it does not reach before the deadline", async () => {
    const root = project();
    writeFileSync(snap(root, "a.json"), JSON.stringify(rec("a", "2026-06-01T00:00:00Z")));
    const get = async (url: string) =>
      url.endsWith("index.json")
        ? JSON.stringify({ builtAt: "t", files: ["a.json"] })
        : JSON.stringify(rec("a", "2026-12-18T09:00:00Z"));
    const result = await pullLastGood({ root, base: BASE, now: NOW, get, deadlineMs: -1 });
    expect(result.taken).toEqual([]);
    expect(result.kept).toEqual([{ name: "a.json", reason: "not reached before the deadline" }]);
  });

  it("never writes outside the snapshot directory", async () => {
    const root = project();
    const get = async (url: string) =>
      url.endsWith("index.json")
        ? JSON.stringify({ builtAt: "t", files: ["../../evil.json"] })
        : JSON.stringify(rec("x", "2026-12-18T09:00:00Z"));
    const result = await pullLastGood({ root, base: BASE, now: NOW, get });
    expect(result.taken).toEqual([]);
    expect(existsSync(join(root, "evil.json"))).toBe(false);
  });
});
