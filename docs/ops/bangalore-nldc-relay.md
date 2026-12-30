# Bangalore NLDC REMC relay

The DigitalOcean Bangalore droplet `elj-india-relay` (`157.245.110.203`, BLR1)
fetches Grid-India NLDC REMC daily VRE PDFs (the CDN TLS-resets from NZ) and
pushes CSVs to the private `every-last-joule-data-relay` repo, with the text of
each report. The dashboard pulls the CSVs at 19:15 UTC via
`colombia-relay-pull.yml`.

This is the T2 feed of eight Indian states. `src/data/india.json.ts` reads two
tables of the report: `india-nldc-remc-vre-daily.csv` (limits of the grid, parsed on
the droplet) and `india-nldc-tras-down-daily.csv` (emergencies, parsed from the texts
in the pull by `scripts/relay/parse_tras_down.py`). It is not a live T1 path. The row
`india-grid-india` has the published national totals less these counts, so never add
a table to it.

`india-gujarat-nldc-curtailed-daily.csv` has the same counts for Gujarat alone.
It is from the time when only that row used them, and no loader reads it now.

## GitHub

- Relay repo: `github.com/honeybeesquad/every-last-joule-data-relay`
- Deploy key title: `bangalore-nldc-push` (write, id 166915453)
- Fingerprint: `SHA256:Y6pDKY62dn2XUAFNoDzfHTsWvJg2DulT42f1cce+0os`
- Private key lives only on the droplet at `/opt/elj-india-relay/.ssh/elj-relay-deploy`

## Droplet

```
/opt/elj-india-relay/push.sh
/opt/elj-india-relay/scripts/fetch-nldc-remc-vre.py
/opt/elj-india-relay/pdfs/
0 2 * * *  /opt/elj-india-relay/push.sh >> /opt/elj-india-relay/push.log 2>&1
```

02:00 UTC is 07:30 IST, ahead of the 19:15 UTC dashboard pull.

The droplet runs its own copy of `push.sh`, so a change in this repo reaches it
only when someone installs it there:

```
curl -fsSL https://raw.githubusercontent.com/honeybeesquad/every-last-joule-dashboard/main/docs/ops/bangalore-nldc-push.sh \
  -o /opt/elj-india-relay/push.sh && bash /opt/elj-india-relay/push.sh
```

The second command runs it once. The log's last lines should say how many report
texts are new, and that it pushed.

## Flow

```
02:00 UTC   Bangalore cron
              → fetch Grid-India DAILY_VRE_REPORT PDFs
              → parse first table (RE State MU)
              → push india-gujarat-nldc-curtailed-daily.csv
                 and india-nldc-remc-vre-daily.csv
              → push the text of each new report, pdftotext -layout, gzipped:
                 india-nldc-remc-text/DD.MM.YYYY_NLDC_REMC_REPORT_*.txt.gz
19:15 UTC   colombia-relay-pull.yml takes the CSVs into data/historical/, and
            makes india-nldc-tras-down-daily.csv from the texts
```

Each run in Bangalore reads all reports again, so a corrected report changes an old
day. The pull merges both tables by day
(`scripts/relay/merge_days.py`): it takes every day that a table has, and keeps
committed days that it lacks, because the national row needs the counts of a whole
year. `relay-freshness.yml` opens an issue when the newest day is more than 10 days old.
