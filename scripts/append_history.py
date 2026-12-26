#!/usr/bin/env python3
"""
Append the deployed dashboard's current region records to the rolling
Parquet history file.

Called by .github/workflows/history-append.yml after each successful data
refresh. Fetches the live dashboard's hashed data payloads (the same
traversal .github/workflows/health-check.yml already performs) and appends
one row per region record to data/historical/curtailment_history.parquet.

Why the deployed dashboard, not the committed corpus
------------------------------------------------------
Earlier versions of this script read every data/snapshots/last-good/*.json
file in the repo. That directory is a committed fallback corpus, refreshed
only when someone commits new snapshot JSON — it is NOT the live dashboard
output, which is rebuilt from real upstream fetches on every scheduled
Vercel deploy but never written back to the repo. Because
.github/workflows/data-refresh.yml only pings a Vercel deploy hook, the
committed corpus can go stale for weeks while production stays live. Reading
it here silently re-stamped stale data with a fresh build_timestamp on every
run: 854 builds between 2026-04-23 and 2026-08-19 produced only 35 distinct
global totals, with byte-identical figures for 139 consecutive builds
(2026-08-03 → 2026-08-19) and a separate 37-day flat stretch
(2026-06-25 → 2026-08-01). See docs/paper/every-last-joule-scientific-data-draft.md
§3.2 and dataset/SCHEMA.md for the full accounting.

Schema
------
build_timestamp     str     ISO-8601 UTC of this run (sortable)
region_id           str     matches RegionData.regionId
peak_gw             float32 current 30-day peak GW
total_twh_30d       float32 current 30-day curtailment TWh
source_status       str     "live" | "cached" | "degraded" | null
last_updated        str     calibration date (YYYY, YYYY-Q#, or ISO)
last_success_at     str     ISO-8601 UTC of last successful snapshot refresh
confidence_tier     str     "T1a-live-tso" | "T1b-live-domestic-anchored" |
                            "T1c-live-neighbour-anchored" |
                            "T2-annual-calibrated" | "T3-modelled" |
                            "T4-structural-gap" | null
                            (see src/lib/uncertainty.ts + docs/methodology/uncertainty.md)
uncertainty_low_gw  float32 lower bound on peak_gw (GW). Clamped to 0.
uncertainty_high_gw float32 upper bound on peak_gw (GW). Always ≥ peak_gw.
capture_source      str     "committed-snapshot" | "deployed-build" | null.
                            "committed-snapshot" marks every row written by
                            the pre-cutover version of this script (all
                            209,400 rows through 2026-08-19, backfilled by
                            scripts/backfill_capture_source.py). "deployed-build"
                            marks every row this version writes.
waste_status        str     "measured" | "measured-zero" | "unpublished" | null.
                            "unpublished": nobody publishes the loss, and the
                            row's zeros are no finding. Null where the loader
                            does not say, and in rows older than the column.
profile_h00..h23    float32 24 hourly average GW values (UTC)

Historical rows written before the S2 uncertainty sprint (2026-04-24) will
have null values in the three uncertainty columns; pyarrow's
`concat_tables(promote_options="default")` fills them automatically when
the older partition is read back without the new schema.
"""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

try:
    import pyarrow as pa
    import pyarrow.parquet as pq
except ImportError:
    print("ERROR: pyarrow not installed. Run: pip install pyarrow", file=sys.stderr)
    sys.exit(1)

sys.path.insert(0, str(Path(__file__).resolve().parent / "lib"))
from region_bands import load_region_fractions  # noqa: E402

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
REPO_ROOT = Path(__file__).parent.parent
HISTORY_FILE = REPO_ROOT / "data" / "historical" / "curtailment_history.parquet"

# Non-region payloads to skip if a deployed record ever carries one of these
# ids (defensive parity with the old filename-based skip list; in practice
# the "anchor" and "cbeci" payloads do not shape-match is_region_record and
# are already excluded by region_records() below).
SKIP_IDS = {"cbeci", "anchor"}

# ---------------------------------------------------------------------------
# Deployed-dashboard fetch
# ---------------------------------------------------------------------------
# Base URL of the deployed dashboard. Overridable so tests and manual runs
# can point at a preview deployment or a local server instead of prod.
DEFAULT_DASHBOARD_URL = "https://everylastjoule.com"

