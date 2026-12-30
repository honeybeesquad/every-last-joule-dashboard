#!/bin/bash
# India's daily output sheets (CEA) on Britta: fetch the days that are missing,
# add them to the 19 india-*-gen-daily.csv files of the relay repo, and push.
# colombia-relay-pull.yml then takes them into the dashboard repo.
#
# Installed at ~/code/elj-relay/india-cea/run.sh, started each morning by the
# LaunchAgent com.everylastjoule.india-cea. Setup: docs/ops/britta-relay-setup.md.
set -uo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

HERE="$HOME/code/elj-relay/india-cea"
REPO="$HOME/code/elj-relay/data-relay-repo"   # $HERE/data/historical is a link to it
export GIT_SSH_COMMAND="ssh -i $HOME/.ssh/elj-relay-deploy -o StrictHostKeyChecking=accept-new"

log() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"; }
fail() { log "ERROR: $*"; exit 1; }
relay_git() { git -C "$REPO" -c user.name="Britta cron" -c user.email="bot@everylastjoule.com" "$@"; }

log "=== India CEA daily fetch ==="
relay_git pull -q --rebase --autostash origin main || { relay_git rebase --abort 2>/dev/null; fail "pull failed"; }

# From the last day on record, or two weeks back if that is earlier: a sheet can come late,
# and Britta can have been off. The Python script only asks for the days that a file lacks.
LAST=$(tail -n 1 "$REPO/india-rajasthan-gen-daily.csv" | cut -d, -f1)
case "$LAST" in ????-??-??) ;; *) fail "no last day in the Rajasthan file" ;; esac
RECENT=$(date -v-14d +%F)
START=$LAST; [[ "$RECENT" < "$START" ]] && START=$RECENT
END=$(date -v-1d +%F)

python3 "$HERE/scripts/bootstrap-india-gen-re.py" --start "$START" --end "$END" --workers 2 || fail "fetch failed"

relay_git add -- ':(glob)india-*-gen-daily.csv' || fail "git add failed"
if ! relay_git diff --cached --quiet; then
  NEW=$(tail -n 1 "$REPO/india-rajasthan-gen-daily.csv" | cut -d, -f1)
  relay_git commit -q -m "data(india): CEA output sheets to $NEW" || fail "commit failed"
fi
# Also when nothing is new: an earlier push may have failed.
if [ "$(relay_git rev-list --count origin/main..HEAD)" -eq 0 ]; then log "nothing new"; exit 0; fi
if ! relay_git push -q origin HEAD:main; then
  relay_git pull -q --rebase origin main && relay_git push -q origin HEAD:main || { relay_git rebase --abort 2>/dev/null; fail "push failed, the commit waits for tomorrow"; }
fi
log "pushed: $(relay_git log -1 --format=%s)"
