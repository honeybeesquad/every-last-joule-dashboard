# abed XM capture service

> **On boxy since 2026-12-16.** abed's cron jobs for this project moved to `boxy`, under the same
> paths (`~/elj-relay`, `~/elj-capture`), and the hourly refresh clock moved with them. Colombia, Puerto
> Rico and Argentina run there as `<script>-boxy.sh`, in a container that shares the network of a VPN
> container (`wireguard-elj-co`, `gluetun-nord-us`, `wireguard-nord-ar`). Mexico runs directly. To deploy
> one of the three, take the script from `scripts/relay/`, change how it reaches the VPN, and save it as
> the `-boxy.sh` file: in `colombia-vertimientos-fetch.sh` remove the `cleanup` trap and the `wg-quick up`
> with its `sleep`; in `argentina-cammesa-push.sh` and `puerto-rico-prepa-push.sh` set `--vpn never`,
> because the container has no `nordvpn` command. The Python fetchers are the same files. The rest of this
> page describes abed.

The Colombia plant-level **data-spine**: `abed.local` pulls XM per-resource metrics
through its `elj-co` tunnel into a local Parquet lake, on a daily schedule. This is
the moat operationalised — we accumulate the per-plant time-series so curtailment
growth in the constrained Caribbean corridor is visible plant-by-plant before
public-data users can see it.

Built from the 2026-06-07 recon
(`docs/research/2026-06-07-colombia-xm-plant-level-findings.md`). Egress host setup:
`abed-egress-setup.md`.

## What runs

- **Script:** `scripts/relay/abed-xm-capture.py` (deployed to `~/elj-capture/` on abed,
  run via `~/elj-capture/venv/bin/python`; venv carries only `duckdb`).
- **Metrics** (per-`Recurso` hourly unless noted): `Gene`, `GeneIdea`, `PrecOferDesp`,
  `PrecBolsNaci` (Sistema), `RecoNegEner`. Endpoints/units are authoritative from the
  catalog `Url`/`Type` fields.
- **Lake:** `~/elj-capture/lake/<metric>/<YYYY-MM>.parquet` — one stable file per metric
  per calendar month. `--month current` rewrites the current month each run as days
  settle; past months are written once and left.
- **Schema:** `(metric, date, hour, code, value, units)` — `code` is the XM resource
  code (join to the registry for fuel/name; no coordinates in XM — external geocode).

## Schedule (systemd)

- `/etc/systemd/system/elj-capture.service` — `Type=oneshot`, runs as root so it can
  `ExecStartPre=-wg-quick up elj-co`, runs the capture as `simon` via `runuser`, and
  `ExecStopPost=-wg-quick down elj-co` (tunnel up only during the run — avoids clashing
  with Britta's 18:30 UTC hydro cron, which shares the same WireGuard identity until
  Britta is retired).
- `/etc/systemd/system/elj-capture.timer` — `OnCalendar=*-*-* 09:17:00 UTC`,
  `Persistent=true` (catches missed runs).

```bash
# status / next run
systemctl list-timers elj-capture.timer
sudo journalctl -u elj-capture.service -n 20 -o cat
# run now
sudo systemctl start elj-capture.service
```

## Backfill

```bash
# one month (settled), all metrics:
~/elj-capture/venv/bin/python ~/elj-capture/abed-xm-capture.py --month 2026-05
# arbitrary range (chops into <=31-day windows, ws_we-named files):
~/elj-capture/venv/bin/python ~/elj-capture/abed-xm-capture.py --start 2025-01-01 --end 2025-12-31
```
(Bring the tunnel up first if running by hand: `sudo wg-quick up elj-co`.)

## Query (DuckDB over the lake)

```bash
~/elj-capture/venv/bin/python - <<'PY'
import duckdb, glob
# cheapest centrally-dispatched plants, latest month
print(duckdb.sql("""
  SELECT code, round(avg(value),1) cop_kwh, round(avg(value)/4.1,1) usd_mwh
  FROM read_parquet('lake/PrecOferDesp/*.parquet')
  GROUP BY code ORDER BY cop_kwh LIMIT 10
""").fetchall())
# curtailment per plant: GeneIdea - Gene
PY
```

