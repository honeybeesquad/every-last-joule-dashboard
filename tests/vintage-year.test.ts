import { describe, expect, it } from "vitest";
import { UNKNOWN_TIME, vintageYear } from "../src/lib/freshness.js";

describe("vintageYear", () => {
  it("gives the year of a real time", () => {
    expect(vintageYear("2024-01-01T00:00:00.000Z")).toBe("2024");
    expect(vintageYear("2026-09-30")).toBe("2026");
  });

  it("gives no year for UNKNOWN_TIME, so a record with no known fetch is not labelled 1970", () => {
    expect(vintageYear(UNKNOWN_TIME)).toBeNull();
  });

  it("gives no year for anything that is not a dated string", () => {
    for (const v of [undefined, null, 2024, "", "n/a"]) expect(vintageYear(v)).toBeNull();
  });
});
