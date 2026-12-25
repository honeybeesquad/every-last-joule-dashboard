import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchEmberPrices } from "../../src/lib/ember-prices.js";
import { makeZip } from "./make-zip.js";

const HEADER = "Country,ISO3 Code,Datetime (UTC),Datetime (Local),Price (EUR/MWhe)";
const START = Date.parse("2026-05-01T00:00:00Z");
const END = Date.parse("2026-05-02T00:00:00Z");

const serve = (files: Record<string, string[]>) => {
  const zip = makeZip(Object.entries(files).map(([name, rows]) => ({ name, data: [HEADER, ...rows].join("\n") })));
  vi.stubGlobal("fetch", async () => new Response(new Uint8Array(zip)));
};
const spain = (hour: string, price: string) => `Spain,ESP,${hour},2026-05-01 02:00:00,${price}`;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fetchEmberPrices", () => {
  it("reads the hours asked for, in UTC, of the countries asked for", async () => {
    serve({
      "Spain.csv": [spain("2026-04-30 23:00:00", "7"), spain("2026-05-01 00:00:00", "12.5"), spain("2026-05-01 13:00:00", "-3.01"), spain("2026-05-02 00:00:00", "9")],
      "Portugal.csv": ["Portugal,PRT,2026-05-01 00:00:00,2026-05-01 01:00:00,4"],
      "all_countries.csv": [spain("2026-05-01 01:00:00", "999")],
    });
    const prices = await fetchEmberPrices(["Spain"], START, END);
    expect([...prices.keys()]).toEqual(["Spain"]);
    expect([...prices.get("Spain")!]).toEqual([[START, 12.5], [START + 13 * 3_600_000, -3.01]]);
  });

  it("reads a small negative price that is printed as -0.0 as zero or below", async () => {
    serve({ "Spain.csv": [spain("2026-05-01 00:00:00", "-0.0")] });
    expect((await fetchEmberPrices(["Spain"], START, END)).get("Spain")!.get(START)! <= 0).toBe(true);
  });

  it("does not read a missing price as zero", async () => {
    serve({ "Spain.csv": [spain("2026-05-01 00:00:00", ""), spain("2026-05-01 01:00:00", "8")] });
    expect([...(await fetchEmberPrices(["Spain"], START, END)).get("Spain")!.values()]).toEqual([8]);
  });

  it("gives a country that is not in the file no prices, and says so", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    serve({ "Spain.csv": [spain("2026-05-01 01:00:00", "8")] });
    const prices = await fetchEmberPrices(["Spain", "Finland"], START, END);
    expect([prices.get("Spain")!.size, prices.get("Finland")!.size]).toEqual([1, 0]);
    expect(warn).toHaveBeenCalledWith("Ember's price file has no Finland.csv");
  });

  it("stops when the file has none of the countries", async () => {
    serve({ "Norway.csv": [] });
    await expect(fetchEmberPrices(["Spain", "Finland"], START, END)).rejects.toThrow("Ember's price file has none of Spain, Finland");
  });
});