## Open follow-ups (not in this MVP)

1. **Object-storage sync** (R2 / Vercel Blob) so the lake is reachable off-abed; today it
   lives only on abed's disk (385 GB free).
2. **Thin aggregates → git → dashboard** once curtailment is material enough to surface.
3. **Retire Britta**: migrate the hydro `VertEner` push to abed, then the tunnel can be
   persistent (`wg-quick@elj-co` enabled) and Britta's cron removed.
4. **Late-settlement refresh**: also re-pull the *previous* month weekly (current MVP only
   rewrites the current month daily).
5. **`PersistentKeepalive=25`** is set (the recon found the tunnel idles to `http=000`
   without it); the per-run up/down also sidesteps long idles.

---

## Credential rotation: the tunnel WILL die again (added 2026-08-19)

`/etc/wireguard/elj-co.conf` is **not** a config NordVPN issues. NordVPN does not
publish manual WireGuard configs; this one is built by extracting live NordLynx
credentials from a connected client. Those credentials rotate, so the tunnel has a
finite life. It died on **2026-07-27** after roughly seven weeks and was not noticed
for three weeks.

### Recognising it

The failure is silent and looks like a network outage, because WireGuard never replies
to a handshake it cannot authenticate - it just drops the packet. Symptoms:

- `elj-capture.service` fails nightly with `rc=28` (curl operation timeout) on the
  first metric, `Gene`.
- `sudo wg show elj-co` shows **no `latest handshake` line** and `0 B received`
  against a non-zero `sent`.
- Every XM IP returns `conn=0.000000 http=000` even though `ip route get` confirms
  the route goes via `dev elj-co`, and the endpoint host still answers ICMP.

**Do not chase request-window size.** The nightly failures grow with the month window,
which makes "the request got too big for the tunnel" look compelling. It is wrong: a
**one-day** window fails just as hard, and an 18-day window succeeds fine once the
tunnel is healthy. Check the handshake first.

### Fixing it

The NordVPN CLI must be installed and logged in on abed (`nordvpn account` to check;
the subscription is separate from the credential and may well be current).

1. Connect to Colombia and hold the session open:

   ```bash
   nordvpn set lan-discovery on     # keeps SSH/LAN reachable
   nordvpn connect Colombia
   ```

2. Rebuild the config from the live NordLynx session. Run as root **on abed** so the
   private key never leaves the host:

   ```bash
   sudo bash -c 'PRIV=$(wg show nordlynx private-key); PEER=$(wg show nordlynx peers | head -1); EP=$(wg show nordlynx endpoints | head -1 | cut -f2); cp -n /etc/wireguard/elj-co.conf /etc/wireguard/elj-co.conf.bak 2>/dev/null; printf "[Interface]\nPrivateKey = %s\nAddress = 10.5.0.2/32\n\n[Peer]\nPublicKey = %s\nEndpoint = %s\nAllowedIPs = 179.1.0.0/16, 190.90.0.0/16, 191.97.0.0/16\nPersistentKeepalive = 25\n" "$PRIV" "$PEER" "$EP" > /etc/wireguard/elj-co.conf; chmod 600 /etc/wireguard/elj-co.conf; echo "peer=$PEER endpoint=$EP"'
   ```

   Keep `AllowedIPs` restricted to the three Colombian ranges. A stock config routes
   `0.0.0.0/0`, which would push all of abed's traffic through Colombia.

3. Disconnect NordVPN - **`nordvpn disconnect`, never `nordvpn logout`**, because
   logout invalidates the account access token (use `logout --persist-token` if you
   must log out).

4. Verify before trusting it. A non-zero `conn` is the pass; `http=405` is correct for
   a GET against a POST-only endpoint and means XM is answering:

   ```bash
   sudo wg-quick up elj-co; curl -s -o /dev/null --resolve servapibi.xm.com.co:443:191.97.49.119 https://servapibi.xm.com.co/hourly --max-time 25 -w 'conn=%{time_connect} http=%{http_code}\n'; sudo wg-quick down elj-co
   ```

