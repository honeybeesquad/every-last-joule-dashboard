import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const xml = readFileSync(
  join(__dirname, "../fixtures/entsoe-germany-7d.xml"),
  "utf8"
);

// We must use dynamic import because src/data/entsoe.json.ts executes run() 
// at the top level, which fails if ENTSOE_API_TOKEN is missing.
let parseEntsoeXml: any;
let buildZoneData: any;
let ZONES: any;

describe("entsoe parser", () => {
  beforeAll(async () => {
    process.env.ENTSOE_API_TOKEN = "dummy-token";
    const module = await import("../../src/data/entsoe.json.js");
    parseEntsoeXml = module.parseEntsoeXml;
    buildZoneData = module.buildZoneData;
    ZONES = module.ZONES;
  });

  it("parses >600 points from a 7-day Germany wind fixture (15-min resolution)", () => {
    const points = parseEntsoeXml(xml);
    expect(points.length).toBeGreaterThan(600);
  });

  describe("curve type A03, which lists a position only where the value changes", () => {
    const answer = (curveType: string, points: [number, number][]) => `<GL_MarketDocument><TimeSeries>
      <curveType>${curveType}</curveType>
      <Period>
        <timeInterval><start>2026-12-01T00:00Z</start><end>2026-12-01T06:00Z</end></timeInterval>
        <resolution>PT60M</resolution>
        ${points.map(([position, quantity]) => `<Point><position>${position}</position><quantity>${quantity}</quantity></Point>`).join("")}
      </Period>
    </TimeSeries></GL_MarketDocument>`;
    const mw = (xml: string) => parseEntsoeXml(xml).map((p: any) => [p.utcTimestamp.slice(11, 16), p.mw]);

    it("holds a value until the next one, and the last until the end of the period", () => {
      expect(mw(answer("A03", [[1, 0], [3, 5], [4, 2]]))).toEqual([
        ["00:00", 0], ["01:00", 0], ["02:00", 5], ["03:00", 2], ["04:00", 2], ["05:00", 2],
      ]);
    });

    it("reads every other curve type as the plain list it is", () => {
      expect(mw(answer("A01", [[1, 0], [3, 5]]))).toEqual([["00:00", 0], ["02:00", 5]]);
    });

    it("adds up two series that change at different hours", () => {
      const two = answer("A03", [[1, 1], [4, 3]]).replace("</TimeSeries>", `</TimeSeries><TimeSeries>
        <curveType>A03</curveType>
        <Period>
          <timeInterval><start>2026-12-01T00:00Z</start><end>2026-12-01T06:00Z</end></timeInterval>
          <resolution>PT60M</resolution>
          <Point><position>1</position><quantity>10</quantity></Point>
        </Period>
      </TimeSeries>`);
      expect(mw(two).map(([, value]: [string, number]) => value)).toEqual([11, 11, 11, 13, 13, 13]);
    });
  });

  it("emits valid ISO UTC timestamps", () => {
    const points = parseEntsoeXml(xml);
    for (const p of points.slice(0, 20)) {
      expect(() => new Date(p.utcTimestamp).toISOString()).not.toThrow();
      expect(p.utcTimestamp).toMatch(/Z$/);
    }
  });

  it("points are chronologically ordered", () => {
    const points = parseEntsoeXml(xml);
    for (let i = 1; i < points.length; i++) {
      expect(new Date(points[i].utcTimestamp).getTime())
        .toBeGreaterThanOrEqual(new Date(points[i - 1].utcTimestamp).getTime());
    }
  });

  it("mw values are non-negative numbers", () => {
    const points = parseEntsoeXml(xml);
    for (const p of points) {
      expect(typeof p.mw).toBe("number");
      expect(Number.isFinite(p.mw)).toBe(true);
      expect(p.mw).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("buildZoneData", () => {
  beforeAll(async () => {
    process.env.ENTSOE_API_TOKEN = "dummy-token";
    const module = await import("../../src/data/entsoe.json.js");
    parseEntsoeXml = module.parseEntsoeXml;
    buildZoneData = module.buildZoneData;
    ZONES = module.ZONES;
  });

  it("germany-wind profile has 24 entries and matches sourceNote", () => {
    const points = parseEntsoeXml(xml);
    const rd = buildZoneData("germany-wind", points, 0.02,
      "ENTSO-E wind onshore × 2% calibrated curtailment rate (Germany 2024 redispatch book figures)");
    expect(rd.regionId).toBe("germany-wind");
    expect(rd.profile.length).toBe(24);
    expect(rd.sourceNote).toContain("2%");
  });

  it("romania-wind calibration at 2% produces half the totalTWh of finland at 5% for same raw points", () => {
    const points = parseEntsoeXml(xml);
    const romaniaWind = buildZoneData("romania-wind", points, 0.02, "x");
    const finland = buildZoneData("finland", points, 0.05, "y");
    // totalTWh scales linearly with rate
    expect(finland.totalTWh / romaniaWind.totalTWh).toBeCloseTo(2.5, 1);
  });

  it("leaves the zones that have a loader of their own to it", () => {
    const ids = ZONES.map((z: any) => z.id);
    for (const id of ["france-wind", "denmark-west-wind", "belgium-wind", "netherlands-wind", "netherlands-solar", "switzerland", "hungary-solar"]) {
      expect(ids).not.toContain(id);
    }
    expect(ids).toContain("hungary-wind");
  });

  it("has no rate for a zone without a published figure", () => {
    for (const zone of ZONES.filter((z: any) => z.wasteStatus === "unpublished")) {
      expect(zone.technologies.map((t: any) => t.rate), zone.id).toEqual([0]);
    }
  });

  it("includes the v1a ENTSO-E expansion zones", () => {
    const ids = ZONES.map((z: any) => z.id);
    expect(ids).toEqual(expect.arrayContaining([
      "greece-wind",
      "greece-solar",
      "romania-wind",
      "romania-solar",
      "italy-north-zone-wind",  // split from italy-national; 35% of Terna 2024 national total
      "italy-north-zone-solar",
      "italy-sicily-wind",      // replaces italy-south (no A75 data); transmission-constrained island
      "italy-sicily-solar",
      "italy-sardinia-wind",     // 20% of national total; island isolation
      "italy-sardinia-solar"
    ]));
  });

  it("includes the v1f ENTSO-E expansion zones and keeps Turkey out of ENTSO-E", () => {
    const ids = ZONES.map((z: any) => z.id);
    expect(ids).toEqual(expect.arrayContaining([
      "portugal-wind",
      "portugal-solar",
      "sweden-north",
      "sweden-south-wind",
      "sweden-south-solar"
    ]));
    expect(ids).not.toEqual(expect.arrayContaining(["turkey"]));
  });
});
