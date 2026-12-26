import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchEntsoePrices, parseEntsoePrices } from "../../src/lib/entsoe-prices.js";
import { priceSeries, priceXml } from "./entsoe-price-xml.js";

const at = (time: string) => Date.parse(`2026-12-${time}:00Z`);
const NO_DATA =
  "<Acknowledgement_MarketDocument><Reason><code>999</code><text>No matching data found</text></Reason></Acknowledgement_MarketDocument>";

describe("parseEntsoePrices", () => {
  it("gives an hour the mean of its four quarter-hours", () => {
    const xml = priceXml(priceSeries("2026-12-03T23:00Z", "2026-12-04T01:00Z", { 1: 3.95, 2: 3.59, 3: 3.22, 4: 3.17, 5: 2.54, 8: 2.5 }));
    const prices = parseEntsoePrices(xml);
    expect([...prices.keys()]).toEqual([at("03T23:00"), at("04T00:00")]);
    expect(prices.get(at("03T23:00"))).toBeCloseTo((3.95 + 3.59 + 3.22 + 3.17) / 4, 12);
    // Positions 6 and 7 are left out, so they have the price of 5.
    expect(prices.get(at("04T00:00"))).toBeCloseTo((3 * 2.54 + 2.5) / 4, 12);
  });

  it("holds the last price that is listed to the end of the day, and reads prices below zero", () => {
    const prices = parseEntsoePrices(priceXml(priceSeries("2026-12-03T23:00Z", "2026-12-04T23:00Z", { 1: 40, 33: -0.87 })));
    expect(prices.size).toBe(24);
    expect([prices.get(at("04T06:00")), prices.get(at("04T07:00")), prices.get(at("04T22:00"))]).toEqual([40, -0.87, -0.87]);
  });

  it("reads hourly prices, and several days", () => {
    const prices = parseEntsoePrices(priceXml(
      priceSeries("2026-12-04T23:00Z", "2026-12-05T01:00Z", { 1: 9, 2: 8 }, { resolution: "PT60M" }),
      priceSeries("2026-12-03T23:00Z", "2026-12-04T01:00Z", { 1: 7, 2: 6 }, { resolution: "PT60M" }),
    ));
    expect([...prices]).toEqual([[at("03T23:00"), 7], [at("04T00:00"), 6], [at("04T23:00"), 9], [at("05T00:00"), 8]]);
  });

  it("reads the first day-ahead auction only, not a second one or an intraday auction", () => {
    const day = ["2026-12-03T23:00Z", "2026-12-04T23:00Z"] as const;
    const prices = parseEntsoePrices(priceXml(
      priceSeries(...day, { 1: 90 }, { sequence: 2 }),
      priceSeries(...day, { 1: 50 }),
      priceSeries(...day, { 1: 0 }, { contract: "A07" }),
    ));
    expect(new Set(prices.values())).toEqual(new Set([50]));
  });

  it("refuses another currency, for which a limit in euros means nothing", () => {
    const xml = priceXml(priceSeries("2026-12-03T23:00Z", "2026-12-04T23:00Z", { 1: 30 }, { currency: "SEK" }));
    expect(() => parseEntsoePrices(xml)).toThrow("prices in SEK, not EUR");
  });

  it("has no prices when ENTSO-E has no data, which it says with HTTP 200", () => {
    expect(parseEntsoePrices(NO_DATA).size).toBe(0);
  });
});

describe("fetchEntsoePrices", () => {
  beforeEach(() => {
    vi.stubEnv("ENTSOE_API_TOKEN", "test-dummy-token");
    vi.stubEnv("LOADER_FETCH_RETRIES", "0");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("asks for the area's day-ahead prices, and keeps to the hours asked for", async () => {
    const asked: URL[] = [];
    vi.stubGlobal("fetch", async (url: string | URL | Request) => {
      asked.push(new URL(String(url)));
      return new Response(priceXml(priceSeries("2026-12-03T23:00Z", "2026-12-04T23:00Z", { 1: 50 })));
    });
    const prices = await fetchEntsoePrices("10Y1001A1001A45N", at("04T00:00"), at("04T06:00"));
    expect([...prices.keys()]).toEqual([0, 1, 2, 3, 4, 5].map((hour) => at(`04T0${hour}:00`)));
    expect(Object.fromEntries(asked[0].searchParams)).toEqual({
      securityToken: "test-dummy-token",
      documentType: "A44",
      "contract_MarketAgreement.type": "A01",
      in_Domain: "10Y1001A1001A45N",
      out_Domain: "10Y1001A1001A45N",
      periodStart: "202612040000",
      periodEnd: "202612040600",
    });
  });

  it("says why a request failed, without the token", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 401 }));
    const error: Error = await fetchEntsoePrices("10Y1001A1001A45N", at("04T00:00"), at("04T06:00")).then(() => { throw new Error("no error"); }, (e) => e);
    expect(error.message).toMatch(/^HTTP 401/);
    expect(error.message).not.toContain("test-dummy-token");
  });

  it("needs the token", async () => {
    vi.stubEnv("ENTSOE_API_TOKEN", "");
    await expect(fetchEntsoePrices("10Y1001A1001A45N", 0, 1)).rejects.toThrow("ENTSOE_API_TOKEN not set");
  });
});
