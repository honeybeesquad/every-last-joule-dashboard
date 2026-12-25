import { needleGlyph } from "./needle-glyph.js";
import { fuelName } from "../lib/fuel.js";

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
 * @param {{ rank?: number | null, region: { id: string, name: string, country?: string, kind?: string }, fuel: string,
 *   bucket: string, stale?: boolean, value: string, unit?: string, title?: string, extraClass?: string,
 *   base?: string }} row
 * @returns {string}
 */
export function homeRow({
  rank = null, region, fuel, bucket, stale = false, value, unit = "GW", title = "", extraClass = "", base = ".",
}) {
  const tag = [region.country, fuelName(region, fuel) ?? fuel, QUALITY_WORD[bucket] ?? QUALITY_WORD.estimated]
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

/**
 * What a home row shows besides its value and title: a change here rebuilds the list.
 * @param {{ rank?: number | null, region: { id: string }, fuel: string, bucket: string,
 *   stale?: boolean, unit?: string, extraClass?: string }} row
 * @returns {string}
 */
export function homeRowKey({ rank = null, region, fuel, bucket, stale = false, unit = "GW", extraClass = "" }) {
  return [rank ?? "", region.id, fuel, bucket, stale ? "stale" : "", unit, extraClass].join("|");
}

/**
 * Put rows into the home list, rebuilding it only when the rows themselves
 * change: who, in what order, how tagged. The page updates it many times a
 * second while the clock plays, and a rebuild each time would replace the
 * region link under the pointer or the keyboard focus, so a click or Enter
 * would never land. Otherwise each value and title is updated in place.
 *
 * A rebuild waits while a pointer is pressed in the list (the next update
 * catches up), and puts the focus back on the same region's link, or on the
 * link in the same place if that region has left the list.
 *
 * @param {HTMLElement} listEl
 * @param {Array<{ head: string } | Parameters<typeof homeRow>[0]>} items
 *   a section heading, or the same object homeRow() takes
 * @returns {boolean} true when the list was rebuilt
 */
export function updateHomeList(listEl, items) {
  const keyOf = (item) => ("head" in item ? `head|${item.head}` : homeRowKey(item));
  const shape = items.map(keyOf).join("\n");
  if (listEl.dataset.shape !== shape) {
    if (listEl.dataset.pressed === "true") return false;
    const active = listEl.ownerDocument.activeElement;
    const hadFocus = Boolean(active && listEl.contains(active));
    const focusedHref = hadFocus ? active.getAttribute("href") : null;
    const focusedAt = hadFocus ? [...listEl.querySelectorAll("a[href]")].indexOf(active) : -1;
    listEl.innerHTML = items
      .map((item) => ("head" in item ? `<li class="c2-item-head">${esc(item.head)}</li>` : homeRow(item)))
      .join("");
    listEl.dataset.shape = shape;
    if (hadFocus) {
      const links = [...listEl.querySelectorAll("a[href]")];
      const same = links.find((a) => a.getAttribute("href") === focusedHref);
      (same ?? links[Math.min(Math.max(focusedAt, 0), links.length - 1)])?.focus();
    }
    return true;
  }
  items.forEach((item, i) => {
    if ("head" in item) return;
    const li = listEl.children[i];
    const valueEl = li?.querySelector(".c2-value");
    if (!valueEl) return;
    let text = valueEl.firstChild;
    if (!text || text.nodeType !== 3) {
      text = listEl.ownerDocument.createTextNode("");
      valueEl.prepend(text);
    }
    if (text.nodeValue !== item.value) text.nodeValue = item.value;
    const title = item.title ?? "";
    if ((li.getAttribute("title") ?? "") !== title) {
      if (title) li.setAttribute("title", title);
      else li.removeAttribute("title");
    }
  });
  return false;
}

/**
 * Hold rebuilds while a pointer is pressed in the list, so the press and
 * release of a click land on the same link (see updateHomeList()).
 * @returns {() => void} cleanup
 */
export function holdListWhilePressed(listEl) {
  const win = listEl.ownerDocument.defaultView;
  // Only the main button follows a link. A browser can drop the pointerup
  // after a context menu or a drag, so those release the hold too.
  const press = (event) => { if ((event.button ?? 0) === 0) listEl.dataset.pressed = "true"; };
  const release = () => { delete listEl.dataset.pressed; };
  const releasing = ["pointerup", "pointercancel", "contextmenu", "dragstart", "blur"];
  listEl.addEventListener("pointerdown", press);
  for (const type of releasing) win.addEventListener(type, release, true);
  return () => {
    listEl.removeEventListener("pointerdown", press);
    for (const type of releasing) win.removeEventListener(type, release, true);
  };
}
