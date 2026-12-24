// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import { mountModeToggle } from "../src/components/mode-toggle.js";
import { regionGWAtHour } from "../src/lib/calc.js";
import type { RegionData } from "../src/lib/types.js";
import { WINDOW_WORDS, windowWords } from "../src/lib/window-words.js";

// The second time window is a mix: the latest full UTC day where a feed has
// one, and the 30-day average everywhere else. It was labelled "Last 24 h ...
// as measured", which was true of about 30% of the total.

describe("what the page says about the time window", () => {
  it("the window really is a mix", () => {
    const region = (latestProfile: number[] | null) =>
      ({ profile: new Array(24).fill(1), latestProfile }) as unknown as RegionData;
    expect(regionGWAtHour(region(new Array(24).fill(5)), 9, "last24h")).toBe(5);
    expect(regionGWAtHour(region(null), 9, "last24h")).toBe(1);
  });

  it("no sentence about it claims more", () => {
    const { lead, now, caption, leadAt, by } = WINDOW_WORDS.last24h;
    for (const words of [lead, now, caption, leadAt("09:00 UTC"), by]) expect(words).not.toMatch(/24 h|measured|live|average day/i);
    for (const words of [now, caption]) {
      expect(words).toMatch(/latest full day for grids that publish one/);
      expect(words).toMatch(/30-day average for the rest/);
    }
  });

  it("nor does its button", () => {
    const host = document.createElement("div");
    const onChange = vi.fn();
    mountModeToggle(host, { onChange });
    const button = host.querySelector<HTMLButtonElement>("[data-mode=last24h]")!;
    expect(button.textContent).toBe("Latest day");
    expect(button.title).toMatch(/30-day average for the rest/);
    button.click();
    expect(onChange).toHaveBeenCalledWith("last24h");
  });

  it("an unknown window reads as the average", () => {
    expect(windowWords(undefined)).toBe(WINDOW_WORDS.avg30d);
  });
});