# Matches hashed asset paths like "data/caiso-wind.9c1a2b3d.json" embedded in
# the dashboard's built HTML — the same regex health-check.yml uses.
_MANIFEST_RE = re.compile(r"data/[a-z0-9-]+\.[a-f0-9]+\.json")

# ---------------------------------------------------------------------------
# CRITICAL GUARD — do not relax without re-reading the incident this fixes.
# ---------------------------------------------------------------------------
# A fetch that returns too little must abort loudly, not fall back to the
# committed data/snapshots/last-good/ corpus. That silent fallback is
# exactly what produced 854 builds of phantom history (see module docstring
# and docs/paper/every-last-joule-scientific-data-draft.md §3.2): the old
# script never noticed the corpus had frozen because "some rows" always
# looked like a successful run.
#
# Thresholds are set well below the real, currently-observed numbers so a
# partial degradation (a broken build, a CDN hiccup, a truncated manifest)
# trips the guard long before the count could plausibly be mistaken for a
# healthy run:
#   - MIN_MANIFEST_FILES = 100   (observed 137 hashed data/*.json paths in
#     the deployed HTML on 2026-08-19; the build has never been this thin)
#   - MIN_REGION_RECORDS = 400   (observed 447 raw region records across
#     those 137 payloads on 2026-08-19, but only 446 DISTINCT regionIds —
#     "jordan" is served by both data/jordan.<hash>.json and
#     data/statics.<hash>.json, so a naive count double-writes it every
#     build. fetch_deployed_regions() de-duplicates on regionId using an
#     explicit freshness rule — see _choose_winner() — and logs the
#     collision to stderr BEFORE this guard ever sees the count. That
#     ordering is load-bearing: this guard must always count
#     de-duplicated records, so it can never be satisfied by duplicates
#     padding the total. 446 distinct still clears 400 comfortably,
#     against 461 canonical entries in src/lib/regions.ts — some regions
#     share multi-region payload files, and a handful of per-plant
#     sub-records add to the count)
MIN_MANIFEST_FILES = 100
MIN_REGION_RECORDS = 400


class DeployedFetchError(RuntimeError):
    """Raised when the deployed-dashboard fetch fails or looks incomplete.

    main() catches this, prints the reason, and exits non-zero WITHOUT
    writing to HISTORY_FILE — see the CRITICAL GUARD comment above.
    """


def _http_get(url: str, timeout: int = 30) -> bytes:
    """Thin wrapper around urllib so tests can monkeypatch a single seam."""
    with urllib.request.urlopen(url, timeout=timeout) as resp:  # noqa: S310
        return resp.read()


def is_region_record(value: object) -> bool:
    """A payload (or a value inside a dict-of-regions payload) is a region
    record if it has a string regionId and a list profile. Mirrors
    .github/workflows/health-check.yml::is_region_record.
    """
    return (
        isinstance(value, dict)
        and isinstance(value.get("regionId"), str)
        and isinstance(value.get("profile"), list)
    )


def region_records(payload: object) -> list[dict]:
    """Extract every region record from a fetched JSON payload.

    A payload is either a single region record, or a dict mapping ids to
    region records (the six multi-region loaders: aemo, brazil-ne, entsoe,
    ercot, ercot-native, norway — plus per-plant payloads such as
    aemo-per-plant). Mirrors
    .github/workflows/health-check.yml::region_records.
    """
    if is_region_record(payload):
        return [payload]
    if isinstance(payload, dict):
        return [v for v in payload.values() if is_region_record(v)]
    return []


def fetch_manifest_paths(base_url: str) -> list[str]:
    """GET the dashboard root and extract the hashed data/*.json asset
    paths referenced by the current build.
    """
    cb = int(datetime.now(timezone.utc).timestamp())
    index_url = f"{base_url}/?cb={cb}"
    try:
        html = _http_get(index_url).decode("utf-8", errors="replace")
    except (urllib.error.URLError, OSError, TimeoutError) as exc:
        raise DeployedFetchError(
            f"failed to fetch dashboard index at {index_url}: {exc}"
        ) from exc
    return sorted(set(_MANIFEST_RE.findall(html)))


def _profile_length(record: dict) -> int | str:
    """Length of a record's profile for logging; "n/a" if it isn't a list."""
    profile = record.get("profile")
    return len(profile) if isinstance(profile, list) else "n/a"


