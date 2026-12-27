#!/usr/bin/env python3
"""
Where the markers stand, against an open list of power plants.

Each row of src/lib/regions.ts has one point for a whole grid or fleet. It
should be at or near one of the fleet's largest stations, because the globe
lights the land round it and the table of all regions carries its coordinates.
This names the rows without a plant of their kind near their point, and for each
of them the place with the most capacity round it.

The list is the Global Power Plant Database of the World Resources Institute,
version 1.3 (CC BY 4.0): 34,900 plants, most of them up to 2020.
https://datasets.wri.org/dataset/globalpowerplantdatabase

A row named here is not wrong by that alone. The list has few of the plants
built since 2020, and few of Italy's, Germany's or Austria's wind farms, so look
the fleet up before its marker is moved.

Usage:
    python3 scripts/research/markers_against_plants.py /tmp/gppd/global_power_plant_database.csv [km]
"""

from __future__ import annotations

import argparse
import csv
import re
from collections import defaultdict
from functools import cache
from math import asin, cos, radians, sin, sqrt
from pathlib import Path
from typing import NamedTuple

REGIONS = Path(__file__).resolve().parents[2] / "src/lib/regions.ts"

ROW = re.compile(
    r'\{\s*id: "(?P<id>[^"]+)",.*?\bcountry: "(?P<country>[A-Z]{3})",'
    r'\s*lat:\s*(?P<lat>-?[\d.]+),\s*lon:\s*(?P<lon>-?[\d.]+),.*?\bkind: "(?P<kind>[a-z-]+)"',
    re.DOTALL,
)

FUELS = {
    "wind": ("Wind",),
    "solar": ("Solar",),
    "hydro": ("Hydro",),
    "geo": ("Geothermal",),
    "mixed": ("Wind", "Solar", "Hydro", "Geothermal"),
}

# How far round a plant the capacity of its neighbours is added up.
CLUSTER_KM = 100


class Plant(NamedTuple):
    name: str
    mw: float
    lat: float
    lon: float


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    a = sin(radians(lat2 - lat1) / 2) ** 2
    a += cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lon2 - lon1) / 2) ** 2
    return 2 * 6371 * asin(sqrt(a))


def read_plants(path: Path) -> dict[tuple[str, str], list[Plant]]:
    plants = defaultdict(list)
    with path.open(encoding="utf-8", newline="") as file:
        for row in csv.DictReader(file):
            plants[row["country"], row["primary_fuel"]].append(
                Plant(row["name"], float(row["capacity_mw"]), float(row["latitude"]), float(row["longitude"]))
            )
    return plants


def mw_round(centre: Plant, fleet: list[Plant]) -> float:
    return sum(
        plant.mw
        for plant in fleet
        if abs(plant.lat - centre.lat) < CLUSTER_KM / 111
        and distance_km(centre.lat, centre.lon, plant.lat, plant.lon) <= CLUSTER_KM
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("plants", type=Path, help="the database's CSV file")
    parser.add_argument("km", type=float, nargs="?", default=60, help="how far the nearest plant may be (60)")
    args = parser.parse_args()

    plants = read_plants(args.plants)

    @cache
    def fleet_of(country: str, kind: str) -> list[Plant]:
        return [plant for fuel in FUELS[kind] for plant in plants[country, fuel]]

    @cache
    def largest_cluster(country: str, kind: str) -> tuple[float, Plant]:
        fleet = fleet_of(country, kind)
        return max((mw_round(plant, fleet), plant) for plant in fleet)

    rows = [match.groupdict() for match in ROW.finditer(REGIONS.read_text(encoding="utf-8"))]
    far = []
    unlisted = []
    for row in rows:
        fleet = fleet_of(row["country"], row["kind"])
        if not fleet:
            unlisted.append(row["id"])
            continue
        nearest = min(distance_km(float(row["lat"]), float(row["lon"]), plant.lat, plant.lon) for plant in fleet)
        if nearest > args.km:
            far.append((nearest, row))

    print(f"{len(rows)} rows, {len(far)} of them more than {args.km:.0f} km from every listed plant of their kind")
    for nearest, row in sorted(far, key=lambda item: -item[0]):
        mw, best = largest_cluster(row["country"], row["kind"])
        print(
            f"{nearest:6.0f} km  {row['id']:28} {float(row['lat']):6.1f},{float(row['lon']):7.1f}"
            f"  the country's most ({mw:.0f} MW within {CLUSTER_KM} km) round {best.lat:.2f},{best.lon:.2f} {best.name}"
        )
    print(f"{len(unlisted)} rows without a plant of their kind in the list: {', '.join(unlisted)}")


if __name__ == "__main__":
    main()
