/**
 * Share this and Save image on the C2 home page (C2 redesign, PR 2; see
 * docs/superpowers/plans/2026-12-17-c2-redesign.md and docs/design/c2/).
 *
 * Share this opens the phone's share sheet where there is one (a touch
 * screen with navigator.share). Elsewhere it opens a small menu under the
 * button: copy the link, post on X, share on LinkedIn. Each button shares its
 * own panel's figure and a link to that panel.
 *
 * Save image draws the 1080×1350 post image (src/components/share-image.js)
 * and hands it to the share sheet where the browser can share files, so it
 * can go straight into X or Instagram; otherwise it downloads the PNG.
 *
 * The text builders and URL helpers are pure, and tested in tests/share.test.ts.
 */

import { windowWords } from "../lib/window-words.js";

const SHARE_ICON =
  `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" ` +
  `stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="M7 8l5-5 5 5"/>` +
  `<path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>`;

/** Room for words in a post on X: 280 characters, less a space and the link, which counts as 23. */
const POST_CHARS = 280 - 24;

/** "09:00", from a fractional UTC hour. */
export function hhmm(hour) {
  const h = ((hour % 24) + 24) % 24;
  return `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;
}

/**
 * The words each panel shares. Figures arrive already formatted as the page
 * shows them, so the shared text never disagrees with the screen, and it
 * carries the page's own caveats: the hour, the time window, and which rows
 * are estimates or come from a stale feed.
 *
 * @param {"coverage" | "now" | "largest"} kind
 * @param {{ pct?: string, gw?: string, hour?: number, mode?: string, rankedByShare?: number,
 *   rows?: Array<{ name: string, value: string, estimated?: boolean, stale?: boolean }> }} figures
 *   `rows` are the list's own, in its order, with their units. When the list
 *   ranks by share of generation, a 30-day figure that no hour changes,
 *   `rankedByShare` is how many regions it ranks: far fewer than publish both
 *   figures, so the sentence says out of how many.
 */
export function shareText(kind, { pct = "", gw = "", hour = 0, mode = "avg30d", rows = [], rankedByShare = 0 } = {}) {
  const at = `${hhmm(hour)} UTC`;
  const words = windowWords(mode);
  switch (kind) {
    case "coverage":
      return `${pct} ${words.leadAt(at)}`;
    case "now":
      return `At ${at}: ${gw} GW ${words.now}`;
    case "largest": {
      if (!rows.length) return `Renewable curtailment by region at ${at}.`;
      const lead = rankedByShare
        ? `Largest curtailment as a share of generation over the last 30 days, ${
          rankedByShare === 1 ? "in the one region" : `among the ${rankedByShare} regions`} Every Last Joule can measure it for`
        : `Largest curtailment at ${at}, ${words.by}`;
      const top = rows.slice(0, 3).map((r) => {
        const tags = [r.estimated && "est.", r.stale && "stale"].filter(Boolean).join(", ");
        return `${r.name} ${r.value}${tags && ` (${tags})`}`;
      });
      // Three rows, or as many as fit a post beside its link.
      const text = () => `${lead}: ${top.join(", ")}.`;
      while (top.length > 1 && text().length > POST_CHARS) top.pop();
      return text();
    }
    default:
      return "";
  }
}

/** The page's own address with a panel's anchor, without any query string. */
export function shareUrl(location, anchor = "") {
  const base = `${location.origin}${location.pathname}`;
  return anchor ? `${base}#${anchor}` : base;
}

/** Post-on-X and share-on-LinkedIn links. LinkedIn takes the URL only. */
export function intentLinks({ text, url }) {
  return {
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
  };
}

/** "every-last-joule-252pct-0900utc-saved-2026-12-16.png": the hour it shows, and the day it was saved as its stamp has it. */
export function imageFilename({ pct, date, hour }) {
  const n = String(pct).replace(/[^0-9.]/g, "") || "0";
  const d = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((v) => String(v).padStart(2, "0")).join("-");
  return `every-last-joule-${n}pct-${hhmm(hour).replace(":", "")}utc-saved-${d}.png`;
}

/**
 * Take a visitor who followed a shared link (/#now, /#largest) to its panel.
 * The browser looks for the anchor as the page opens, before the page's script
 * has drawn the panels, finds nothing and stays at the top. Call this once they
 * are drawn. Returns the panel, or null.
 */
export function openSharedPanel(hash = window.location.hash, doc = document) {
  const panel = hash.length > 1 ? doc.getElementById(hash.slice(1)) : null;
  panel?.scrollIntoView();
  return panel;
}

/** The visitor closed the share sheet: not a failure. */
const closedSheet = (error) => error?.name === "AbortError";

/** A touch screen with a share sheet: phones and tablets, not desktops. */
export function hasShareSheet(nav = navigator, win = window) {
  return typeof nav.share === "function" && Boolean(win.matchMedia?.("(pointer: coarse)")?.matches);
}

