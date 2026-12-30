#!/usr/bin/env python3
"""
Build `data/historical/counted-by-hour.parquet`, the energy that five grid
operators turned away in each hour since 2020, and the summary of it that the
history page draws, `data/historical/counted-by-hour.json`.

The hours come from `scripts/research/counted-by-hour.ts`, which reads the
operators' own files and writes a CSV for each year. This script puts one or
more of those years into the dataset, in place of what it had for the same grids
and years:

    npx tsx scripts/research/counted-by-hour.ts 2026
    python3 scripts/build_counted_by_hour.py /tmp/counted-by-hour/2026.csv

    python3 scripts/build_counted_by_hour.py --check    # verify, write nothing

It stops if a place lacks a part of a year, other than the one in which its
files begin (`FIRST_WHOLE_YEAR`), or if a year does not add up to the figure for
the same grid and year in `counted-by-year.csv`. Run `counted-by-year.ts` for the
new year first. A few days for which an operator's file lacks a part are in the
yearly figure and not in the hours, so the hours may come to a little less.

Python, because the Node side of this repo cannot write Parquet, and by hand,
because CI has no Python. `tests/counted-by-hour.test.ts` checks the summary.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from calendar import isleap
from pathlib import Path

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

REPO_ROOT = Path(__file__).resolve().parent.parent
HOURS = REPO_ROOT / "data" / "historical" / "counted-by-hour.parquet"
SUMMARY = REPO_ROOT / "data" / "historical" / "counted-by-hour.json"
BY_YEAR = REPO_ROOT / "data" / "historical" / "counted-by-year.csv"

# The clock of each operator's files. Eastern Australia's market keeps the time
# of Brisbane, which has no summer time.
TIME_ZONES = {
    "great-britain": "Europe/London",
    "spain": "Europe/Madrid",
    "poland": "Europe/Warsaw",
    "eastern-australia": "Australia/Brisbane",
    "brazil-wind": "America/Sao_Paulo",
    "brazil-solar": "America/Sao_Paulo",
    "brazil-hydro": "America/Sao_Paulo",
}
# The first year that has to be whole. PSE's table begins in September 2024 and
# ONS's files in October 2021 for wind and in April 2024 for solar.
FIRST_WHOLE_YEAR = {
    "great-britain": 2020,
    "spain": 2020,
    "poland": 2025,
    "eastern-australia": 2020,
    "brazil-wind": 2022,
    "brazil-solar": 2025,
    "brazil-hydro": 2020,
}
# Minas Gerais is not in ONS's wind files before 23 June 2025.
BEGINS_LATER = {("brazil-wind", "brazil-mg"): 2026}
# Brazil's solar has one whole year, so it is not in counted-by-year.csv.
NOT_BY_YEAR = {"brazil-solar"}
COLUMNS = ["system", "region_id", "kind", "hour_utc", "curtailed_mwh"]
# A year counts as whole if at most a week of it is missing.
WHOLE_YEAR = 0.98
# How far the hours of a year may lie below and above the yearly figure.
BELOW, ABOVE_GWH = 0.005, 0.1


def fail(message: str) -> None:
    raise SystemExit(f"build_counted_by_hour: {message}")


def with_local_time(hours: pd.DataFrame) -> pd.DataFrame:
    """Adds the year, month and hour on the operator's clock."""
    parts = []
    for system, own in hours.groupby("system", sort=False, observed=True):
        if system not in TIME_ZONES:
            fail(f"no time zone for {system}")
        local = own.hour_utc.dt.tz_convert(TIME_ZONES[system])
        parts.append(own.assign(year=local.dt.year, month=local.dt.month, hour=local.dt.hour))
    return pd.concat(parts)


def grid_year(hours: pd.DataFrame) -> pd.Series:
    return hours.system.astype(str) + " " + hours.year.astype(str)


def read_years(paths: list[Path]) -> pd.DataFrame:
    hours = pd.concat([pd.read_csv(path) for path in paths])
    if list(hours.columns) != COLUMNS:
        fail(f"unexpected columns {list(hours.columns)}")
    hours["hour_utc"] = pd.to_datetime(hours.hour_utc, utc=True)
    return with_local_time(hours)


def check(hours: pd.DataFrame) -> None:
    if hours.duplicated(["region_id", "hour_utc"]).any():
        fail("an hour is there twice")
    if hours.curtailed_mwh.isna().any() or (hours.curtailed_mwh < 0).any():
        fail("an hour without a figure, or below zero")
    missing = set(TIME_ZONES) - set(hours.system)
    if missing:
        fail(f"no hours of {', '.join(sorted(missing))}")
    # By place, because the hours of one region say nothing about those of the next.
    # Not by region: Australia's states have wind and solar in one until August 2020.
    place = hours.region_id.astype(str).str.replace(r"-(wind|solar|mixed)$", "", regex=True)
    for (system, name), own in hours.groupby([hours.system.astype(str), place]):
        first = BEGINS_LATER.get((system, name), FIRST_WHOLE_YEAR[system])
        for year in range(first, hours.year.max() + 1):
            if not is_whole(own[own.year == year], year):
                fail(f"{system}: {name} lacks a part of {year}")


