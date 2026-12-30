#!/usr/bin/env bash
# bangalore-nldc-push.sh — cron on the Bangalore droplet (elj-india-relay).
# Fetches Grid-India NLDC REMC daily VRE PDFs from an Indian IP, parses MU,
# and pushes CSVs to every-last-joule-data-relay, with the text of each report.
#
# Install:  /opt/elj-india-relay/push.sh (docs/ops/bangalore-nldc-relay.md)
# Crontab:  0 2 * * *  /opt/elj-india-relay/push.sh >> /opt/elj-india-relay/push.log 2>&1
#
# The Grid-India CDN TLS-resets from NZ/GitHub/Vercel. This host is BLR1.

set -euo pipefail

ROOT="/opt/elj-india-relay"
SCRIPT="$ROOT/scripts/fetch-nldc-remc-vre.py"
PDF_DIR="$ROOT/pdfs"
REPO_DIR="$ROOT/data-relay-repo"
DEPLOY_KEY="$ROOT/.ssh/elj-relay-deploy"
REPO_URL="git@github.com:honeybeesquad/every-last-joule-data-relay.git"
GJ_CSV="$ROOT/data/historical/india-gujarat-nldc-curtailed-daily.csv"
LONG_CSV="$ROOT/data/historical/india-nldc-remc-vre-daily.csv"
LOG_TAG="[elj-nldc $(date -u +%Y-%m-%dT%H:%M:%SZ)]"

echo "$LOG_TAG starting"

if [[ ! -x "$SCRIPT" && ! -f "$SCRIPT" ]]; then
  echo "$LOG_TAG ERROR: missing $SCRIPT" >&2
  exit 1
fi
if [[ ! -f "$DEPLOY_KEY" ]]; then
  echo "$LOG_TAG ERROR: missing deploy key $DEPLOY_KEY" >&2
  exit 1
fi
if ! command -v pdftotext >/dev/null 2>&1; then
  echo "$LOG_TAG ERROR: pdftotext (poppler-utils) is required" >&2
  exit 1
fi

mkdir -p "$PDF_DIR" "$ROOT/data/historical"

echo "$LOG_TAG fetch+parse"
PYTHONUNBUFFERED=1 python3 "$SCRIPT" --fetch --pdf-dir "$PDF_DIR"

if [[ ! -f "$GJ_CSV" ]]; then
  echo "$LOG_TAG ERROR: parser did not write $GJ_CSV" >&2
  exit 1
fi

export GIT_SSH_COMMAND="ssh -i $DEPLOY_KEY -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
if [[ ! -d "$REPO_DIR/.git" ]]; then
  echo "$LOG_TAG cloning relay repo"
  git clone "$REPO_URL" "$REPO_DIR"
fi

cd "$REPO_DIR"
# Start from what is on GitHub. What an earlier run could not push is made again below, from the PDFs.
git rebase --abort 2>/dev/null || true
git fetch origin main
git reset --hard -q origin/main

cp "$GJ_CSV" "$REPO_DIR/india-gujarat-nldc-curtailed-daily.csv"
cp "$LONG_CSV" "$REPO_DIR/india-nldc-remc-vre-daily.csv"

# The text of every report, one gzip file each. The parser here reads only the
# first table. With the text in the relay repo, the others can be read elsewhere,
# and a change to the parser needs no change on this host.
TEXT_DIR="$REPO_DIR/india-nldc-remc-text"
mkdir -p "$TEXT_DIR"
TMP_TEXT="$(mktemp)"
trap 'rm -f "$TMP_TEXT" "$TMP_TEXT.gz"' EXIT
NEW_TEXTS=0
for pdf in "$PDF_DIR"/*.pdf; do
  [[ -e "$pdf" ]] || continue
  text="$TEXT_DIR/$(basename "$pdf" .pdf).txt.gz"
  [[ -s "$text" ]] && continue
  if pdftotext -layout "$pdf" "$TMP_TEXT" 2>/dev/null && [[ -s "$TMP_TEXT" ]]; then
    # Moved into place when whole: a file that is there is not written again.
    gzip -9nc "$TMP_TEXT" > "$TMP_TEXT.gz" && mv "$TMP_TEXT.gz" "$text"
    NEW_TEXTS=$((NEW_TEXTS + 1))
  else
    echo "$LOG_TAG WARN: no text in $(basename "$pdf")" >&2
  fi
done
echo "$LOG_TAG $NEW_TEXTS new report texts"

git add india-gujarat-nldc-curtailed-daily.csv india-nldc-remc-vre-daily.csv india-nldc-remc-text
if git diff --cached --quiet; then
  echo "$LOG_TAG relay repo already up to date"
else
  ROWS=$(wc -l < "$REPO_DIR/india-gujarat-nldc-curtailed-daily.csv" | tr -d ' ')
  git config user.name "Bangalore NLDC cron"
  git config user.email "bot@everylastjoule.com"
  git commit -q -m "data(india-nldc): daily REMC VRE push ($ROWS Gujarat rows, $NEW_TEXTS new report texts)"
  # Other hosts push here too.
  git push origin main || { git pull --rebase origin main && git push origin main; }
  echo "$LOG_TAG pushed to relay repo ($ROWS Gujarat rows)"
fi

echo "$LOG_TAG done"
