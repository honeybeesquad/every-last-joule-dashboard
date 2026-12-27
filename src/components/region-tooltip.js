import { regionGWAtHour, generationGWAtHour } from "../lib/calc.js";
import { showsWastePillar, wasteStatusOf } from "../lib/waste-status.js";
import { UNKNOWN_TIME, vintageYear } from "../lib/freshness.js";
import { getFuelColor, dominantFuel, fuelName, getRegionFuelColor } from "../lib/fuel.js";
import { escapeHtml } from "../lib/escape-html.js";
import { dockCard, hides, placeCard } from "../lib/card-position.js";
import { formatEnergy, powerFormat } from "../lib/format-energy.js";
import { atMostEvery } from "../lib/pacing.js";
import { setText } from "../lib/set-text.js";

// The card is built with innerHTML, and a feed's note can quote an upstream
// server's reply, so every value the card interpolates goes through text().
const text = (value) => escapeHtml(String(value ?? ""));

/**
 * Floating detail card anchored to a globe click. Shows region identity,
 * live-updating "now" GW, 24h peak, 30d TWh, fuel, source link, and a
 * 24-hour sparkline. For co-located multi-fuel groups (e.g. wind + solar
 * at the same site) a stacked area chart is drawn instead.
 *
 * API:
 *   const tooltip = mountRegionTooltip({ clock, regionData, getMode, regions, onHide });
 *   tooltip.show(regionOrGroup, { clientX, clientY });
 *   tooltip.hide();
 *
 * `regionOrGroup` is either a single Region object or an array of Regions
 * sharing the same lat/lon (stacked composite pillar).
 *
 * `onHide`, if given, runs whenever an open card closes, however it closes
 * (the × button, Escape, a click outside, or hide()), so the page can clear
 * the globe's selection ring with it.
 */
