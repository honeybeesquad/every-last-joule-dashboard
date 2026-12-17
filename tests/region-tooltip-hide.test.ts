// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { mountRegionTooltip } from "../src/components/region-tooltip.js";

// The home page clears the globe's selection ring whenever the region card
// closes, so the card's onHide must run for every way it closes, and only
// when an open card closes (review of #1955).

afterEach(() => { document.body.innerHTML = ""; });

describe("mountRegionTooltip onHide", () => {
  function setup() {
    const onHide = vi.fn();
    const clock = { hour: 9, subscribe: () => () => {} };
    const region = { id: "spp-wind", name: "SPP Wind", country: "USA", lat: 35, lon: -98, fuel: "wind" };
    const tooltip = mountRegionTooltip({ clock, regionData: {}, getMode: () => "avg30d", regions: [region], onHide });
    return { tooltip, onHide, region };
  }

  it("runs when hide() closes an open card, and not when it is already closed", () => {
    const { tooltip, onHide, region } = setup();
    tooltip.hide();
    expect(onHide).not.toHaveBeenCalled();
    tooltip.show(region, { clientX: 10, clientY: 10 });
    tooltip.hide();
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it("runs when Escape or a click outside closes the card", () => {
    const { tooltip, onHide, region } = setup();
    tooltip.show(region, { clientX: 10, clientY: 10 });
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(onHide).toHaveBeenCalledTimes(1);
    tooltip.show(region, { clientX: 10, clientY: 10 });
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(onHide).toHaveBeenCalledTimes(2);
  });
});
