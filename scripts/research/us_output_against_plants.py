#!/usr/bin/env python3
"""
The EIA's hourly output of wind and solar in each US grid, beside the output
that the power plants reported.

The site's US rows rest on the EIA's hourly feed (Form EIA-930). Every power
plant of 1 MW or more also reports what it made in each month (Form EIA-923).
This adds up both for a year. A grid without a row, a code that the site does
not ask for and a feed that cannot be right all show as a gap between the two.

A plant counts for the grid that the EIA's list of generators (Form EIA-860M)
names last. The hourly feed can have it under another one, so read the sums of
neighbours together.

All three files are open copies by the Public Utility Data Liberation project
(https://registry.opendata.aws/catalyst-cooperative-pudl/), 140 MB together.
Those that are not in the directory yet are downloaded. The api.eia.gov feed
has the same hourly figures, the "adjusted" ones.

Usage:
    python3 scripts/research/us_output_against_plants.py 2025 /tmp/pudl > out.csv
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

try:
    import pyarrow.dataset as ds
except ImportError:
    print("ERROR: pyarrow not installed. Run: pip install pyarrow", file=sys.stderr)
    sys.exit(1)

BUCKET = "https://s3.us-west-2.amazonaws.com/pudl.catalyst.coop/nightly"
HOURLY = "core_eia930__hourly_net_generation_by_energy_source.parquet"
MONTHLY = "core_eia923__monthly_generation_fuel.parquet"
GENERATORS = "core_eia860m__changelog_generators.parquet"

# The EIA filed all plants under one code for each fuel until June 2024.
HOURLY_SOURCES = {
    "wind": "hourly_wind",
    "wind_wo_integrated_battery_storage": "hourly_wind",
    "wind_w_integrated_battery_storage": "hourly_wind_with_battery",
    "solar": "hourly_solar",
    "solar_wo_integrated_battery_storage": "hourly_solar",
    "solar_w_integrated_battery_storage": "hourly_solar_with_battery",
}
PLANT_SOURCES = {"WND": "plants_wind", "SUN": "plants_solar"}
COLUMNS = [*dict.fromkeys(HOURLY_SOURCES.values()), *PLANT_SOURCES.values()]

Totals = dict[str, dict[str, float]]


def load(directory: Path, name: str) -> ds.Dataset:
    path = directory / name
    if not path.exists():
        directory.mkdir(parents=True, exist_ok=True)
        print(f"downloading {name}", file=sys.stderr)
        urllib.request.urlretrieve(f"{BUCKET}/{name}", path)
    return ds.dataset(path)


def add_hourly(totals: Totals, data: ds.Dataset, year: int) -> None:
    # An hour carries the time it ends.
    when = ds.field("datetime_utc")
    grid, source, mwh = "balancing_authority_code_eia", "generation_energy_source", "net_generation_adjusted_mwh"
    table = data.to_table(
        columns=[grid, source, mwh],
        filter=(when > dt.datetime(year, 1, 1)) & (when <= dt.datetime(year + 1, 1, 1)) & ds.field(mwh).is_valid(),
    )
    for row in table.unify_dictionaries().group_by([grid, source]).aggregate([(mwh, "sum")]).to_pylist():
        if column := HOURLY_SOURCES.get(row[source]):
            totals[row[grid]][column] += row[f"{mwh}_sum"]


def grid_of_each_plant(data: ds.Dataset) -> dict[int, str]:
    grid = "balancing_authority_code_eia"
    table = data.to_table(columns=["report_date", "plant_id_eia", grid], filter=ds.field(grid).is_valid())
    return {row["plant_id_eia"]: row[grid] for row in table.sort_by("report_date").to_pylist()}


def add_plants(totals: Totals, data: ds.Dataset, grids: dict[int, str], year: int) -> None:
    month = ds.field("report_date")
    table = data.to_table(
        columns=["plant_id_eia", "energy_source_code", "net_generation_mwh"],
        filter=(month >= dt.date(year, 1, 1)) & (month <= dt.date(year, 12, 31)),
    )
    for row in table.to_pylist():
        if column := PLANT_SOURCES.get(row["energy_source_code"]):
            totals[grids.get(row["plant_id_eia"], "none")][column] += row["net_generation_mwh"] or 0


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("year", type=int)
    parser.add_argument("directory", type=Path, help="where the three files are, or are to be put")
    args = parser.parse_args()

    totals: Totals = defaultdict(lambda: defaultdict(float))
    add_hourly(totals, load(args.directory, HOURLY), args.year)
    add_plants(totals, load(args.directory, MONTHLY), grid_of_each_plant(load(args.directory, GENERATORS)), args.year)
    totals["all"] = {column: sum(grid[column] for grid in totals.values()) for column in COLUMNS}

    out = csv.writer(sys.stdout, lineterminator="\n")
    out.writerow(["grid", *(f"{column}_twh" for column in COLUMNS)])
    for name, grid in sorted(totals.items()):
        # Below 1 GWh in every column: no wind or solar to speak of.
        if any(abs(grid[column]) >= 1_000 for column in COLUMNS):
            out.writerow([name, *(f"{grid[column] / 1e6:.3f}" for column in COLUMNS)])


if __name__ == "__main__":
    main()
