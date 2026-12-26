/**
 * The 1080×1350 post image behind Save image (C2 redesign, PR 2; board:
 * docs/design/c2/post-home.jpg). A night panel with the date it was saved, the
 * share of the Bitcoin network, the sentence with its hour, and the globe as
 * it is on screen, over a gold band with the GW figure and the site's address.
 * The board stamps the hour beside the date; together they read as a moment,
 * and the clock on the page is often hours ahead of the real one.
 *
 * Drawn in the browser from what the page already shows: the figures come in
 * as the page formats them, and the globe is the live canvas, so the image
 * matches the screen at the moment of the click.
 */

/** Greedy word wrap: the lines of `text` that fit `maxWidth` by `measure`. */
export function wrapLines(text, maxWidth, measure) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Sets letter spacing where the canvas supports it (Chrome 99+, Safari 17+); a no-op elsewhere. */
function spacing(ctx, px) {
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${px}px`;
}

/**
 * Draws the site's still mark from the header's inline SVG, with the colours
 * the page resolved for it (or all in `fallback` when `monochrome`), centred
 * at (cx, cy). Without the SVG it draws the disc alone.
 */
function drawMark(ctx, svg, cx, cy, size, fallback, monochrome = false) {
  const s = size / 1000;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  if (svg) {
    for (const group of svg.querySelectorAll(":scope > g")) {
      const style = getComputedStyle(group);
      ctx.fillStyle = !monochrome && style.fill && style.fill !== "none" ? style.fill : fallback;
      ctx.globalAlpha = monochrome ? 1 : Number(style.opacity) || 1;
      for (const bar of group.querySelectorAll(":scope > g")) {
        const angle = Number((bar.getAttribute("transform") || "").match(/rotate\(([-\d.]+)/)?.[1] ?? 0);
        const h = Number(bar.querySelector("rect")?.getAttribute("height") ?? 0);
        ctx.save();
        ctx.rotate((angle * Math.PI) / 180);
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-8, -200 - h, 16, h, 8);
        else ctx.rect(-8, -200 - h, 16, h);
        ctx.fill();
        ctx.restore();
      }
    }
    const disc = svg.querySelector("circle");
    ctx.globalAlpha = 1;
    ctx.fillStyle = disc && !monochrome ? getComputedStyle(disc).fill : fallback;
  } else {
    ctx.fillStyle = fallback;
  }
  ctx.beginPath();
  ctx.arc(0, 0, 150, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * @param {{ pct: string, stamp: string, lead: string, gw: string, gwWords: string,
 *   globe?: HTMLCanvasElement | null, mark?: SVGElement | null }} figures
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function composePost({ pct, stamp, lead, gw, gwWords, globe = null, mark = null }) {
  const W = 1080, H = 1350, BAND = 320, X = 64;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const css = getComputedStyle(document.documentElement);
  const token = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  const night = token("--c2-night", "#0a0f1c");
  const gold = token("--c2-gold", "#ffd05a");
  const cream = token("--c2-cream", "#fff8e0");
  const display = token("--font-display", '"Schibsted Grotesk", system-ui, sans-serif');
  const mono = token("--font-mono", '"IBM Plex Mono", ui-monospace, monospace');
  const fonts = Promise.all([
    document.fonts?.load(`900 300px ${display}`),
    document.fonts?.load(`800 46px ${display}`),
    document.fonts?.load(`500 20px ${mono}`),
  ]).catch(() => {});

  // The globe before anything is waited for: it moves on with the clock.
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, W, H);

  // As on screen, in the lower half of the night panel.
  if (globe && globe.width && globe.height) {
    const size = 600;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H - BAND);
    ctx.clip();
    ctx.drawImage(globe, (W - size) / 2, H - BAND - size + 50, size, size);
    ctx.restore();
  }

  await fonts;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  ctx.fillStyle = cream;
  ctx.font = `500 20px ${mono}`;
  spacing(ctx, 1.6);
  ctx.fillText(stamp.toUpperCase(), X, 88);
  drawMark(ctx, mark, W - X - 26, 81, 52, gold);

  ctx.fillStyle = gold;
  ctx.font = `900 300px ${display}`;
  spacing(ctx, -19.5);
  ctx.fillText(pct, X - 8, 352);

  ctx.fillStyle = cream;
  ctx.font = `800 46px ${display}`;
  spacing(ctx, -0.9);
  wrapLines(lead, W - X * 2 - 60, (t) => ctx.measureText(t).width)
    .forEach((line, i) => ctx.fillText(line, X, 420 + i * 50));

  // The gold band.
  const top = H - BAND;
  ctx.fillStyle = gold;
  ctx.fillRect(0, top, W, BAND);
  ctx.fillStyle = night;
  ctx.font = `900 150px ${display}`;
  spacing(ctx, -9);
  const base = top + 158;
  ctx.fillText(gw, X - 4, base);
  const numW = ctx.measureText(gw).width;
  ctx.font = `900 54px ${display}`;
  spacing(ctx, -1);
  ctx.fillText("GW", X - 4 + numW + 8, base);
  const unitW = ctx.measureText("GW").width;
  const textX = X + numW + unitW + 44;
  spacing(ctx, -0.3);
  // Four lines fit beside the figure. The latest-day window's words are the
  // longer ones, so their type steps down until they do.
  let size = 32, lines;
  for (; ; size -= 2) {
    ctx.font = `800 ${size}px ${display}`;
    lines = wrapLines(gwWords, W - X - textX, (t) => ctx.measureText(t).width);
    if (lines.length <= 4 || size <= 20) break;
  }
  const step = Math.round(size * 1.16);
  lines.forEach((line, i) => ctx.fillText(line, textX, base - 6 - (lines.length - 1 - i) * step));

  // The site's address and the caveat.
  const foot = H - 42;
  drawMark(ctx, mark, X + 18, foot - 10, 36, night, true);
  ctx.font = `900 28px ${display}`;
  spacing(ctx, -0.5);
  ctx.fillText("everylastjoule.com", X + 48, foot);
  ctx.font = `700 19px ${display}`;
  spacing(ctx, 0);
  ctx.textAlign = "right";
  ctx.fillText("Lower bound: regions without a figure count as zero.", W - X, foot);
  ctx.textAlign = "left";
  return canvas;
}
