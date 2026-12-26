import { describe, expect, it } from "vitest";
import { formatEnergy, powerFormat } from "../src/lib/format-energy.js";

describe("formatEnergy", () => {
  it.each([
    [1.34188, "1.34 TWh"],
    [0.1, "0.10 TWh"],
    [0.0846, "85 GWh"],
    [0.00263, "2.6 GWh"],
    [0.001, "1.0 GWh"],
    [0.000158, "158 MWh"],
    [0.000000157, "0.2 MWh"],
    [0, "0.00 TWh"],
  ])("writes %s TWh as %s", (twh, text) => expect(formatEnergy(twh)).toBe(text));
});

describe("powerFormat", () => {
  it.each([
    [5.2, 1.5, "1.50 GW"],
    [5.2, 0.004, "0.00 GW"],
    [0.045, 0.0312, "31 MW"],
    [0.0045, 0.0031, "3.1 MW"],
    [0.000103, 0.00004, "40 kW"],
    [0.0000042, 0.0000021, "2.1 kW"],
    [0, 0, "0.00 GW"],
  ])("on a day that peaks at %s GW writes %s GW as %s", (peak, gw, text) => expect(powerFormat(peak)(gw)).toBe(text));
});
