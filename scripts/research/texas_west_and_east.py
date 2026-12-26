#!/usr/bin/env python3
"""
How much of the wind and solar output on ERCOT's grid comes from West Texas.

The EIA's hourly feed has the grid as one. The site shows it in two parts, West
(with the Panhandle) and East, so it needs the output of each. This adds up what
the plants reported for a year (Form EIA-923) by where they stand (Form
EIA-860M). West is the land west of 99° W and north of 30° N, which holds nearly
the same plants as ERCOT's own zones West and Panhandle.

The files are those of us_output_against_plants.py, and are downloaded if they
are not in the directory yet.

Usage:
    python3 scripts/research/texas_west_and_east.py 2025 /tmp/pudl
"""

from __future__ import annotations

import argparse
import datetime as dt
from collections import defaultdict
from pathlib import Path

import pyarrow.dataset as ds

from us_output_against_plants import GENERATORS, MONTHLY, load

FUELS = {"WND": "wind", "SUN": "solar"}


def side_of_each_plant(data: ds.Dataset) -> dict[int, str]:
    grid = ds.field("balancing_authority_code_eia")
    table = data.to_table(
        columns=["report_date", "plant_id_eia", "latitude", "longitude"],
        filter=(grid == "ERCO") & ds.field("latitude").is_valid() & ds.field("longitude").is_valid(),
    )
    return {
        row["plant_id_eia"]: "west" if row["longitude"] < -99 and row["latitude"] > 30 else "east"
        for row in table.sort_by("report_date").to_pylist()
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("year", type=int)
    parser.add_argument("directory", type=Path, help="where the files are, or are to be put")
    args = parser.parse_args()

    sides = side_of_each_plant(load(args.directory, GENERATORS))
    month = ds.field("report_date")
    output = load(args.directory, MONTHLY).to_table(
        columns=["plant_id_eia", "energy_source_code", "net_generation_mwh"],
        filter=(month >= dt.date(args.year, 1, 1)) & (month <= dt.date(args.year, 12, 31)),
    )
    twh: dict[str, dict[str, float]] = {fuel: defaultdict(float) for fuel in FUELS.values()}
    for row in output.to_pylist():
        side = sides.get(row["plant_id_eia"])
        fuel = FUELS.get(row["energy_source_code"])
        if side and fuel:
            twh[fuel][side] += (row["net_generation_mwh"] or 0) / 1e6

    for fuel, parts in twh.items():
        total = sum(parts.values())
        print(f"{fuel}: {total:.1f} TWh, {parts['west']:.1f} of it in the west ({parts['west'] / total:.0%})")


if __name__ == "__main__":
    main()
