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

FILES=':(glob)india-*-gen-daily.csv'

log() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"; }
fail() { log "ERROR: $*"; exit 1; }
relay_git() { git -C "$REPO" -c user.name="Britta cron" -c user.email="bot@everylastjoule.com" "$@"; }

log "=== India CEA daily fetch ==="
# Rows that a broken-off run left uncommitted are fetched again, so drop them: put back
# over a newer file, they could leave conflict marks in it.
relay_git checkout -q HEAD -- "$FILES" || fail "could not clean the India files"
relay_git pull -q --rebase --autostash origin main || { relay_git rebase --abort 2>/dev/null; fail "pull failed"; }

# From 60 days back, or from the last day on record if that is earlier: a sheet can come late
# or fail once, and Britta can have been off. The Python script asks only for days that a file lacks.
last_day() { tail -n 1 "$REPO/india-rajasthan-gen-daily.csv" | cut -d, -f1; }
START=$(last_day)
case "$START" in ????-??-??) ;; *) fail "no last day in the Rajasthan file" ;; esac
BACK=$(date -v-60d +%F)
[[ "$BACK" < "$START" ]] && START=$BACK

STATUS=0
python3 "$HERE/scripts/bootstrap-india-gen-re.py" --start "$START" --end "$(date -v-1d +%F)" --workers 2 ||
  { log "ERROR: fetch failed"; STATUS=1; }

relay_git add -- "$FILES" || fail "git add failed"
if ! relay_git diff --cached --quiet; then
  relay_git commit -q -m "data(india): CEA output sheets to $(last_day)" || fail "commit failed"
fi
# The Python script takes a refused request for a day without a sheet, so look at the age too.
if [[ "$(last_day)" < "$(date -v-7d +%F)" ]]; then log "ERROR: no new sheet since $(last_day)"; STATUS=1; fi
# Also when nothing is new: an earlier push may have failed.
if [ "$(relay_git rev-list --count origin/main..HEAD)" -eq 0 ]; then log "nothing to push"; exit $STATUS; fi
if ! relay_git push -q origin HEAD:main; then
  relay_git pull -q --rebase origin main && relay_git push -q origin HEAD:main || { relay_git rebase --abort 2>/dev/null; fail "push failed, the commit waits for tomorrow"; }
fi
log "pushed: $(relay_git log -1 --format=%s)"
exit $STATUS
