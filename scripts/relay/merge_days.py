#!/usr/bin/env python3
"""Take the days of a relay CSV into the committed one, and keep the days that it lacks.

Usage: merge_days.py SRC DST

For a table that the relay makes anew from all its reports each time, such as
Grid-India's daily counts. A corrected report may change, rename or drop rows of
an old day, so each day is taken whole. A relay that has lost its old reports
must not take their days away here, so those stay.

The first column is the date. Rows without one, or with a day still to come, are
left out: a day that is wrong would stay here for good. A copy with another header,
or one that cannot be read, is refused. That is logged and is no failure of the
pull, so one source cannot hold the other relay files back.
"""
from __future__ import annotations

import csv
import re
import sys
from datetime import date
from pathlib import Path

DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
Row = list[str]


def read_rows(path: Path) -> tuple[Row, list[Row]]:
    """The header, and the rows with a day up to today."""
    today = date.today().isoformat()
    with path.open(encoding="utf-8", newline="") as file:
        header, *rows = list(csv.reader(file)) or [[]]
    return header, [row for row in rows if row and DATE.fullmatch(row[0]) and row[0] <= today]


def merge(src: Path, dst: Path) -> str:
    """Update `dst` and say what happened."""
    try:
        header, relay = read_rows(src)
    except (OSError, ValueError, csv.Error) as err:
        return f"keep committed {dst.name}: {err}"
    committed: list[Row] = []
    if dst.exists():
        old_header, committed = read_rows(dst)
        if header != old_header:
            return f"keep committed {dst.name}: header changed: {old_header} -> {header}"
    days = {row[0] for row in relay}
    kept = [row for row in committed if row[0] not in days]
    merged = sorted(kept + relay, key=lambda row: row[0])
    if merged == committed:
        return f"keep committed {dst.name}: nothing new"
    with dst.open("w", encoding="utf-8", newline="") as file:
        csv.writer(file).writerows([header, *merged])
    return f"merge {dst.name}: {len(days)} day(s) from the relay, {len({row[0] for row in kept})} kept that it lacks"


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        print(__doc__, file=sys.stderr)
        return 2
    print(merge(Path(argv[1]), Path(argv[2])))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