def is_whole(rows: pd.DataFrame, year: int) -> bool:
    return rows.hour_utc.nunique() >= WHOLE_YEAR * 24 * (366 if isleap(year) else 365)


def summarise(hours: pd.DataFrame) -> dict:
    """What the page draws: whole years only, by the hour of the operator's clock."""
    systems = []
    for system, time_zone in TIME_ZONES.items():
        own = hours[hours.system == system]
        years, gwh, average_day = [], [], []
        for year, of_year in own.groupby("year"):
            if not is_whole(of_year, year):
                continue
            years.append(int(year))
            gwh.append(round(float(of_year.curtailed_mwh.sum()) / 1000, 1))
            average_day.append(by_hour(of_year))
        latest = own[own.year == years[-1]]
        systems.append(
            {
                "id": system,
                "timeZone": time_zone,
                "years": years,
                "gwh": gwh,
                "averageDayGw": average_day,
                "latestYearByMonthGw": [by_hour(of_month) for _, of_month in latest.groupby("month")],
            }
        )
    return {
        "$comment": "Generated by scripts/build_counted_by_hour.py from data/historical/counted-by-hour.parquet. "
        "Do not hand-edit. GW are averages over the hours of the operator's clock, 0 to 23.",
        "hourlyRows": len(hours),
        "systems": systems,
    }


def by_hour(rows: pd.DataFrame) -> list[float]:
    """GW turned away in each of the 24 hours of the day, on average."""
    hours = rows.groupby("hour")
    return (hours.curtailed_mwh.sum() / hours.hour_utc.nunique() / 1000).round(3).tolist()


def check_years(summary: dict) -> None:
    counted = pd.read_csv(BY_YEAR).set_index(["system", "year"]).curtailed_gwh
    for system in summary["systems"]:
        if system["id"] in NOT_BY_YEAR:
            continue
        for year, gwh in zip(system["years"], system["gwh"]):
            expected = counted.get((system["id"], year))
            if expected is None:
                fail(f"counted-by-year.csv has no figure for {system['id']} {year}")
            if not expected * (1 - BELOW) <= gwh <= expected + ABOVE_GWH:
                fail(f"{system['id']} {year}: the hours add up to {gwh} GWh, counted-by-year.csv has {expected}")


def render(summary: dict) -> str:
    """JSON with every list of numbers on one line, so that a change can be read in a diff."""
    text = json.dumps(summary, indent=1) + "\n"
    return re.sub(r"\[([\d.,\s]+)\]", lambda numbers: f"[{' '.join(numbers[1].split())}]", text)


def write_hours(hours: pd.DataFrame) -> None:
    table = pa.table(
        {
            **{name: pa.array(hours[name].astype(str)) for name in ("system", "region_id", "kind")},
            "hour_utc": pa.array(hours.hour_utc).cast(pa.timestamp("ms", tz="UTC")),
            "curtailed_mwh": pa.array(hours.curtailed_mwh.astype("float32")),
        }
    )
    pq.write_table(
        table,
        HOURS,
        compression="zstd",
        compression_level=19,
        use_dictionary=["system", "region_id", "kind"],
        column_encoding={"hour_utc": "DELTA_BINARY_PACKED"},
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("years", nargs="*", type=Path, help="CSV files that counted-by-hour.ts wrote, one for each year")
    parser.add_argument("--check", action="store_true", help="verify that the committed summary matches the Parquet file")
    args = parser.parse_args()
    if args.check == bool(args.years):
        parser.error("give the CSV files of the years to put in, or --check")

    hours = with_local_time(pq.read_table(HOURS).to_pandas()) if HOURS.exists() else None
    if args.years:
        new = read_years(args.years)
        if hours is not None:
            new = pd.concat([hours[~grid_year(hours).isin(grid_year(new).unique())], new])
        hours = new.sort_values(["system", "region_id", "hour_utc"], ignore_index=True)
        hours["curtailed_mwh"] = hours.curtailed_mwh.astype("float32")

    check(hours)
    summary = summarise(hours)
    check_years(summary)
    rendered = render(summary)
    if args.check:
        if SUMMARY.read_text(encoding="utf8") != rendered:
            fail(f"{SUMMARY.relative_to(REPO_ROOT)} is stale")
        print(f"build_counted_by_hour: {SUMMARY.relative_to(REPO_ROOT)} is current")
        return
    write_hours(hours)
    SUMMARY.write_text(rendered, encoding="utf8")
    print(f"build_counted_by_hour: wrote {len(hours)} hours ({HOURS.stat().st_size / 1e6:.1f} MB)", file=sys.stderr)


if __name__ == "__main__":
    main()