### Monitoring

`scripts/relay/elj-capture-healthcheck.sh` is deployed at
`~/elj-capture/elj-capture-healthcheck.sh` on abed and runs daily at 23:30 NZST via
simon's crontab, after the 21:17 capture. It flags a failed service unit or a lake
that has stopped growing, via `notify-send` plus `~/elj-capture/healthcheck.log`,
following the pattern of `~/claude-health-check.sh`.

**Known limitation:** that notification is local to abed. The durable fix is to have
abed push a heartbeat to `every-last-joule-data-relay` so the dashboard repo's CI can
open an issue like `relay-freshness.yml` already does for the Colombia CSV - which
needs a deploy key on the relay repo, the same credential the vertimientos producer
is waiting on.

---

## Colombia vertimientos fetch (migrated from Britta, 2026-08-19)

The daily VertEner fetch that feeds `data/historical/colombia-vertimientos-daily.csv`
now runs on abed, not Britta.

- **Script:** `scripts/relay/colombia-vertimientos-fetch.sh`, deployed to
  `~/elj-relay/colombia-vertimientos-fetch.sh`.
- **Schedule:** 06:45 NZST daily via simon's crontab, ahead of the dashboard's
  `colombia-relay-pull.yml` at 19:15 UTC (07:15 NZST).
- **Push path:** writes into `~/elj-relay/data-relay-repo`, commits and pushes with the
  `abed-elj-relay-push` deploy key (`~/.ssh/elj-relay-deploy`, registered on
  `every-last-joule-data-relay` with write access on 2026-08-19).

It **backfills** every missing day between the CSV's last row and yesterday, capped at
`MAX_BACKFILL_DAYS=60`. Britta's original fetched only yesterday, so any day it failed on
was lost permanently - the 2026-07-27 tunnel outage cost 21 days that way, which this
version recovered in one run.

Since 2026-12-24 it also **re-asks** for the zero days among the last 14 rows. XM lists
only the days that had spill, so a day it had not published by the next afternoon was
stored as dry and never fetched again. Between two days of more than 5 GWh, 3 of 23 days
since May 2026 read zero; in the series fetched long after the fact, 3 of 1,295 are missing. The
run with `RECHECK_DAYS=300`, for the rows since May, was done on 2026-12-30: one of 120 zero days
had spill (6 December, 0.0009 GWh). The served figure did not wait for that: the loader reads XM itself, and this CSV only when XM does not answer.

**Britta's copy has been removed, not just disabled** (`~/code/elj-relay/cron-wrapper.sh`,
backup at `cron-wrapper.sh.bak-20260819`). Do not re-enable it: both hosts pushing would
race on the same CSV. That step also used to `exit 1` on failure, which is why the
Colombia tunnel dying silently blocked the India, Vietnam and Taiwan fetchers as well and
stopped the entire daily push for three weeks. Britta ran those three until
2026-08-22; checked 2026-11-18, it has no cron or launchd ELJ job at all, so they
are not running anywhere.

## PREPA generation poll (2026-09-20)

`operationdata.prepa.pr.gov/dataSource.js` is a live fuel-split snapshot, not a
30-day archive. abed appends one row per distinct `dataFechaAcualizado` into the
relay repo; `colombia-relay-pull.yml` copies `puerto-rico-genera.csv` into the
dashboard. NordVPN Puerto_Rico / United_States only on HTTP 403 (default
`--vpn on-403`) so a working public fetch does not take the LAN SSH path down.
The Azure mirror is IP-forbidden from NZ; genera-pr.com is Cloudflare 403 from
SYD. Waste unpublished. Not T1a.

- **Scripts:** `scripts/relay/puerto-rico-prepa-fetch.py` +
  `scripts/relay/puerto-rico-prepa-push.sh`, copy to `~/elj-relay/`.
- **Schedule:** hourly. The loader emits unpublished-empty generation until the
  lake has 24 distinct timestamps — do not clone a single 7am snapshot into a
  fake diurnal.
