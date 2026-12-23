/**
 * What the page says about each time window, in one place, because it is easy
 * to say too much about the second.
 *
 * `last24h` is that window's old name in the code. What it holds is each
 * feed's latest complete UTC day (RegionData.latestProfile), and only a feed
 * with hourly curtailment has one: every other region keeps its 30-day average
 * (regionGWAtHour() in calc.ts). In December 2026 that was about three
 * quarters of the regions and 70% of the total, so nothing here may call the
 * window "the last 24 hours", or "measured".
 */
import type { DashboardMode } from "./calc.js";

export interface WindowWords {
  /** After the headline percentage. */
  lead: string;
  /** After the GW figure. */
  now: string;
  /** In the globe's caption, after the hour. */
  caption: string;
}

export const WINDOW_WORDS: Record<DashboardMode, WindowWords> = {
  avg30d: {
    lead: "of the Bitcoin network could run on renewable energy that grids wasted on an average day.",
    now: "of renewable electricity turned away, on the 30-day average for this hour.",
    caption: "30-day average",
  },
  last24h: {
    lead: "of the Bitcoin network could run on renewable energy that grids wasted, by the latest figures for each.",
    now: "of renewable electricity turned away at this hour, on the latest full day for grids that publish one and the 30-day average for the rest.",
    caption: "latest full day for grids that publish one, 30-day average for the rest",
  },
};

export const windowWords = (mode: string | undefined): WindowWords =>
  WINDOW_WORDS[mode as DashboardMode] ?? WINDOW_WORDS.avg30d;
