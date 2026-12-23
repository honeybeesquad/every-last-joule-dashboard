import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DATA_LOADERS,
  EMBED_DATA_LOADERS,
  loadDataFiles,
  missingFilesNotice,
} from "../src/lib/data-loaders.js";
import { REGIONS } from "../src/lib/regions.js";
import { jsonCalls, type StubFileAttachment } from "./stubs/observablehq-stdlib.js";

// `tests/globe-drift.test.ts` reads the registry as text and asserts the
// key ↔ file pairing — the #203 guard. This file exercises the runtime side:
// that `loadDataFiles` returns each payload under its own key, fetches each
// file exactly once, and issues every fetch before awaiting any of them.
//
// FileAttachment comes from a stub (see vitest.config.ts) that keeps the
// literal path on the handle, so the registry is importable outside Observable
// Framework.

const pathOf = (entry: { file: unknown }) => (entry.file as StubFileAttachment).path;

beforeEach(() => {
  jsonCalls.length = 0;
});

describe("loadDataFiles", () => {
  it("returns each payload under its own key", async () => {
    const feeds = await loadDataFiles(DATA_LOADERS);
    expect(Object.keys(feeds)).toHaveLength(DATA_LOADERS.length);
    for (const entry of DATA_LOADERS) {
      // The stub echoes the path it was constructed with, so this asserts the
      // payload reachable at `feeds.<key>` really came from that key's file.
      expect(feeds[entry.key]).toEqual({ stub: true, path: pathOf(entry) });
    }
  });

  it("fetches each registered file exactly once", async () => {
    await loadDataFiles(DATA_LOADERS);
    expect(jsonCalls.sort()).toEqual(DATA_LOADERS.map(pathOf).sort());
  });

  // The loading terminal's counter only lands on REGIONS.length if
  // initLoaderProgress's totalFiles equals the number of trackFile() calls.
  // src/index.md passes DATA_LOADERS.length, so `wrap` must run once per entry
  // — no more (the "468 / 459" overshoot) and no fewer.
  it("calls the wrapper once per entry, with that entry's label", async () => {
    const seen: string[] = [];
    const feeds = await loadDataFiles(DATA_LOADERS, async (promise, label) => {
      seen.push(label);
      return promise;
    });
    expect(seen).toHaveLength(DATA_LOADERS.length);
    expect(seen.sort()).toEqual(DATA_LOADERS.map((e) => e.label).sort());
    expect(Object.keys(feeds)).toHaveLength(DATA_LOADERS.length);
  });

  it("issues every fetch before awaiting any of them", async () => {
    // If the fetches were serialised, the first `.json()` would resolve before
    // the last one had even been issued. Counting the calls made by the time
    // the microtask queue first drains proves they all went out together.
    const pending = loadDataFiles(DATA_LOADERS);
    expect(jsonCalls).toHaveLength(DATA_LOADERS.length);
    await pending;
  });

  it("returns an empty record for an empty registry", async () => {
    expect(await loadDataFiles([])).toEqual({});
  });
});

