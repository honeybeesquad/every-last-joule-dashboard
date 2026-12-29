#!/usr/bin/env python3
"""
What the wind and solar farms of Texas could have made and did not, by the hour.

ERCOT opens its record of every five-minute dispatch after 60 days (the "60-Day
SCED Disclosure Reports", NP3-965-ER, one ZIP of about 50 MB a day, back to
January 2024). It has each plant's high sustained limit, which is what the plant
could give at that moment, and its base point, which is what ERCOT told it to give.
The lost energy is the limit less the base point, added up by plant, five minutes by
five minutes, and never below zero. For 2025 that is 5.75 TWh of wind and 4.21 of
solar. S&P Global counted 9.8 in all, and the market monitor "roughly 4.7%" and
"roughly 6%", which are 4.8% and 5.9% here.

ERCOT's hourly files, which come out at once, have the limit and the output but no
base point. A plant often gives a little less than it could without any order. The
column "short" is that part: limit less output, less what was lost.

Where a plant stands comes from ERCOT's list of settlement points (NP4-160-SG):
the load zone LZ_WEST holds West Texas and the Panhandle, and is the "west" here.

The first command reads the days and keeps the sums of each, about three seconds a
day. The second writes data/historical/ercot-loss-by-month-hour.csv from the last
twelve whole months, and prints the sums by month and by year.

Usage:
    python3 scripts/research/ercot_loss_by_plant.py read 2025-01-01 2026-10-31 /tmp/ercot
    python3 scripts/research/ercot_loss_by_plant.py table 2025-11 /tmp/ercot
"""

from __future__ import annotations

import csv
import datetime as dt
import io
import json
import sys
import time
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pandas as pd
import pyarrow as pa
import pyarrow.csv as pacsv

ROOT = Path(__file__).resolve().parents[2]
TABLE = ROOT / "data" / "historical" / "ercot-loss-by-month-hour.csv"
SCED_DISCLOSURE, SETTLEMENT_POINTS = 13052, 10008
FUELS = {"WIND": "wind", "PVGR": "solar"}
TEXT = ["SCED Time Stamp", "Repeated Hour Flag", "Resource Name", "Resource Type"]
POWER = ["HSL", "Base Point", "Telemetered Net Output"]
SUMS = ["made", "lost", "short"]


def fetch(url: str, tries: int = 4) -> bytes:
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=300) as answer:
                return answer.read()
        except OSError:
            if attempt == tries - 1:
                raise
            time.sleep(10 * (attempt + 1))
    raise AssertionError("unreachable")


def files_of(report: int) -> list[dict[str, str]]:
    """The files of a report on ERCOT's public list, the newest first."""
    answer = json.loads(fetch(f"https://www.ercot.com/misapp/servlets/IceDocListJsonWS?reportTypeId={report}"))
    return [entry["Document"] for entry in answer["ListDocsByRptTypeRes"]["DocumentList"]]


def download(doc_id: str) -> zipfile.ZipFile:
    return zipfile.ZipFile(io.BytesIO(fetch(f"https://www.ercot.com/misdownload/servlets/mirDownload?doclookupId={doc_id}")))


def sums_of_day(archive: zipfile.ZipFile) -> pd.DataFrame | None:
    """MW made, lost and short by plant, averaged over the dispatches of each hour of the clock in Texas."""
    name = next((name for name in archive.namelist() if "Gen_Resource_Data" in name), None)
    if name is None:  # five files of early 2026, whose days are in other files
        return None
    with archive.open(name) as file:
        header = next(csv.reader([file.readline().decode()]))
    column = {title.strip(): title for title in header}  # some files write a title with a blank
    types = {column[title]: pa.string() for title in TEXT} | {column[title]: pa.float64() for title in POWER}
    with archive.open(name) as file:
        options = pacsv.ConvertOptions(include_columns=list(types), column_types=types)
        rows = pacsv.read_csv(file, convert_options=options).to_pandas()
    rows.columns = [title.strip() for title in rows.columns]
    rows = rows[rows["Resource Type"].isin(FUELS)]
    limit = rows["HSL"].fillna(0)
    made = rows["Telemetered Net Output"].fillna(0).clip(lower=0)
    lost = (limit - rows["Base Point"].fillna(0)).clip(lower=0)
    rows = rows.assign(
        hour=pd.to_datetime(rows["SCED Time Stamp"], format="%m/%d/%Y %H:%M:%S").dt.floor("h"),
        repeated=rows["Repeated Hour Flag"] == "Y",
        made=made,
        lost=lost,
        short=limit - made - lost,
    )
    hours = rows.groupby(["hour", "repeated"])
    dispatches = hours["SCED Time Stamp"].nunique().rename("dispatches").reset_index()
    sums = rows.groupby(["hour", "repeated", "Resource Name", "Resource Type"])[SUMS].sum().reset_index()
    sums = sums.merge(dispatches, on=["hour", "repeated"])
    for what in SUMS:
        sums[what] /= sums["dispatches"]
    return sums.drop(columns="dispatches").rename(columns={"Resource Name": "plant", "Resource Type": "type"})


