#!/bin/bash
# Colombia daily vertimientos fetcher (abed edition).
#
# Fetches XM's system-wide VertEner (spilled hydro energy) per day, appends to
# the relay repo's colombia-vertimientos-daily.csv, and pushes. The dashboard's
# colombia-relay-pull.yml then copies that file into the dashboard repo.
#
# Ported from Britta's ~/code/elj-relay/fetchers/colombia.sh on 2026-08-19 when
# the Colombia jobs were migrated to abed. Differences from the Britta original:
#
#   * GNU date instead of BSD date (-d instead of -v).
#   * wg-quick at /usr/bin (NOPASSWD in sudoers) instead of Homebrew's.
#   * BACKFILLS every missing day between the CSV's last row and yesterday,
#     instead of fetching only yesterday. Britta's version silently lost any day
#     it failed on; the 2026-07-27 tunnel outage cost 21 days that way.
#   * Writes straight into the relay repo checkout and pushes, rather than
#     staging in a separate data dir first.
#   * RE-ASKS for the zero days of the last RECHECK_DAYS rows (2026-12-24). XM
#     lists only the days that had spill, so a day it has not published yet
#     looks dry, and a dry day was never fetched again.
#
# Egress: needs the elj-co WireGuard tunnel. That tunnel is a NordVPN NordLynx
# key extraction and dies whenever Nord rotates it - see
# docs/ops/abed-capture-service.md "Credential rotation" for the symptoms and
# the refresh recipe.
set -u

RELAY_REPO="$HOME/elj-relay/data-relay-repo"
CSV="$RELAY_REPO/colombia-vertimientos-daily.csv"
LOG="$HOME/elj-relay/colombia-$(date +%Y-%m).log"
DEPLOY_KEY="$HOME/.ssh/elj-relay-deploy"
MAX_BACKFILL_DAYS=60
RECHECK_DAYS="${RECHECK_DAYS:-14}"
FALLBACK_IPS="190.90.250.249 191.97.49.119 179.1.12.119 179.1.5.120"

mkdir -p "$(dirname "$LOG")"
log() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*" >> "$LOG"; }
# shellcheck source=relay-git.sh
. "$(dirname "$0")/relay-git.sh"

cleanup() { sudo /usr/bin/wg-quick down elj-co >/dev/null 2>&1 || true; }
trap cleanup EXIT

log "=== vertimientos fetch starting ==="
sudo /usr/bin/wg-quick up elj-co >/dev/null 2>&1
sleep 3

# Resolve XM, falling back to the known rotating IP set.
IP=$(dig @8.8.8.8 +short +time=3 +tries=1 A servapibi.xm.com.co 2>/dev/null | grep -E '^[0-9]' | head -1)
for cand in $FALLBACK_IPS; do [ -n "${IP:-}" ] && break; IP=$cand; done
if [ -z "${IP:-}" ]; then log "ERROR: could not resolve servapibi.xm.com.co"; exit 1; fi
log "resolved servapibi -> $IP"

# Sync the checkout first - another writer may have moved the branch. On
# 2026-08-19 Britta's legacy relay-push.sh clobbered 21 freshly-pushed rows
# because both hosts wrote this file; Britta no longer touches it, but sync
# anyway so LAST is computed against the remote truth, not a stale checkout.
# relay_sync also recovers a clone left mid-rebase (see relay-git.sh).
relay_sync || { log "ERROR: could not put the relay clone back on main"; exit 1; }

[ -f "$CSV" ] || echo "date,gwh,fetched_at_utc,note" > "$CSV"

# One day's spill in GWh, or nothing when XM refuses the request (-f: an HTTP
# error must not read as a dry day) or the answer is not JSON.
fetch_gwh() {
  curl -sf -X POST -H "Content-Type: application/json" --max-time 60 \
    --resolve "servapibi.xm.com.co:443:$IP" \
    -d "{\"MetricId\":\"VertEner\",\"StartDate\":\"$1\",\"EndDate\":\"$1\",\"Entity\":\"Sistema\"}" \
    "https://servapibi.xm.com.co/daily" | python3 -c "
import json, sys
try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(1)
total = 0.0
for it in data.get('Items', []):
    for ent in it.get('DailyEntities', []):
        v = ent.get('Value')
        if v is not None:
            total += float(v)
print(f'{total / 1_000_000.0:.4f}')
" 2>/dev/null
}

RECHECK=$(tail -n "$RECHECK_DAYS" "$CSV" | awk -F, '$2 ~ /^0(\.0*)?$/ { print $1 }')

LAST=$(tail -1 "$CSV" | cut -d, -f1)
case "$LAST" in
  ????-??-??) START=$(date -d "$LAST +1 day" +%F) ;;
  *)          START=$(TZ=America/Bogota date -d "yesterday" +%F) ;;
esac
END=$(TZ=America/Bogota date -d "yesterday" +%F)
log "csv ends $LAST; fetching $START..$END"

APPENDED=0
DAY="$START"
GUARD=0
while [ "$(date -d "$DAY" +%s)" -le "$(date -d "$END" +%s)" ]; do
  GUARD=$((GUARD + 1))
  if [ "$GUARD" -gt "$MAX_BACKFILL_DAYS" ]; then
    log "WARN: hit MAX_BACKFILL_DAYS=$MAX_BACKFILL_DAYS, stopping early at $DAY"
    break
  fi

  if grep -q "^$DAY," "$CSV" 2>/dev/null; then
    log "$DAY already present, skipping"
    DAY=$(date -d "$DAY +1 day" +%F); continue
  fi

  GWH=$(fetch_gwh "$DAY")
  if [ -z "$GWH" ]; then
    log "ERROR: no usable answer for $DAY - stopping (tunnel or XM problem)"
    break
  fi

  echo "$DAY,$GWH,$(date -u +%Y-%m-%dT%H:%M:%SZ),live" >> "$CSV"
  log "APPENDED $DAY,$GWH"
  APPENDED=$((APPENDED + 1))
  DAY=$(date -d "$DAY +1 day" +%F)
done

if [ "$APPENDED" -eq 0 ]; then
  log "nothing new to append"
fi

CORRECTED=0
for DAY in $RECHECK; do
  GWH=$(fetch_gwh "$DAY")
  if [ -z "$GWH" ]; then
    log "WARN: no usable answer when re-asking for $DAY - leaving the rest"
    break
  fi
  [ "$GWH" = "0.0000" ] && continue
  sed -i "s/^$DAY,.*/$DAY,$GWH,$(date -u +%Y-%m-%dT%H:%M:%SZ),live/" "$CSV"
  log "CORRECTED $DAY,0 -> $GWH"
  CORRECTED=$((CORRECTED + 1))
done

# Push even with nothing appended: an earlier failed push may have left commits.
if relay_commit_push "data: Colombia vertimientos push $(date -u +%F) - $APPENDED row(s), $CORRECTED corrected, through $END" \
     colombia-vertimientos-daily.csv; then
  echo "OK: $APPENDED new row(s), $CORRECTED corrected, through $END"
else
  exit 1
fi