def _has_valid_profile(record: dict) -> bool:
    """A region record is only usable if its profile is exactly 24 hourly
    points. is_region_record() only requires a list (any length, including
    empty), and _make_row() zero-fills missing hours — so a loader that
    ever emits `profile: []` would otherwise land 24 zeros in the archive,
    stamped "deployed-build" with a current timestamp, indistinguishable
    from a genuine measured zero. That is the fresh-stamped-zeros failure
    mode STATUS.md documents for WACM. Restores the check the old
    (committed-snapshot) build_rows used to make.
    """
    profile = record.get("profile")
    return isinstance(profile, list) and len(profile) == 24


def _parse_iso8601(value: object) -> datetime | None:
    """Best-effort ISO-8601 parse. Returns None for missing/unparseable
    values rather than raising, since these come from live dashboard JSON
    a future loader change could shape unexpectedly. Naive timestamps are
    treated as UTC (every timestamp this codebase emits is UTC).
    """
    if not isinstance(value, str) or not value.strip():
        return None
    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def _source_status_rank(record: dict) -> int:
    """Higher is better: 2 for "live", 1 for any other non-empty
    sourceStatus, 0 for missing/falsy. Used as tie-break rule 2 in
    _choose_winner.
    """
    status = record.get("sourceStatus")
    if not status:
        return 0
    return 2 if status == "live" else 1


def _choose_winner(
    incumbent: dict,
    incumbent_path: str,
    candidate: dict,
    candidate_path: str,
) -> tuple[dict, str, str]:
    """Decide which of two same-regionId records to keep when a region is
    served by more than one deployed payload in the same build.

    Alphabetical path order carries no information about which record is
    fresher or more trustworthy — an earlier version of this function used
    "last path wins", which for the real "jordan" collision kept the STALE
    data/statics.<hash>.json placeholder (sourceStatus missing,
    lastSuccessAt 2025-01-01, peakGW 0.2159) over the live
    data/jordan.<hash>.json record the actual loader wrote that day
    (sourceStatus "live", lastSuccessAt today, peakGW 0.0661) — purely
    because "statics" sorts after "jordan". Same failure shape as PR #622
    (Colombia): a reachable-but-stale record parses perfectly, so nothing
    flags it unless freshness is checked explicitly. See STATUS.md's "a
    partially-working upstream is worse than a dead one, because the
    failure path never runs."

    Rules, in order:
    1. Prefer the record with the more recent lastSuccessAt — but only
       when BOTH sides parse to a timestamp AND those timestamps differ.
       A single stale-but-parseable timestamp is not proof of freshness
       on its own; if either side is missing/unparseable, or they're
       equal, fall through to rule 2.
    2. Prefer the record that carries a sourceStatus at all, and "live"
       over any other status (see _source_status_rank).
    3. If still tied, keep the incumbent (first record seen) and say so.

    Returns (winning_record, winning_path, reason) — reason is a short
    human-readable string for the collision log line.
    """
    inc_ts = _parse_iso8601(incumbent.get("lastSuccessAt"))
    cand_ts = _parse_iso8601(candidate.get("lastSuccessAt"))

    if inc_ts is not None and cand_ts is not None and inc_ts != cand_ts:
        if cand_ts > inc_ts:
            return (
                candidate,
                candidate_path,
                f"fresher lastSuccessAt ({cand_ts.isoformat()} > {inc_ts.isoformat()})",
            )
        return (
            incumbent,
            incumbent_path,
            f"fresher lastSuccessAt ({inc_ts.isoformat()} > {cand_ts.isoformat()})",
        )

    inc_rank = _source_status_rank(incumbent)
    cand_rank = _source_status_rank(candidate)
    if inc_rank != cand_rank:
        if cand_rank > inc_rank:
            return (
                candidate,
                candidate_path,
                f"lastSuccessAt tied/unparseable on one or both sides; "
                f"sourceStatus {candidate.get('sourceStatus')!r} outranks "
                f"{incumbent.get('sourceStatus')!r}",
            )
        return (
            incumbent,
            incumbent_path,
            f"lastSuccessAt tied/unparseable on one or both sides; "
            f"sourceStatus {incumbent.get('sourceStatus')!r} outranks "
            f"{candidate.get('sourceStatus')!r}",
        )

    return (
        incumbent,
        incumbent_path,
        "lastSuccessAt and sourceStatus both tied/unparseable; keeping the "
        "first-seen record",
    )


