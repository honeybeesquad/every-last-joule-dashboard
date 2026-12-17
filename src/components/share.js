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

const SHARE_ICON =
  `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" ` +
  `stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="M7 8l5-5 5 5"/>` +
  `<path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>`;

/** "09:00", from a fractional UTC hour. */
export function hhmm(hour) {
  const h = ((hour % 24) + 24) % 24;
  return `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;
}

/**
 * The words each panel shares. Figures arrive already formatted as the page
 * shows them, so the shared text never disagrees with the screen.
 *
 * @param {"coverage" | "now" | "largest"} kind
 * @param {{ pct?: string, gw?: string, hour?: number, mode?: string,
 *   rows?: Array<{ name: string, value: string }> }} figures
 */
export function shareText(kind, { pct = "", gw = "", hour = 0, mode = "avg30d", rows = [] } = {}) {
  const at = `${hhmm(hour)} UTC`;
  const window = mode === "last24h" ? "over the last 24 hours" : "on the 30-day average for that hour";
  switch (kind) {
    case "coverage":
      return `${pct} of the Bitcoin network could run on renewable energy that grids wasted on an average day.`;
    case "now":
      return `${gw} GW of renewable electricity turned away at ${at}, ${window}.`;
    case "largest":
      return rows.length
        ? `Largest curtailment at ${at}: ${rows.slice(0, 3).map((r) => `${r.name} ${r.value} GW`).join(", ")}.`
        : `Renewable curtailment by region at ${at}.`;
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

/** "every-last-joule-252pct-2026-12-16-0900utc.png" */
export function imageFilename({ pct, date, hour }) {
  const n = String(pct).replace(/[^0-9.]/g, "") || "0";
  const d = date.toISOString().slice(0, 10);
  return `every-last-joule-${n}pct-${d}-${hhmm(hour).replace(":", "")}utc.png`;
}

/**
 * The day a figure belongs to, for the image's stamp and file name. A 30-day
 * average is stamped with the day it was saved. In the last-24-hours window
 * an hour later than the current one is yesterday's.
 */
export function figureDate(now, hour, mode = "avg30d") {
  if (mode !== "last24h") return now;
  const nowHour = now.getUTCHours() + now.getUTCMinutes() / 60;
  return hour > nowHour ? new Date(now.getTime() - 86_400_000) : now;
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

  button.addEventListener("click", onClick);
  menu.addEventListener("click", onMenu);
  document.addEventListener("keydown", onKey);
  document.addEventListener("pointerdown", onPointer);
  return () => {
    button.removeEventListener("click", onClick);
    menu.removeEventListener("click", onMenu);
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