- **Push path:** same `~/elj-relay/data-relay-repo` + `~/.ssh/elj-relay-deploy`
  as Colombia.

**Installed 2026-11-18** (it had never been scheduled: the cron line above sat
commented out for two months, so the dashboard held only the two 2026-09-20
manual snapshots). PREPA answers abed directly from NZ, so the VPN is not used
today. Cron: `7 * * * *`.

## Argentina CAMMESA and Mexico CENACE (2026-11-18)

Both moved onto abed with the same push path as Colombia and PREPA; the
dashboard's `colombia-relay-pull.yml` copies them in.

- **CAMMESA** (`argentina-cammesa-fetch.py` + `argentina-cammesa-push.sh`): the
  5-minute renewables endpoint times out from NZ and answers through NordVPN
  Argentina (a real Buenos Aires exit, Latitude.sh). Fetches the last 3 days
  each run (`DAYS=3`) and appends new timestamps. Cron `40 5 * * *` NZ. The
  first run backfilled 30 days with `DAYS=30`; a day CAMMESA refuses
  (2026-10-19 did) is not retried once it falls outside the 3-day window.
- **CENACE** (`mexico-cenace-fetch.py` + `mexico-cenace-push.sh`): the
  Generacion Liquidada page answers abed directly. It serves only the latest
  published month, so the series has a gap from June to September 2026; the
  first run added October. Cron `50 5 * * *` NZ. Britta never ran it: Britta has
  had no cron or launchd ELJ job since August 2026.
- **One VPN at a time:** the CAMMESA and PREPA fetches run under
  `flock /tmp/elj-nordvpn.lock`.
- **Seeding:** each relay CSV was seeded once from the dashboard's committed
  `data/historical/` copy before the first run, and the pushers refuse to run if
  the file is missing. The pull copies a relay file only when it keeps every
  committed row (`scripts/relay/accept_append_only.py`).

## Git plumbing for every abed pusher (2026-11-18)

All abed pushers (Colombia, PREPA, CAMMESA, CENACE, the heartbeat) source
`scripts/relay/relay-git.sh`, deployed as `~/elj-relay/relay-git.sh`.
`relay_sync` aborts a leftover rebase, returns the clone to `main` (saving a
detached HEAD on a `rescue/*` branch) and pulls; `relay_commit_push` commits
with an explicit identity, pushes `HEAD:main`, rebases once on reject, and also
pushes commits stranded by an earlier failed run.

Why: from 2026-11-04 to 2026-11-18 no abed push landed. The Bangalore droplet
had become a second writer, so pushes needed a rebase; the clone had no git
identity, so every rebase stopped at "unable to auto-detect email" and left the
clone mid-rebase on a detached HEAD. Fourteen Colombia rows and every heartbeat
sat in local commits. The clone now also has `user.name`/`user.email` set.

**Healthcheck month-start grace:** on days 1–4 the lake counts as fresh if it
was written on or after the previous month's last day (that month's last run
succeeded). `--month current` writes nothing on the 1st and XM settles about two
days late, so the plain 48 h check reported "lake is stale" on the 2nd and 3rd of
September, October and November. An outage that began before the last day still
alerts on the 1st.

**Shared clone:** `relay_sync` holds `flock .git/elj-relay.lock` for the rest of
the pusher's run, so overlapping cron jobs take turns; it saves HEAD on a
`rescue/*` branch before aborting a stalled rebase, and pulls with `--autostash`
so a file one pusher left modified cannot block another's rebase.

```bash
# deploy (from a dashboard checkout):
scp scripts/relay/{relay-git.sh,colombia-vertimientos-fetch.sh,puerto-rico-prepa-fetch.py,puerto-rico-prepa-push.sh,argentina-cammesa-fetch.py,argentina-cammesa-push.sh,mexico-cenace-fetch.py,mexico-cenace-push.sh} abed:elj-relay/
scp scripts/relay/elj-capture-healthcheck.sh abed:elj-capture/
```