def fetch_deployed_regions(base_url: str) -> tuple[list[str], list[tuple[str, dict]]]:
    """Fetch every region record currently served by the deployed dashboard.

    Returns (manifest_paths, [(region_id, record), ...]). The returned
    records are already filtered and de-duplicated:

    - Records whose profile is not exactly 24 points are skipped (see
      _has_valid_profile) and logged to stderr with the region id and the
      length seen.
    - Records are de-duplicated on regionId using an explicit freshness
      rule (see _choose_winner), NOT payload path order. Some regions are
      served by more than one payload file in the same build — e.g.
      "jordan" appears in both data/jordan.<hash>.json and
      data/statics.<hash>.json — and without de-duplication every such
      region writes two rows per build, breaking the "one row per region
      per build" contract documented in dataset/SCHEMA.md. Every
      collision is logged to stderr naming the region id, both payload
      paths, both lastSuccessAt values, which record won, and why — so a
      future duplicate is auditable rather than a silent coin-flip.

    This filtering happens here, before the caller (build_rows) applies
    the MIN_MANIFEST_FILES / MIN_REGION_RECORDS size guard, so that guard
    always counts usable, de-duplicated records — it can never be
    satisfied by duplicate or malformed rows padding the total.
    """
    paths = fetch_manifest_paths(base_url)

    kept: dict[str, dict] = {}       # region_id -> record actually kept
    kept_at: dict[str, str] = {}     # region_id -> path that supplied it

    for path in paths:
        file_url = f"{base_url}/_file/{path}"
        try:
            payload = json.loads(_http_get(file_url).decode("utf-8"))
        except Exception as exc:  # noqa: BLE001 — one bad file shouldn't abort the run
            print(f"  warn: failed to fetch {path}: {exc}", file=sys.stderr)
            continue
        for record in region_records(payload):
            region_id = record["regionId"]

            if not _has_valid_profile(record):
                print(
                    f"  warn: skipping region {region_id!r}: profile has "
                    f"{_profile_length(record)} points, expected 24 "
                    f"({path})",
                    file=sys.stderr,
                )
                continue

            if region_id in kept:
                winner, winner_path, reason = _choose_winner(
                    kept[region_id], kept_at[region_id], record, path
                )
                print(
                    f"  warn: duplicate regionId {region_id!r}: "
                    f"{kept_at[region_id]} "
                    f"(lastSuccessAt={kept[region_id].get('lastSuccessAt')!r}, "
                    f"sourceStatus={kept[region_id].get('sourceStatus')!r}) "
                    f"vs {path} "
                    f"(lastSuccessAt={record.get('lastSuccessAt')!r}, "
                    f"sourceStatus={record.get('sourceStatus')!r}); "
                    f"keeping {winner_path} — {reason}",
                    file=sys.stderr,
                )
                kept[region_id] = winner
                kept_at[region_id] = winner_path
            else:
                kept[region_id] = record
                kept_at[region_id] = path

    records = [(region_id, record) for region_id, record in kept.items()]
    return paths, records


# ---------------------------------------------------------------------------
# Uncertainty tier derivation (mirrors src/lib/uncertainty.ts::deriveTier)
# ---------------------------------------------------------------------------
# Keep this in lock-step with the TypeScript module. The tests in
# tests/uncertainty.test.ts anchor the TS side; this Python side is audited by
# eye against that file whenever either changes.
#
# Fraction ± applied to peakGW when an observed std is unavailable.
TIER_DEFAULT_FRACTION: dict[str, float] = {
    "T1-live-TSO":          0.15,
    "T1a-live-tso":         0.15,
    "T1b-live-domestic-anchored": 0.50,
    "T1c-live-neighbour-anchored": 0.355,
    "T2-annual-calibrated": 0.20,
    "T3-modelled":          0.40,
    "T4-structural-gap":    0.00,
}

REGION_TIER_TO_CONFIDENCE_TIER: dict[str, str] = {
    "live": "T1a-live-tso",
    "live-domestic-anchored": "T1b-live-domestic-anchored",
    "live-neighbour-anchored": "T1c-live-neighbour-anchored",
    "anchored": "T2-annual-calibrated",
    "estimated": "T3-modelled",
}

REGIONS_TS = REPO_ROOT / "src" / "lib" / "regions.ts"
# Pattern matches rows like:
#   { id: "caiso-wind", name: "California Wind", ... tier: "live", ... }
#   { id: "netherlands-wind", ... tier: "live-domestic-anchored", ... }
_REGION_ROW_RE = re.compile(
    r'id:\s*"(?P<id>[a-z0-9-]+)".*?tier:\s*"(?P<tier>live|live-domestic-anchored|live-neighbour-anchored|anchored|estimated)"',
    re.DOTALL,
)


