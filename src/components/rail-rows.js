import { needleGlyph } from "./needle-glyph.js";
import { FUEL_LABEL } from "../lib/fuel.js";

/** Rows the "Largest now" rail renders (redesign plan 3: ten in both modes). */
export const RAIL_LIST_LIMIT = 10;

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/**
 * One rail row: rank, needle, name with its data-quality tag, bar and value.
 * CSS shows the parts each mode uses (the bar is the dark dock's).
 *
 * The tag is the list's non-colour statement of what the globe encodes by
 * shape (WCAG 1.4.1, redesign plan 6.1): "est." for an estimated region,
 * "stale" for a live feed more than 24 hours old.
 *
 * @param {{ rank?: number | null, region: { name: string }, fuel: string, bucket: string,
 *   stale?: boolean, value: string, unit?: string, barPct?: number, title?: string,
 *   extraClass?: string }} row
 * @returns {string}
 */
export function hotspotRow({
  rank = null, region, fuel, bucket, stale = false, value, unit = "GW", barPct = 0, title = "", extraClass = "",
}) {
  const tags = [];
  if (bucket === "estimated") tags.push(`<em class="hs-tag">est.</em>`);
  if (stale) tags.push(`<em class="hs-tag hs-tag--stale">stale</em>`);
  const cls = ["hotspot-item", `fuel-${fuel}`, extraClass].filter(Boolean).join(" ");
  const pct = Math.max(0, Math.min(100, Number(barPct) || 0)).toFixed(1);
  return (
    `<li class="${cls}"${title ? ` title="${esc(title)}"` : ""}>` +
    `<span class="hs-rank num-tabular">${rank == null ? "" : String(rank).padStart(2, "0")}</span>` +
    `<span class="hs-needle">${needleGlyph({ bucket, stale })}</span>` +
    `<span class="hotspot-name" title="${esc(region.name)}">${esc(region.name)}${tags.length ? " " + tags.join(" ") : ""}</span>` +
    `<span class="hs-bar" aria-hidden="true"><span style="width:${pct}%"></span></span>` +
    `<span class="hotspot-gw num-tabular">${esc(value)}${unit ? `<span class="hs-unit"> ${esc(unit)}</span>` : ""}</span>` +
    `</li>`
  );
}

/** Rows the home page's "Largest this hour" list shows (C2 board: five). */
export const HOME_LIST_LIMIT = 5;

const QUALITY_WORD = { measured: "Measured", anchored: "Anchored", estimated: "Est." };

/**
 * One row of the home page's "Largest this hour" list (C2 redesign): rank, the
 * region's name linking to its page, a COUNTRY · FUEL · QUALITY tag, and the
 * value. The tag is the list's non-colour statement of what the globe draws
 * by brightness (WCAG 1.4.1): Measured, Anchored or Est., plus Stale for a
 * live feed more than 24 hours old.
 *
 * @param {{ rank?: number | null, region: { id: string, name: string, country?: string }, fuel: string,
 *   bucket: string, stale?: boolean, value: string, unit?: string, title?: string, extraClass?: string,
 *   base?: string }} row
 * @returns {string}
 */
export function homeRow({
  rank = null, region, fuel, bucket, stale = false, value, unit = "GW", title = "", extraClass = "", base = ".",
}) {
  const tag = [region.country, FUEL_LABEL[fuel] ?? fuel, QUALITY_WORD[bucket] ?? QUALITY_WORD.estimated]
    .concat(stale ? ["Stale"] : [])
    .filter(Boolean)
    .join(" · ");
  const cls = ["c2-item", `fuel-${fuel}`, extraClass].filter(Boolean).join(" ");
  return (
    `<li class="${cls}"${title ? ` title="${esc(title)}"` : ""}>` +
    `<span class="c2-rank num-tabular">${rank == null ? "" : String(rank).padStart(2, "0")}</span>` +
    `<a class="c2-name" href="${esc(base)}/region/${encodeURIComponent(region.id)}">${esc(region.name)}</a>` +
    `<span class="c2-tag">${esc(tag)}</span>` +
    `<span class="c2-value num-tabular">${esc(value)}${unit ? `<small> ${esc(unit)}</small>` : ""}</span>` +
    `</li>`
  );
}
