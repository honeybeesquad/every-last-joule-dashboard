/**
 * A key saved in a settings page with something around it. On 2026-12-23 a new
 * EIA key worked from a terminal, whose `read` strips spaces, and was refused
 * from the build, which sent the saved value as it was. The loaders now send
 * the key without what a paste leaves around it, and the log says so.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { credentialFromEnv, resetCredentialReportsForTests } from "../src/lib/credential.js";
import { buildEiaIsoRegion, buildEiaIsoRegionPerFuel, type EiaIsoConfig } from "../src/lib/eia-iso.js";
import { resetFetchDeadlineForTests } from "../src/lib/fetch.js";

const KEY = "test-dummy-Key0123";
const warned = () => vi.mocked(console.warn).mock.calls.flat().join("\n");

beforeEach(() => {
  resetCredentialReportsForTests();
  resetFetchDeadlineForTests();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("credentialFromEnv", () => {
  it("returns a clean value as it is, and says nothing", () => {
    vi.stubEnv("TEST_API_KEY", KEY);
    expect(credentialFromEnv("TEST_API_KEY")).toBe(KEY);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it.each([
    ["a line break after it", `${KEY}\n`],
    ["a Windows line break after it", `${KEY}\r\n`],
    ["spaces around it", `  ${KEY} `],
    ["a tab before it", `\t${KEY}`],
    ["a no-break space after it", `${KEY}\u00A0`],
    ["a zero-width space before it", `\u200B${KEY}`],
    ["a byte order mark before it", `\uFEFF${KEY}`],
    ["double quotes around it", `"${KEY}"`],
    ["single quotes around it, and a line break", `'${KEY}'\n`],
    ["curly quotes around it", `\u201C${KEY}\u201D`],
    ["a line break inside its quotes", `"${KEY}\n"`],
  ])("removes %s", (_what, saved) => {
    vi.stubEnv("TEST_API_KEY", saved);
    expect(credentialFromEnv("TEST_API_KEY")).toBe(KEY);
  });

  it("leaves the inside of a value alone, and a quote with no partner", () => {
    for (const value of ["a b", "a+/=b==", "a'b", `"${KEY}`, `${KEY}'`]) {
      vi.stubEnv("TEST_API_KEY", value);
      expect(credentialFromEnv("TEST_API_KEY")).toBe(value);
    }
  });

  it("is undefined when the variable is unset or holds nothing else", () => {
    expect(credentialFromEnv("TEST_API_KEY_THAT_IS_NOT_SET")).toBeUndefined();
    for (const empty of ["", " ", "\n", '""', "' '"]) {
      vi.stubEnv("TEST_API_KEY", empty);
      expect(credentialFromEnv("TEST_API_KEY")).toBeUndefined();
    }
  });

  it("names the variable once per process, and quotes none of its value", () => {
    vi.stubEnv("TEST_API_KEY", `${KEY}\n`);
    for (let i = 0; i < 3; i++) credentialFromEnv("TEST_API_KEY");
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(warned()).toContain("TEST_API_KEY is saved with spaces, line breaks or quotes around it");
    expect(warned()).not.toContain(KEY);
  });
});

describe("the EIA loaders", () => {
  const config: EiaIsoConfig = {
    regionId: "test-iso",
    respondent: "TEST",
    displayName: "Test ISO",
    windRate: 0.05,
    solarRate: 0.05,
  };

  /** Every api_key the loader sent, with the EIA answering each request with a day of rows. */
  function sentKeys(): (string | null)[] {
    const keys: (string | null)[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      const query = new URL(url).searchParams;
      keys.push(query.get("api_key"));
      const data = Array.from({ length: 24 }, (_, h) => ({
        period: `2026-12-22T${String(h).padStart(2, "0")}`,
        respondent: "TEST",
        fueltype: query.get("facets[fueltype][]"),
        value: "100",
      }));
      return Response.json({ response: { total: 24, data } });
    });
    return keys;
  }

  it.each([
    ["buildEiaIsoRegion", buildEiaIsoRegion(config)],
    ["buildEiaIsoRegionPerFuel", buildEiaIsoRegionPerFuel(config)],
  ])("%s sends the key without a line break saved after it", async (_name, loader) => {
    vi.stubEnv("EIA_API_KEY", `${KEY}\n`);
    const keys = sentKeys();
    await loader.run();
    expect(keys).toEqual([KEY, KEY]);
  });

  it("says the key is not set, and asks for nothing, when only a line break is saved", async () => {
    vi.stubEnv("EIA_API_KEY", "\n");
    const keys = sentKeys();
    await expect(buildEiaIsoRegionPerFuel(config).run()).rejects.toThrow("EIA_API_KEY not set");
    expect(keys).toEqual([]);
  });

  it("read the key through credentialFromEnv and not straight from the environment", () => {
    const readers = ["src/data", "src/lib"].flatMap((dir) =>
      readdirSync(dir)
        .filter((file) => /\.(?:ts|js)$/.test(file))
        .map((file) => ({ file: join(dir, file), source: readFileSync(join(dir, file), "utf8") })),
    );
    const direct = readers.filter(({ source }) => /process\.env(?:\.|\[["'])EIA_API_KEY/.test(source)).map(({ file }) => file);
    const cleaned = readers.filter(({ source }) => source.includes('credentialFromEnv("EIA_API_KEY")')).map(({ file }) => file);
    expect(direct).toEqual([]);
    expect(cleaned).toEqual(
      expect.arrayContaining(["src/data/caiso.json.ts", "src/data/ercot.json.ts", "src/lib/eia-iso.ts"]),
    );
  });
});