def _load_regions_manifest() -> dict[str, str]:
    """Parse regions.ts and return {region_id: tier}.

    The file is curated by hand but the shape is stable — one Region literal
    per line for 95% of entries. The regex is forgiving enough that it
    survives line-wrapping and field reordering.
    """
    if not REGIONS_TS.exists():
        return {}
    text = REGIONS_TS.read_text()
    out: dict[str, str] = {}
    for m in _REGION_ROW_RE.finditer(text):
        out[m.group("id")] = m.group("tier")
    return out


_REGIONS_CACHE: dict[str, str] | None = None


def region_tier(region_id: str) -> str | None:
    """Look up a region's canonical tier from src/lib/types.ts::RegionTier."""
    global _REGIONS_CACHE
    if _REGIONS_CACHE is None:
        _REGIONS_CACHE = _load_regions_manifest()
    return _REGIONS_CACHE.get(region_id)


def derive_fallback_uncertainty(
    region_id: str, peak_gw: float
) -> tuple[str | None, float | None, float | None]:
    """When a snapshot predates per-loader applyUncertainty wiring, fall back
    to the bounds of its tier in the regions.ts manifest, or to the row's own
    fraction where uncertainty.ts gives it one.

    live                       → T1a-live-tso (±15% fallback).
    live-domestic-anchored     → T1b-live-domestic-anchored (±50%).
    live-neighbour-anchored    → T1c-live-neighbour-anchored (±35.5%).
    anchored                   → T2-annual-calibrated (±20%).
    estimated                  → T3-modelled (±40%).
    """
    tier_key = region_tier(region_id)
    if tier_key is None or not peak_gw or peak_gw <= 0:
        return None, None, None
    tier = REGION_TIER_TO_CONFIDENCE_TIER.get(tier_key)
    if tier is None:
        return None, None, None
    frac = load_region_fractions().get(region_id, TIER_DEFAULT_FRACTION[tier])
    delta = frac * peak_gw
    low = max(0.0, peak_gw - delta)
    high = max(peak_gw, peak_gw + delta)
    return tier, low, high

# ---------------------------------------------------------------------------
# Schema
# ---------------------------------------------------------------------------
HOUR_FIELDS = [pa.field(f"profile_h{h:02d}", pa.float32()) for h in range(24)]
SCHEMA = pa.schema([
    pa.field("build_timestamp",      pa.string()),
    pa.field("region_id",            pa.string()),
    pa.field("peak_gw",              pa.float32()),
    pa.field("total_twh_30d",        pa.float32()),
    pa.field("source_status",        pa.string()),
    pa.field("last_updated",         pa.string()),
    pa.field("last_success_at",      pa.string()),
    pa.field("confidence_tier",      pa.string()),
    pa.field("uncertainty_low_gw",   pa.float32()),
    pa.field("uncertainty_high_gw",  pa.float32()),
    pa.field("capture_source",       pa.string()),
    pa.field("waste_status",         pa.string()),
] + HOUR_FIELDS)

# Stamped on every row this version of the script writes. See the
# capture_source description in the module docstring and
# scripts/backfill_capture_source.py, which stamped "committed-snapshot" on
# every row written by the pre-cutover version.
CAPTURE_SOURCE_DEPLOYED = "deployed-build"


def build_rows(now: datetime, base_url: str) -> list[dict]:
    """Fetch the deployed dashboard's current region records and turn them
    into Parquet rows. Raises DeployedFetchError (writing nothing) if the
    fetch fails outright or the guard thresholds are not met — see the
    CRITICAL GUARD comment above MIN_MANIFEST_FILES.
    """
    rows: list[dict] = []
    ts = now.strftime("%Y-%m-%dT%H:%M:%SZ")

    paths, records = fetch_deployed_regions(base_url)

    print(
        f"Fetched {len(paths)} manifest files, {len(records)} distinct "
        f"region records (de-duplicated, 24-point profiles only) from "
        f"{base_url}",
        file=sys.stderr,
    )

    if len(paths) < MIN_MANIFEST_FILES or len(records) < MIN_REGION_RECORDS:
        raise DeployedFetchError(
            f"deployed dashboard fetch looks incomplete "
            f"({len(paths)} manifest files, {len(records)} region records; "
            f"require >= {MIN_MANIFEST_FILES} files and >= {MIN_REGION_RECORDS} "
            f"records). Refusing to fall back to the committed "
            f"data/snapshots/last-good/ corpus — that silent fallback is "
            f"exactly what produced 854 builds of phantom history. Writing "
            f"nothing."
        )

    for region_id, data in records:
        if region_id in SKIP_IDS:
            continue
        rows.append(_make_row(ts, region_id, data))

    return rows