let menuCount = 0;

/**
 * Wire one Share this button. `payload()` returns { title, text, url } at
 * the moment of the click, so the share carries the hour on screen.
 *
 * @param {HTMLButtonElement} button
 * @param {{ payload: () => { title: string, text: string, url: string } }} opts
 * @returns {() => void} cleanup
 */
export function mountShare(button, { payload }) {
  const wrap = button.parentElement;
  const id = `c2-share-menu-${++menuCount}`;
  const menu = document.createElement("div");
  menu.className = "c2-share-menu";
  menu.id = id;
  menu.hidden = true;
  menu.innerHTML =
    `<button type="button" data-act="copy">Copy link</button>` +
    `<a data-act="x" target="_blank" rel="noopener">Post on X</a>` +
    `<a data-act="linkedin" target="_blank" rel="noopener">Share on LinkedIn</a>` +
    `<p class="c2-share-status" role="status"></p>`;
  wrap.append(menu);
  button.setAttribute("aria-controls", id);
  button.setAttribute("aria-expanded", "false");
  const status = menu.querySelector(".c2-share-status");

  const isOpen = () => !menu.hidden;
  const close = ({ focus = false } = {}) => {
    if (!isOpen()) return;
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
    if (focus) button.focus();
  };
  const open = () => {
    const p = payload();
    const links = intentLinks(p);
    menu.querySelector('[data-act="x"]').href = links.x;
    menu.querySelector('[data-act="linkedin"]').href = links.linkedin;
    status.textContent = "";
    menu.hidden = false;
    button.setAttribute("aria-expanded", "true");
    menu.querySelector("button, a")?.focus();
  };

  const onClick = async () => {
    if (hasShareSheet()) {
      try {
        await navigator.share(payload());
        return;
      } catch (error) {
        if (closedSheet(error)) return;
        // The browser refused the sheet: offer the menu instead.
      }
    }
    if (isOpen()) close();
    else open();
  };
  const onMenu = async (event) => {
    const act = event.target.closest("[data-act]")?.dataset.act;
    if (act === "copy") {
      const { url } = payload();
      try {
        await navigator.clipboard.writeText(url);
        status.textContent = "Link copied.";
      } catch {
        status.textContent = `Couldn't copy here. The link: ${url}`;
      }
    } else if (act === "x" || act === "linkedin") {
      close();
    }
  };
  const onKey = (event) => { if (event.key === "Escape" && isOpen()) close({ focus: true }); };
  const onPointer = (event) => { if (isOpen() && !wrap.contains(event.target)) close(); };
  // Tab past the last item, or back past the button, closes it too. With no
  // next element the window itself lost focus, and the menu can stay.
  const onFocusOut = (event) => { if (event.relatedTarget && !wrap.contains(event.relatedTarget)) close(); };

  button.addEventListener("click", onClick);
  menu.addEventListener("click", onMenu);
  wrap.addEventListener("focusout", onFocusOut);
  document.addEventListener("keydown", onKey);
  document.addEventListener("pointerdown", onPointer);
  return () => {
    button.removeEventListener("click", onClick);
    menu.removeEventListener("click", onMenu);
    wrap.removeEventListener("focusout", onFocusOut);
    document.removeEventListener("keydown", onKey);
    document.removeEventListener("pointerdown", onPointer);
    menu.remove();
  };
}

/** The share button markup: an icon, and words that phones hide visually. */
export function shareButtonHTML({ kind, tone }) {
  return (
    `<span class="c2-share">` +
    `<button type="button" class="c2-btn c2-share-btn c2-share-btn--${tone}" data-share="${kind}">` +
    `${SHARE_ICON}<span class="c2-share-words">Share this</span></button>` +
    `</span>`
  );
}

/**
 * Wire Save image: `compose()` resolves to { canvas, filename, title, text }.
 * Shares the PNG as a file where the browser can (most phones), else
 * downloads it.
 */
export function mountSaveImage(button, { compose }) {
  const label = button.textContent;
  const onClick = async () => {
    button.disabled = true;
    button.textContent = "Making image…";
    let failed = false;
    try {
      const { canvas, filename, title, text } = await compose();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("toBlob returned nothing");
      const file = typeof File === "function" ? new File([blob], filename, { type: "image/png" }) : null;
      if (file && hasShareSheet() && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title, text });
          return;
        } catch (error) {
          if (closedSheet(error)) return;
          // Refused, as iOS can be once drawing has used up the tap: download instead.
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      failed = true;
      console.error("[save-image]", error);
    } finally {
      button.disabled = false;
      button.textContent = failed ? "Couldn't make the image" : label;
      if (failed) setTimeout(() => { button.textContent = label; }, 2500);
    }
  };
  button.addEventListener("click", onClick);
  return () => button.removeEventListener("click", onClick);
}
