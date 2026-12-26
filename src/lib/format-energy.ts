/**
 * Energy and power in a unit in which the number can be read. With two decimals
 * of a TWh, 71 of the site's 227 losses read "0.00" in December 2026, as if
 * those grids lost nothing.
 */

const ENERGY = ["TWh", "GWh", "MWh"];
const POWER = ["GW", "MW", "kW"];

/** Two decimals in the largest unit. A `size` below a tenth of it gets a smaller unit, and at most one decimal. */
function writer(units: readonly string[], size: number): (value: number) => string {
  const step = size >= 0.1 || !(size > 0) ? 0 : size >= 0.001 ? 1 : 2;
  const factor = 1000 ** step;
  const decimals = step === 0 ? 2 : size * factor >= 10 ? 0 : 1;
  return (value) => `${(value * factor).toFixed(decimals)} ${units[step]}`;
}

export const formatEnergy = (twh: number): string => writer(ENERGY, twh)(twh);

/**
 * Writes a figure that moves with the clock. The day's highest hour picks the
 * unit, so that it stays the same from hour to hour.
 */
export const powerFormat = (peakGW: number): ((gw: number) => string) => writer(POWER, peakGW);