// One lost request out of 150-odd used to leave the visitor on the loading
// screen for good. A file is retried, and then the page opens without it.
describe("loadDataFiles when a file fails", () => {
  /** An entry whose nth request does what `plan[n]` says; the last one repeats. */
  function entry(key: string, plan: Array<"ok" | "fail" | "hang">) {
    let calls = 0;
    return {
      key,
      label: key.toUpperCase(),
      file: {
        json: () => {
          const step = plan[Math.min(calls++, plan.length - 1)];
          if (step === "ok") return Promise.resolve({ from: key });
          if (step === "fail") return Promise.reject(new Error("dropped"));
          return new Promise(() => {});
        },
      },
      get calls() { return calls; },
    };
  }
  const quick = { retryWaitsMs: [1, 1], stallMs: 30 };

  beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
  afterEach(() => { vi.restoreAllMocks(); });

  it("asks again, and carries on when the file then arrives", async () => {
    const flaky = entry("flaky", ["fail", "fail", "ok"]);
    const onFail = vi.fn();
    expect(await loadDataFiles([flaky, entry("fine", ["ok"])], undefined, { ...quick, onFail }))
      .toEqual({ flaky: { from: "flaky" }, fine: { from: "fine" } });
    expect(flaky.calls).toBe(3);
    expect(onFail).not.toHaveBeenCalled();
  });

  it("gives a lost file an empty payload and names it, instead of rejecting", async () => {
    const lost = entry("lost", ["fail"]);
    const onFail = vi.fn();
    const feeds = await loadDataFiles([lost, entry("fine", ["ok"])], undefined, { ...quick, onFail });
    expect(feeds).toEqual({ lost: {}, fine: { from: "fine" } });
    expect(lost.calls).toBe(3);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail.mock.calls[0][0]).toBe(lost);
  });

  it("gives up on a file that never answers, after asking twice", async () => {
    const silent = entry("silent", ["hang"]);
    const onFail = vi.fn();
    expect(await loadDataFiles([silent, entry("fine", ["ok"])], undefined, { ...quick, onFail }))
      .toEqual({ silent: {}, fine: { from: "fine" } });
    expect(silent.calls).toBe(2);
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it("does not give up while other files are still arriving", async () => {
    // Four files land 20 ms apart, so the page is never quiet for 30 ms until
    // the last; `slow` answers at 90 ms, long after its own 30 ms.
    const at = (key: string, ms: number) => ({
      key,
      label: key,
      file: { json: () => new Promise((resolve) => setTimeout(() => resolve({ from: key }), ms)) },
    });
    const onFail = vi.fn();
    const feeds = await loadDataFiles(
      [at("a", 20), at("b", 40), at("c", 60), at("d", 80), at("slow", 90)], undefined, { ...quick, onFail });
    expect(feeds.slow).toEqual({ from: "slow" });
    expect(onFail).not.toHaveBeenCalled();
  });

  it("still rejects without onFail, so the paper's figure is never quietly short", async () => {
    await expect(loadDataFiles([entry("lost", ["fail"])], undefined, quick)).rejects.toThrow("dropped");
  });

  it("counts a lost file as done for the loading screen", async () => {
    const seen: unknown[] = [];
    await loadDataFiles([entry("lost", ["fail"])], async (promise) => {
      const payload = await promise;
      seen.push(payload);
      return payload;
    }, { ...quick, onFail: () => {} });
    expect(seen).toEqual([{}]);
  });
});

describe("missingFilesNotice", () => {
  const find = (...keys: string[]) => DATA_LOADERS.filter((e) => keys.includes(e.key));

  it("names one lost file and counts several", () => {
    expect(missingFilesNotice(find("kenya"))).toBe(
      "One data file (Kenya) didn't load, so its regions are missing from these figures. Reload the page to try again.");
    expect(missingFilesNotice(find("kenya", "caiso", "entsoe"))).toBe(
      "3 data files didn't load, so their regions are missing from these figures. Reload the page to try again.");
  });

  it("says when the hashrate is what's missing", () => {
    expect(missingFilesNotice(find("cbeci"))).toBe(
      "Bitcoin's hashrate didn't load, so its share can't be worked out. Reload the page to try again.");
  });

  it("stays quiet when no figure is affected", () => {
    expect(missingFilesNotice([])).toBe("");
    expect(missingFilesNotice(find("zenodoVersion", "buildInfo", "anchor"))).toBe("");
  });
});

describe("EMBED_DATA_LOADERS", () => {
  it("is the registry minus the rows flagged embed: false", () => {
    const excluded = DATA_LOADERS.filter((e) => e.embed === false);
    // Dashboard chrome only: the version badge and the build stamp.
    expect(excluded.map((e) => e.key)).toEqual(["zenodoVersion", "buildInfo"]);
    expect(EMBED_DATA_LOADERS).toHaveLength(DATA_LOADERS.length - excluded.length);
    expect(EMBED_DATA_LOADERS.map((e) => e.key)).toEqual(
      DATA_LOADERS.filter((e) => e.embed !== false).map((e) => e.key),
    );
  });

  it("does not fetch the exempt loaders", async () => {
    await loadDataFiles(EMBED_DATA_LOADERS);
    expect(jsonCalls).not.toContain("../data/zenodo-version.json");
    expect(jsonCalls).not.toContain("../data/build-info.json");
    expect(jsonCalls).toHaveLength(EMBED_DATA_LOADERS.length);
  });
});

describe("DATA_LOADERS", () => {
  it("declares more loaders than there are canonical regions files to bundle", () => {
    // Sanity floor, not an exact count: `statics` bundles many regions into one
    // file and cbeci/anchor/zenodoVersion are not regions at all, so the two
    // numbers are not meant to match. This only catches a registry that has
    // been gutted.
    expect(DATA_LOADERS.length).toBeGreaterThan(100);
    expect(REGIONS.length).toBeGreaterThan(DATA_LOADERS.length);
  });

  it("gives every entry a key, a file and a non-empty label", () => {
    for (const entry of DATA_LOADERS) {
      expect(entry.key, JSON.stringify(entry)).toMatch(/^[A-Za-z_$][\w$]*$/);
      expect(pathOf(entry), entry.key).toMatch(/^\.\.\/data\/[a-z0-9-]+\.json$/);
      expect(entry.label.trim(), entry.key).not.toBe("");
    }
  });
});