def read(first: str, last: str, folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)

    def one(entry: dict[str, str]) -> None:
        target = folder / f"{entry['DocID']}.parquet"
        if not target.exists() and (sums := sums_of_day(download(entry["DocID"]))) is not None:
            sums.to_parquet(target)

    # A file comes out 60 days after its day.
    until = [(dt.date.fromisoformat(day) + dt.timedelta(days=60)).isoformat() for day in (first, last)]
    wanted = [entry for entry in files_of(SCED_DISCLOSURE) if until[0] <= entry["PublishDate"][:10] <= until[1]]
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(one, wanted))


def zone_of_each_plant(plants: list[str]) -> dict[str, str]:
    archive = download(files_of(SETTLEMENT_POINTS)[0]["DocID"])
    name = next(name for name in archive.namelist() if "Settlement_Points" in name)
    points = pd.read_csv(archive.open(name), dtype=str)
    zones = points.groupby("SUBSTATION")["SETTLEMENT_LOAD_ZONE"].agg(lambda zone: zone.mode().iloc[0]).to_dict()
    found = {}
    for plant in plants:  # "<substation>_<unit>", and both can have an underscore
        words = plant.split("_")
        starts = ("_".join(words[:n]) for n in range(len(words), 0, -1))
        found[plant] = next((zones[start] for start in starts if start in zones), "")
    return found


def load(folder: Path) -> pd.DataFrame:
    rows = pd.concat((pd.read_parquet(path) for path in sorted(folder.glob("*.parquet"))), ignore_index=True)
    rows = rows.drop_duplicates(["hour", "repeated", "plant"])
    zones = zone_of_each_plant(sorted(rows["plant"].unique()))
    lost_places = sorted(plant for plant, zone in zones.items() if not zone)
    if lost_places:
        print(f"without a zone, counted as east: {', '.join(lost_places)}")
    rows["part"] = rows["plant"].map(lambda plant: "west" if zones[plant] == "LZ_WEST" else "east")
    rows["fuel"] = rows["type"].map(FUELS)
    # The clock in Texas, in UTC. The second 01:00 of the day the clocks go back is flagged.
    clock = rows["hour"].dt.tz_localize("America/Chicago", ambiguous=~rows["repeated"], nonexistent="shift_forward")
    rows["utc"] = clock.dt.tz_convert("UTC")
    return rows


def table(first_month: str, folder: Path) -> None:
    rows = load(folder)
    by_month = rows.assign(month=rows["hour"].dt.strftime("%Y-%m")).groupby(["month", "fuel", "part"])[SUMS].sum() / 1000
    print(by_month.unstack(["fuel", "part"]).round(0).to_string())
    by_year = rows.assign(year=rows["hour"].dt.year).groupby(["year", "fuel", "part"])[SUMS].sum() / 1e6
    print(by_year.round(3).to_string())

    start = pd.Timestamp(f"{first_month}-01", tz="UTC")
    year = rows[(rows["utc"] >= start) & (rows["utc"] < start + pd.DateOffset(years=1))]
    hours = year.groupby(["fuel", "part", "utc"])[SUMS].sum().reset_index()
    days = hours["utc"].dt.strftime("%Y-%m-%d").nunique()
    print(f"table: {days} days from {hours['utc'].min()} to {hours['utc'].max()}")
    mean = hours.groupby(["fuel", hours["utc"].dt.month.rename("month"), hours["utc"].dt.hour.rename("utc_hour"), "part"])[SUMS].mean()
    wide = mean.unstack("part")
    with TABLE.open("w", newline="", encoding="utf-8") as file:
        out = csv.writer(file, lineterminator="\n")
        out.writerow(["fuel", "month", "utc_hour", "west_made_mw", "west_lost_mw", "east_made_mw", "east_lost_mw", "short_mw"])
        for (fuel, month, hour), row in wide.iterrows():
            short = max(0, row[("short", "west")] + row[("short", "east")])
            parts = [row[(what, part)] for part in ("west", "east") for what in ("made", "lost")]
            out.writerow([fuel, month, hour, *(f"{mw:.1f}" for mw in [*parts, short])])


if __name__ == "__main__":
    command, *rest = sys.argv[1:]
    if command == "read":
        read(rest[0], rest[1], Path(rest[2]))
    elif command == "table":
        table(rest[0], Path(rest[1]))
    else:
        raise SystemExit(__doc__)