export function mountRegionTooltip({ clock, regionData, getMode, regions, onHide = () => {} }) {
  const el = document.createElement("div");
  el.className = "region-tooltip";
  el.hidden = true;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Region detail");
  document.body.appendChild(el);

  // currentGroup is always an array (1+ regions).
  let currentGroup = null;
  let clockSub = null;

  function fuelOf(region) {
    return dominantFuel(region, regionData[region.id]);
  }

  function colorFor(region) {
    return getRegionFuelColor(region, regionData[region.id]);
  }

  function fuelLabel(region) {
    return fuelName(region, dominantFuel(region, regionData[region.id]));
  }

  /**
   * Draw a stacked area chart for a group of regions. Each member gets its
   * own color band, stacked bottom-to-top in descending-average-GW order.
   */
  function drawStackedSparkline(canvas, group) {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext("2d");
    const w = rect.width;
    const h = rect.height;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    const pad = 2;
    const plotW = w - pad * 2;
    const plotH = h - pad * 2;

    // Build per-hour stacked totals for each member.
    const members = group.map((r) => ({
      region: r,
      profile: (regionData[r.id]?.profile ?? new Array(24).fill(0)),
      color: colorFor(r),
    }));

    // Compute combined profile for y-axis scaling.
    const combined = new Array(24).fill(0);
    for (const m of members) {
      for (let i = 0; i < 24; i++) combined[i] += (m.profile[i] ?? 0);
    }
    const maxG = Math.max(0.01, ...combined);

    // Draw bands from bottom up (sorted largest-first so the biggest fuel
    // is closest to the baseline — easier to compare).
    const avgGW = (p) => p.reduce((s, v) => s + v, 0) / p.length;
    const sorted = [...members].sort((a, b) => avgGW(b.profile) - avgGW(a.profile));

    // Stack: accumulate baselines per hour.
    const baseline = new Array(24).fill(0);
    for (const m of sorted) {
      const color = m.color;
      // Fill band.
      const fillGrad = ctx.createLinearGradient(0, pad, 0, h - pad);
      fillGrad.addColorStop(0, color + "cc");
      fillGrad.addColorStop(1, color + "44");
      ctx.fillStyle = fillGrad;
      ctx.beginPath();
      // Bottom edge (current baseline)
      for (let i = 0; i < 24; i++) {
        const x = pad + (i / 23) * plotW;
        const yBase = pad + plotH - (baseline[i] / maxG) * plotH;
        if (i === 0) ctx.moveTo(x, yBase);
        else ctx.lineTo(x, yBase);
      }
      // Top edge (baseline + this member)
      for (let i = 23; i >= 0; i--) {
        const x = pad + (i / 23) * plotW;
        const yTop = pad + plotH - ((baseline[i] + (m.profile[i] ?? 0)) / maxG) * plotH;
        ctx.lineTo(x, yTop);
      }
      ctx.closePath();
      ctx.fill();
      // Stroke along top edge.
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const x = pad + (i / 23) * plotW;
        const yTop = pad + plotH - ((baseline[i] + (m.profile[i] ?? 0)) / maxG) * plotH;
        if (i === 0) ctx.moveTo(x, yTop);
        else ctx.lineTo(x, yTop);
      }
      ctx.stroke();
      // Advance baseline.
      for (let i = 0; i < 24; i++) baseline[i] += (m.profile[i] ?? 0);
    }

    // Current-hour dot on top of the stack, coloured by the dominant
    // fuel band (sorted[0] is the largest band).
    const hourNow = ((clock.hour % 24) + 24) % 24;
    const cx = pad + (hourNow / 23) * plotW;
    const interpIdx = Math.floor(hourNow) % 24;
    const t = hourNow - Math.floor(hourNow);
    const interpGW = (combined[interpIdx] ?? 0) * (1 - t) + (combined[(interpIdx + 1) % 24] ?? 0) * t;
    const cy = pad + plotH - (interpGW / maxG) * plotH;
    ctx.fillStyle = sorted[0]?.color ?? getFuelColor("solar");
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSparkline(canvas, data) {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext("2d");
    const w = rect.width;
    const h = rect.height;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    const profile = data?.profile ?? [];
    if (!profile.length) { ctx.restore(); return; }
    const maxG = Math.max(0.01, ...profile);
    const pad = 2;
    const plotW = w - pad * 2;
    const plotH = h - pad * 2;
    const region = currentGroup?.[0];
    const color = region ? colorFor(region) : getFuelColor("hydro");
    // Fill
    const grad = ctx.createLinearGradient(0, pad, 0, h - pad);
    grad.addColorStop(0, color + "aa");
    grad.addColorStop(1, color + "22");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(pad, h - pad);
    for (let i = 0; i < 24; i++) {
      const x = pad + (i / 23) * plotW;
      const y = pad + plotH - (profile[i] / maxG) * plotH;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(pad + plotW, h - pad);
    ctx.closePath();
    ctx.fill();
    // Stroke
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const x = pad + (i / 23) * plotW;
      const y = pad + plotH - (profile[i] / maxG) * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // Current-hour dot, coloured by the region's own dominant fuel.
    const hourNow = ((clock.hour % 24) + 24) % 24;
    const cx = pad + (hourNow / 23) * plotW;
    const interpIdx = Math.floor(hourNow) % 24;
    const t = hourNow - Math.floor(hourNow);
    const interpGW = (profile[interpIdx] ?? 0) * (1 - t) + (profile[(interpIdx + 1) % 24] ?? 0) * t;
    const cy = pad + plotH - (interpGW / maxG) * plotH;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const wastePeakGW = (group) => sumOver(group, (d) => d.peakGW ?? 0);
  const generationPeakGW = (group) => sumOver(group, (d) => Math.max(0, ...(d.generationProfile ?? [])));

  /** The card's "now" figures, written out: waste and output at the clock's hour, summed over its regions. */
  const nowText = {
    waste: (group) =>
      powerFormat(wastePeakGW(group))(sumOver(group, (d) => regionGWAtHour(d, clock.hour, getMode?.() ?? "avg30d"))),
    generation: (group) => powerFormat(generationPeakGW(group))(sumOver(group, (d) => generationGWAtHour(d, clock.hour))),
  };

  function sumOver(group, figure) {
    return group.reduce((sum, r) => sum + (regionData[r.id] ? figure(regionData[r.id]) : 0), 0);
  }

  function updateLive() {
    if (!currentGroup) return;
    for (const cell of el.querySelectorAll("[data-now]")) {
      setText(cell, nowText[cell.dataset.now](currentGroup));
    }
    const canvas = el.querySelector("canvas.region-tooltip-sparkline");
    if (currentGroup.length > 1) {
      drawStackedSparkline(canvas, currentGroup);
    } else if (regionData[currentGroup[0].id]) {
      drawSparkline(canvas, regionData[currentGroup[0].id]);
    }
  }

  // A phone on its side: the stylesheet's low-window layout, by the same sizes.
  const isLowWindow = () => window.innerWidth >= 560 && window.innerHeight <= 500;

  // The card's own size is measured, not assumed: a long note makes it half as
  // tall again. The space it may use is the window, less the margins the
  // stylesheet keeps in scroll-margin (which carry the phone's notch and home
  // bar, readable only from CSS). In the explorer it stays clear of the play
  // bar where it fits above it, unless that would hide the pillar that was
  // tapped and going over the bar would not, as on a small phone.
  let lastAnchor = null;
  function positionAnchor(anchor) {
    lastAnchor = anchor ?? null;
    const style = getComputedStyle(el);
    const edge = (side) => Number.parseFloat(style[`scrollMargin${side}`]) || 8;
    const card = { width: el.offsetWidth, height: el.offsetHeight };
    const whole = {
      left: edge("Left"),
      top: edge("Top"),
      right: window.innerWidth - edge("Right"),
      bottom: window.innerHeight - edge("Bottom"),
    };
    const bar = document.querySelector(".is-exploring .explorer-bar")?.getBoundingClientRect();
    const fitsAboveBar = bar && bar.top - 8 - whole.top >= card.height;
    const area = fitsAboveBar ? { ...whole, bottom: Math.min(whole.bottom, bar.top - 8) } : whole;
    const point = anchor ? { x: anchor.clientX, y: anchor.clientY } : null;
    let at = bar && point && isLowWindow() ? dockCard(point, card, area) : placeCard(point, card, area);
    if (fitsAboveBar && point && hides(at, card, point)) {
      const overBar = placeCard(point, card, whole);
      if (!hides(overBar, card, point)) at = overBar;
    }
    el.style.left = `${Math.round(at.left)}px`;
    el.style.top = `${Math.round(at.top)}px`;
  }
  // A turned phone moves the window's edges, and can change the card's width a
  // moment later: keep the card inside through both.
  const placeAgain = () => { if (!el.hidden) positionAnchor(lastAnchor); };
  window.addEventListener("resize", placeAgain);
  if (typeof ResizeObserver === "function") new ResizeObserver(placeAgain).observe(el);

  // The clock ticks every frame; the card's figures and curve keep up at ten a second.
  const liveSoon = atMostEvery(100, updateLive);

  function wasteCaption(data) {
    if (wasteStatusOf(data) === "unpublished") {
      return `<div class="region-tooltip-note">No curtailment or spill figure collected. Missing ≠ zero.</div>`;
    }
    if (wasteStatusOf(data) === "measured-zero") {
      return `<div class="region-tooltip-note">Measured waste is zero in this window.</div>`;
    }
    return "";
  }

  /**
   * Output over the trailing 30 days. Where it is not collected, the output of
   * a year, or nothing. Zeros in its place are no finding.
   */
  function generationStats(group) {
    const genTWh = sumOver(group, (d) => d.generationTotalTWh ?? 0);
    if (genTWh > 0) {
      return `<div class="region-tooltip-stat"><span>Gen now</span><span class="num-tabular" data-now="generation">${nowText.generation(group)}</span></div>
          <div class="region-tooltip-stat" title="Output of the same plants over the trailing 30 days"><span>Gen 30d</span><span class="num-tabular">${formatEnergy(genTWh)}</span></div>`;
    }
    return group.filter((r) => regionData[r.id]?.annualGeneration).map((r) => {
      const { twh, year, partOfCountry, fuels = [r.kind] } = regionData[r.id].annualGeneration;
      const amount = twh < 1 ? `${(twh * 1000).toFixed(0)} GWh` : `${twh.toFixed(1)} TWh`;
      const power = new Intl.ListFormat("en-GB").format(fuels.map((kind) => fuelName({ kind }, kind)?.toLowerCase() ?? "renewable"));
      const title = `The ${partOfCountry ? "region" : "country"}'s output of ${power} power in ${year}`;
      return `<div class="region-tooltip-stat" title="${text(title)}"><span>Gen ${text(year)}</span><span class="num-tabular">${text(amount)}</span></div>`;
    }).join("");
  }

  /** Whether any region of the card has a waste figure, which may be zero. */
  const hasWaste = (group) => group.some((r) => showsWastePillar(regionData[r.id]));

  /** Whether a region has anything to show, a loss or an output. */
  const hasFigures = (data) =>
    showsWastePillar(data) || data?.generationTotalTWh > 0 || Boolean(data?.annualGeneration);

  function wasteStats(group) {
    if (!hasWaste(group)) return "";
    return `<div class="region-tooltip-stat"><span>Waste now</span><span class="num-tabular" data-now="waste">${nowText.waste(group)}</span></div>
          <div class="region-tooltip-stat"><span>24h peak</span><span class="num-tabular">${powerFormat(wastePeakGW(group))(wastePeakGW(group))}</span></div>
          <div class="region-tooltip-stat" title="Trailing 30-day cumulative waste energy"><span>30d waste</span><span class="num-tabular">${formatEnergy(sumOver(group, (d) => d.totalTWh ?? 0))}</span></div>`;
  }

  /** The waste curve. Without a waste figure there is none to draw: a flat line would read as zero. */
  const wasteCurve = (group) => hasWaste(group)
    ? `<canvas class="region-tooltip-sparkline" width="240" height="48" aria-label="24-hour curtailment profile"></canvas>`
    : "";

  function formatAge(iso) {
    if (!iso) return "unknown";
    const then = new Date(iso).getTime();
    if (!Number.isFinite(then)) return iso.slice(0, 10);
    const ageSec = Math.max(0, (Date.now() - then) / 1000);
    if (ageSec < 60) return `${Math.floor(ageSec)}s ago`;
    if (ageSec < 3600) return `${Math.floor(ageSec / 60)}m ago`;
    if (ageSec < 86400) return `${Math.floor(ageSec / 3600)}h ago`;
    return `${Math.floor(ageSec / 86400)}d ago`;
  }

  /** What a record's note adds to its row's description: many rows have the same text in both. */
  function newInNote(note, description) {
    if (description.startsWith(note)) return "";
    return note.startsWith(description) ? note.slice(description.length).replace(/^[\s.—-]+/, "") : note;
  }

  // Vintage label for non-live tiers. Prefers the YYYY-like prefix of
  // `lastUpdated` (e.g. "2024", "2024-Q1", or an ISO string) so the badge
  // tells the reader the data year without misrepresenting it as a fresh fetch.
  function vintageLabel(data) {
    return vintageYear(data?.lastUpdated);
  }

  // Tier-aware freshness badge.
  //   live / live-*-anchored → live/cached/degraded · Xs/m/h/d ago (real fetch state)
  //   anchored               → "anchored · YYYY" or "anchored baseload"  (T2)
  //   estimated              → "modeled · YYYY" or just "modeled"        (T3)
  // The figure of most T2/T3 regions is typed in, so "lastSuccessAt 2024-01-01"
  // is the data vintage — surfacing "861d ago" misleads the reader into
  // thinking the live feed is broken. Some have a live feed under it (output or
  // prices). When that fails, they say "degraded · Xs/m/h/d ago" like a live tier.
  // Without a waste figure nothing on the card is modeled, so the badge dates the
  // output instead. A failed feed still says so, whatever its tier.
  function freshnessBadge(region, data) {
    if (!region) return "";
    if (!data) return `<span class="region-tooltip-freshness-degraded">⚠ no data</span>`;
    const tier = region.tier;
    const isLiveTier = tier === "live" || tier === "live-domestic-anchored" || tier === "live-neighbour-anchored";
    const outputOnly = wasteStatusOf(data) === "unpublished";

    if (outputOnly && data.sourceStatus !== "degraded") {
      if (!(data.generationTotalTWh > 0)) return "";
      const newest = String(data.lastUpdated ?? "unknown date").slice(0, 10);
      return `<span class="region-tooltip-freshness-modeled" title="${text(`lastUpdated=${data.lastUpdated ?? "?"}`)}">◆ ${text(`output to ${newest}`)}</span>`;
    }

    if (!isLiveTier && !outputOnly && data.sourceStatus !== "degraded") {
      // T2-anchored or T3-estimated: render a non-misleading "modeled" badge.
      const kind = tier === "anchored" ? "anchored" : "modeled";
      const klass = `region-tooltip-freshness-${kind}`;
      const vintage = vintageLabel(data);
      const labelText = vintage
        ? `${kind} · ${vintage}`
        : kind;
      const titleAttr = `tier=${tier}; lastUpdated=${data.lastUpdated ?? "?"}`;
      return `<span class="${klass}" title="${text(titleAttr)}">◆ ${text(labelText)}</span>`;
    }

    const status = data.sourceStatus === "degraded"
      ? "degraded"
      : data.sourceStatus === "cached"
        ? "cached"
        : "live";
    const newest = data.lastSuccessAt ?? data.lastUpdated;
    const klass = `region-tooltip-freshness-${status}`;
    const icon = status === "live" ? "●" : "⚠";
    // A record that no fetch ever filled has no age to state.
    const label = newest === UNKNOWN_TIME ? status : `${status} · ${formatAge(newest)}`;
    const titleAttr = `sourceStatus=${status}; lastSuccessAt=${data.lastSuccessAt ?? "?"}; lastUpdated=${data.lastUpdated ?? "?"}`;
    return `<span class="${klass}" title="${text(titleAttr)}">${icon} ${text(label)}</span>`;
  }

  function show(regionOrGroup, anchor) {
    // Normalise to always-array.
    currentGroup = Array.isArray(regionOrGroup) ? regionOrGroup : [regionOrGroup];

    if (currentGroup.length > 1) {
      // Composite multi-fuel pillar: aggregate stats across all members.
      const [first] = currentGroup;
      const failed = currentGroup.find((r) => regionData[r.id]?.sourceStatus === "degraded");
      // The source line is that of a member with figures: a grid can have a row for
      // wind that only says that it has no wind farm. Without any figures, it is that
      // of the member whose feed failed, or whose file did not load.
      const shown = currentGroup.find((r) => hasFigures(regionData[r.id]))
        ?? failed
        ?? currentGroup.find((r) => !regionData[r.id])
        ?? first;
      // A failed feed shows, whichever member it is: the sums lack its part.
      const dated = failed ?? shown;
      // Build a legend row per fuel member.
      const fuelRows = currentGroup
        .map((r) => {
          const c = colorFor(r);
          const lbl = fuelLabel(r);
          return `<span class="region-tooltip-fuel-swatch" style="background:${c};"></span>${lbl}`;
        })
        .join(" · ");

      el.innerHTML = `
        <button class="region-tooltip-close" aria-label="Close">&times;</button>
        <div class="region-tooltip-header">
          <div class="region-tooltip-titles">
            <span class="region-tooltip-name">${text(first.name.replace(/ (Wind|Solar|Hydro)$/, ""))}</span>
            <span class="region-tooltip-country">${text(first.country)} · ${fuelRows}</span>
          </div>
        </div>
        <div class="region-tooltip-stats">
          ${wasteStats(currentGroup)}
          ${generationStats(currentGroup)}
        </div>
        ${wasteCurve(currentGroup)}
        ${wasteCaption(regionData[shown.id])}
        <div class="region-tooltip-footer">
          ${shown.sourceUrl ? `<a href="${text(shown.sourceUrl)}" target="_blank" rel="noopener noreferrer">${text(shown.source)}</a>` : `<span>${text(shown.source)}</span>`}
          ${freshnessBadge(dated, regionData[dated.id])}
        </div>
      `;
      el.dataset.fuel = fuelOf(first);
    } else {
      const region = currentGroup[0];
      const data = regionData[region.id];
      const sourceNote = newInNote(data?.sourceNote ?? "", region.source ?? "");
      const color = colorFor(region);
      const label = fuelLabel(region);
      const fuel = fuelOf(region);

      el.innerHTML = `
        <button class="region-tooltip-close" aria-label="Close">&times;</button>
        <div class="region-tooltip-header">
          <span class="dot" style="background:${color};box-shadow:0 0 10px ${color}66;"></span>
          <div class="region-tooltip-titles">
            <span class="region-tooltip-name">${text(region.name)}</span>
            <span class="region-tooltip-country">${text(region.country)} · ${label}</span>
          </div>
        </div>
        <div class="region-tooltip-stats">
          ${wasteStats(currentGroup)}
          ${generationStats(currentGroup)}
        </div>
        ${wasteCurve(currentGroup)}
        ${wasteCaption(data)}
        <div class="region-tooltip-footer">
          ${region.sourceUrl ? `<a href="${text(region.sourceUrl)}" target="_blank" rel="noopener noreferrer">${text(region.source)}</a>` : `<span>${text(region.source)}</span>`}
          ${freshnessBadge(region, data)}
        </div>
        ${sourceNote ? `<div class="region-tooltip-note" title="${text(sourceNote)}">${text(sourceNote.length > 110 ? `${sourceNote.slice(0, 108)}…` : sourceNote)}</div>` : ""}
      `;
      el.dataset.fuel = fuel;
    }

    el.hidden = false;
    positionAnchor(anchor);
    el.querySelector(".region-tooltip-close")?.addEventListener("click", hide, { once: true });
    requestAnimationFrame(() => updateLive());
    if (!clockSub) clockSub = clock.subscribe(liveSoon);
  }

  function hide() {
    const wasOpen = !el.hidden;
    currentGroup = null;
    el.hidden = true;
    if (clockSub) { clockSub(); clockSub = null; }
    liveSoon.cancel();
    if (wasOpen) onHide();
  }

  // Dismiss on Escape or click outside
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !el.hidden) hide();
  });
  document.addEventListener("pointerdown", (e) => {
    if (el.hidden) return;
    if (el.contains(e.target)) return;
    const canvas = document.getElementById("globe-canvas");
    // The globe canvas handles its own click-to-show; don't double-dismiss if
    // the user is clicking inside the canvas (that will trigger show() or
    // show(null) which replaces/clears current region separately).
    if (canvas && canvas.contains(e.target)) return;
    // The theme toggle should not dismiss the tooltip — instead the
    // themechange listener below re-paints the open tooltip with the new
    // theme's tokens, which is the spec's intended behaviour.
    if (e.target.closest && e.target.closest(".theme-toggle")) return;
    hide();
  }, true);

  function onThemeChange() {
    if (!el.hidden) updateLive();   // re-paints the sparkline with new fuel colour
  }
  window.addEventListener("themechange", onThemeChange);

  return { show, hide, element: el };
}