def _make_row(ts: str, region_id: str, data: dict) -> dict:
    profile: list = data.get("profile", [])
    # S2 uncertainty fields: loaders that have been wired through
    # src/lib/uncertainty.ts::applyUncertainty emit confidenceTier +
    # uncertaintyLowGW + uncertaintyHighGW. Statics carry these since the
    # initial S2 sprint; live loaders are enriched at dashboard-build time
    # (src/index.md). For snapshots predating a given loader's S2 cutover,
    # the three fields are missing from the JSON, so we emit null (None)
    # and document the provenance gap. See docs/methodology/uncertainty.md.
    tier = data.get("confidenceTier")
    unc_low = data.get("uncertaintyLowGW")
    unc_high = data.get("uncertaintyHighGW")
    # Fallback when the snapshot JSON predates S2 wiring for this loader.
    # derive_fallback_uncertainty uses the regions.ts manifest to assign a
    # conservative tier + default ±% envelope so historical rows are not
    # null-starved.
    if tier is None:
        peak_gw_val = float(data.get("peakGW") or 0)
        tier_fb, low_fb, high_fb = derive_fallback_uncertainty(
            str(region_id), peak_gw_val
        )
        tier = tier_fb
        unc_low = low_fb
        unc_high = high_fb
    row: dict = {
        "build_timestamp":      ts,
        "region_id":            str(region_id),
        "peak_gw":              float(data.get("peakGW") or 0),
        "total_twh_30d":        float(data.get("totalTWh") or 0),
        "source_status":        str(data.get("sourceStatus") or ""),
        "last_updated":         str(data.get("lastUpdated") or ""),
        "last_success_at":      str(data.get("lastSuccessAt") or ""),
        "confidence_tier":      str(tier) if tier is not None else None,
        "uncertainty_low_gw":   float(unc_low) if unc_low is not None else None,
        "uncertainty_high_gw":  float(unc_high) if unc_high is not None else None,
        "capture_source":       CAPTURE_SOURCE_DEPLOYED,
        "waste_status":         data.get("wasteStatus"),
    }
    for h in range(24):
        row[f"profile_h{h:02d}"] = float(profile[h]) if h < len(profile) else 0.0
    return row


# ---------------------------------------------------------------------------
# DEPLOYMENT FRESHNESS — the second half of the CRITICAL GUARD.
# ---------------------------------------------------------------------------
# The size guard stops a thin fetch. It cannot see a deployment that stopped
# rebuilding: from 2026-09-24 to 27 production served one build (04:42 UTC,
# 24 Sep) and this script appended it 19 times, each under a new
# build_timestamp. Between 2026-09-11 and 27, 75 of 92 captures re-stamped a
# deployment already in the archive: the phantom-history failure the module
# docstring describes, reached through the deployed site instead of the
# committed corpus. So:
#   - a deployment whose live regions' median lastSuccessAt is more than
#     STALE_AFTER_HOURS old fails the run (exit 1) and writes nothing;
#   - a deployment identical to the last capture (same live regions, same
#     lastSuccessAt) writes nothing and exits 0: there is nothing new to add.
# Keep STALE_AFTER_HOURS in lock-step with DEPLOY_STALE_AFTER_HOURS in
# src/lib/freshness.ts, and FUTURE_TOLERANCE with FUTURE_TOLERANCE_HOURS in
# scripts/lib/deploy-freshness.ts.
STALE_AFTER_HOURS = 26
FUTURE_TOLERANCE = timedelta(hours=1)


def _live_success_times(rows: list[dict], now: datetime) -> list[datetime]:
    """lastSuccessAt of every live row, leaving out stamps in the future (a
    loader bug, never evidence of freshness)."""
    times = []
    for row in rows:
        if row.get("source_status") != "live":
            continue
        t = _parse_iso8601(row.get("last_success_at"))
        if t is not None and t <= now + FUTURE_TOLERANCE:
            times.append(t)
    return sorted(times)


def assert_deployment_fresh(rows: list[dict], now: datetime) -> None:
    """Raise DeployedFetchError unless the deployed build is recent."""
    times = _live_success_times(rows, now)
    if not times:
        raise DeployedFetchError(
            "no live region in the deployed build carries a readable "
            "lastSuccessAt, so its age is unknown. Writing nothing."
        )
    median = times[(len(times) - 1) // 2]
    age_hours = (now - median).total_seconds() / 3600
    if age_hours > STALE_AFTER_HOURS:
        raise DeployedFetchError(
            f"the deployed build is stale: its live regions' median "
            f"lastSuccessAt is {median.isoformat()}, {age_hours:.0f} h ago "
            f"(limit {STALE_AFTER_HOURS} h). Production has not rebuilt; "
            f"appending would re-stamp old data as a new capture. Writing "
            f"nothing. See .github/workflows/deploy-freshness.yml."
        )


def _live_signature(rows: list[dict]) -> frozenset[tuple[str, str]]:
    return frozenset(
        (str(r.get("region_id")), str(r.get("last_success_at")))
        for r in rows
        if r.get("source_status") == "live"
    )


def same_deployment_as_last_capture(existing: pa.Table, rows: list[dict]) -> bool:
    """True when `rows` are the build the archive's latest deployed-build
    capture already recorded. Every build restamps its live regions'
    lastSuccessAt, so an identical live signature means the same build."""
    needed = {"build_timestamp", "region_id", "source_status", "last_success_at", "capture_source"}
    if not needed <= set(existing.schema.names):
        return False
    deployed = [
        r for r in existing.select(sorted(needed)).to_pylist()
        if r["capture_source"] == CAPTURE_SOURCE_DEPLOYED
    ]
    if not deployed:
        return False
    latest = max(r["build_timestamp"] for r in deployed)
    previous = _live_signature([r for r in deployed if r["build_timestamp"] == latest])
    current = _live_signature(rows)
    return bool(current) and current == previous


def main() -> None:
    now = datetime.now(timezone.utc).replace(microsecond=0)
    base_url = os.environ.get("ELJ_DASHBOARD_URL", DEFAULT_DASHBOARD_URL).rstrip("/")
    print(f"Building snapshot rows for {now.isoformat()} from {base_url} …")

    try:
        rows = build_rows(now, base_url)
        assert_deployment_fresh(rows, now)
    except DeployedFetchError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)

    if not rows:
        # Unreachable in practice given the guard above, but fail loudly
        # rather than silently no-op if it ever is.
        print("ERROR: no region rows produced from a fetch that passed the "
              "size guard — this should not happen. Writing nothing.",
              file=sys.stderr)
        sys.exit(1)

    new_table = pa.Table.from_pylist(rows, schema=SCHEMA)

    HISTORY_FILE.parent.mkdir(parents=True, exist_ok=True)

    if HISTORY_FILE.exists():
        # Read the existing parquet WITHOUT enforcing the new schema, so
        # older partitions (missing confidence_tier / uncertainty_* /
        # capture_source) load successfully. promote_options="default"
        # fills in the missing columns with null on concatenation — this is
        # how the pre-existing rows without capture_source or waste_status get
        # promoted rather than requiring every historical partition to be
        # rewritten again.
        existing = pq.read_table(HISTORY_FILE)
        if same_deployment_as_last_capture(existing, rows):
            print(
                "The deployed build is the one the last capture recorded "
                "(same live regions, same lastSuccessAt). Appending it again "
                "would re-stamp unchanged data as a new capture. Writing nothing."
            )
            return
        if "capture_source" not in existing.schema.names:
            print(
                "  note: existing history file predates the capture_source "
                "column; promoting it to null for those rows "
                "(run scripts/backfill_capture_source.py to stamp them "
                "'committed-snapshot' explicitly instead of leaving null).",
                file=sys.stderr,
            )
        combined = pa.concat_tables(
            [existing, new_table],
            promote_options="default",
        )
    else:
        combined = new_table

    pq.write_table(combined, HISTORY_FILE, compression="snappy")

    n_new = len(new_table)
    n_total = len(combined)
    unique_builds = combined.column("build_timestamp").unique().to_pylist()
    print(
        f"Appended {n_new} region rows at {now.isoformat()}.\n"
        f"Total rows: {n_total} across {len(unique_builds)} build snapshots."
    )


if __name__ == "__main__":
    main()
