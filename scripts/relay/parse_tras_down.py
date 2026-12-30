#!/usr/bin/env python3
"""Make the daily table of India's emergency cuts from the texts of Grid-India's reports.

Usage: parse_tras_down.py TEXT_DIR OUT_CSV

Grid-India's daily report on renewables counts the cuts in two tables. The relay's own
parser (scripts/fetch-nldc-remc-vre.py) reads the first one. This one reads the second,
"Emergency TRAS Down": wind and solar that the national control room turned down to keep
the grid in balance. It is in the reports since the end of May 2025. TEXT_DIR has the text
of each report, `pdftotext -layout`, plain or gzipped (docs/ops/bangalore-nldc-relay.md).

The table has a line for each pooling station of the interstate grid: the highest cut in MW
and the energy in MU (1 MU = 1 GWh), for wind and for solar. STATIONS says which state a
station stands in. A plant over the border can be connected to it.

The figures are the report's own, with two exceptions:

- Energy that the highest power could not have made in 24 hours is an error, and the field
  stays empty. On 8 July 2026 Neemuch has 463.82 GWh at 128 MW. Such days are named on
  stderr.
- The lines of some reports are rounded to whole GWh, and the last line, the sum, is not.
  What the lines lack goes to the stations with power and no energy, by their power.

Some reports repeat figures of an earlier day. Those are kept here, and
src/data/india.json.ts leaves them out.
"""
from __future__ import annotations

import csv
import gzip
import re
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

HEADER = ["date", "grid", "entity_name", "region_id", "wind_max_mw", "wind_curtailed_gwh", "solar_max_mw", "solar_curtailed_gwh"]

# Station: regional grid and state. The numbered ones (Bhadla 2, Kurnool 3) stand near the first.
STATIONS = {
    "Bhadla": ("north", "india-rajasthan"),
    "Bikaner": ("north", "india-rajasthan"),
    "Fatehgarh": ("north", "india-rajasthan"),
    "Ramgarh": ("north", "india-rajasthan"),
    "Bachau": ("west", "india-gujarat"),
    "Bhuj": ("west", "india-gujarat"),
    "Gandhar": ("west", "india-gujarat"),
    "Jamkhambhalia": ("west", "india-gujarat"),
    "Kawas": ("west", "india-gujarat"),
    "Khavda": ("west", "india-gujarat"),
    "Radhaneshda": ("west", "india-gujarat"),
    "Indore": ("west", "india-madhya-pradesh"),
    "Khandwa": ("west", "india-madhya-pradesh"),
    "Neemuch": ("west", "india-madhya-pradesh"),
    "Pachora": ("west", "india-madhya-pradesh"),
    "Rewa": ("west", "india-madhya-pradesh"),
    "Raipur": ("west", "india-chhattisgarh"),
    "Solapur": ("west", "india-maharashtra"),
    "Gadag": ("south", "india-karnataka"),
    "Hiriyur": ("south", "india-karnataka"),
    "Koppal": ("south", "india-karnataka"),
    "Pavagada": ("south", "india-karnataka"),
    "Karur": ("south", "india-tamil-nadu"),
    "Pugalur": ("south", "india-tamil-nadu"),
    "Tuticorin": ("south", "india-tamil-nadu"),
    "Anantapur": ("south", "india-andhra-pradesh"),
    "Kurnool": ("south", "india-andhra-pradesh"),
    "NPKunta": ("south", "india-andhra-pradesh"),
    "Simhadri": ("south", "india-andhra-pradesh"),
    "RGDM": ("south", "india-telangana"),
}
SUM = "SUM"
CANONICAL = {name.lower(): name for name in STATIONS}

TITLE = "Emergency TRAS Down"
END = re.compile(r"\n\s*10\s*\.|Significant information|\nNote")
# From November 2026 the last line reads "down to each Pooling station" in place of SUM.
NAME = re.compile(
    rf"(?i)(?<![a-z])(?:({'|'.join(STATIONS)})(?![a-hj-z])(?:[ _]{{0,2}}(\d)(?=\s|$))?|(SUM|each Pooling station)\b)"
)
# NIL, also with its Hindi word or garbled, is a zero. The width stays, because columns count.
NIL = re.compile(r"\S*\s?/\s?N?IL(?!\w)")
VALUE = r"(?:श\s*)?(NIL|IL|-?\d+(?:\.+\d+)?|\.\d+|-{1,2}|à)"
FOUR = re.compile(r"(?<=\s)" + rf"{VALUE}\s+" * 3 + VALUE + r"(?=\s|$)")
TWO = re.compile(r"(?<=\s)(\d+)\s+(\d+\.\d+)\s*$")

FILE_DAY = re.compile(r"(\d{2})\.(\d{2})\.(\d{4})_NLDC_REMC_REPORT")
REPORTED = re.compile(r"Date of reporting:\s*(\d{1,2})[-/. ]([A-Za-z]{3})[a-z]*[-/. ](\d{2})(\d{2})?\b")

# Slack over MW x 24 h: the MW are rounded, and so are the lines in whole GWh.
SLACK = 1.15
ROUNDING_GWH = 0.06

# Wind MW, wind GWh, solar MW, solar GWh.
Figures = list[float]


def operating_day(filename: str, text: str) -> date | None:
    """The file's name has the day. The report itself has the next one."""
    if found := FILE_DAY.match(filename):
        day, month, year = map(int, found.groups())
        return date(year, month, day)
    if found := REPORTED.search(text):
        day, month, first, rest = found.groups()
        year = f"{first}{rest}" if rest else f"20{first}"
        return datetime.strptime(f"{day} {month} {year}", "%d %b %Y").date() - timedelta(days=1)
    return None


def section(text: str) -> str | None:
    start = text.find(TITLE)
    if start < 0:
        return None
    end = END.search(text, start)
    return text[start : end.start() if end else len(text)]


def number(text: str) -> float:
    """A dash is a zero. "0..5" and a minus are slips of the typist."""
    try:
        return abs(float(re.sub(r"\.\.+", ".", text)))
    except ValueError:
        return 0.0


def read_table(table: str) -> list[tuple[str, Figures]]:
    """The lines with their figures. A name and its figures may stand on two lines."""
    table = NIL.sub(lambda nil: "0".rjust(len(nil[0])), table)
    lines = []
    for text in table.splitlines():
        text = f" {text}"
        name = NAME.search(text)
        four = FOUR.search(text, name.end() if name else 0)
        if name or four:
            lines.append((text, name, four))
    names = [label(name) for _, name, _ in lines if name]
    figures = [[number(value) for value in four.groups()] for _, _, four in lines if four]
    if len(names) == len(figures):
        return list(zip(names, figures))
    return by_column(lines)


def label(name: re.Match[str]) -> str:
    if name[3]:
        return SUM
    station = CANONICAL[name[1].lower()]
    return f"{station} {name[2]}" if name[2] else station


def by_column(lines) -> list[tuple[str, Figures]]:
    """For a table in which some lines have one fuel only: its column says which."""
    starts = [(four.start(1), four.start(3)) for _, _, four in lines if four]
    if not starts:
        return []
    wind, solar = (sum(column) / len(starts) for column in zip(*starts))
    rows, waiting = [], None
    for text, name, four in lines:
        figures = [number(value) for value in four.groups()] if four else None
        if name and not figures and (two := TWO.search(text, name.end())):
            pair, at = [float(two[1]), float(two[2])], two.start(1)
            figures = [*pair, 0.0, 0.0] if abs(at - wind) < abs(at - solar) else [0.0, 0.0, *pair]
        if name and figures:
            rows.append((label(name), figures))
        elif name:
            waiting = label(name)
        elif waiting:
            rows.append((waiting, figures))
            waiting = None
    return rows


def possible(mw: float, gwh: float) -> bool:
    return gwh <= mw * 24 / 1000 * SLACK + ROUNDING_GWH


def share_rounding(rows: list[Figures], total: Figures) -> None:
    for power, energy in ((0, 1), (2, 3)):
        lacking = total[energy] - sum(row[energy] for row in rows)
        empty = [row for row in rows if row[energy] == 0 and row[power] > 0]
        mw = sum(row[power] for row in empty)
        if lacking > ROUNDING_GWH and possible(mw, lacking):
            for row in empty:
                row[energy] = lacking * row[power] / mw


def read_report(filename: str, text: str) -> tuple[date, list[tuple[str, Figures]]] | None:
    """The day and its lines, or None without the table."""
    day, table = operating_day(filename, text), section(text)
    if day is None or table is None:
        return None
    stations: dict[str, Figures] = {}
    total = None
    for name, figures in read_table(table):
        if name == SUM:
            total = figures
        else:
            stations.setdefault(name, figures)
    if not stations:
        return None
    if total:
        share_rounding(list(stations.values()), total)
        for fuel, energy in (("wind", 1), ("solar", 3)):
            count = sum(figures[energy] for figures in stations.values())
            if abs(count - total[energy]) > max(1, 0.05 * total[energy]):
                print(f"{day}: the {fuel} lines have {count:.2f} GWh and the sum {total[energy]:.2f}", file=sys.stderr)
    return day, list(stations.items())


def csv_rows(day: date, lines: list[tuple[str, Figures]]) -> list[list[str]]:
    rows = []
    for name, (wind_mw, wind_gwh, solar_mw, solar_gwh) in lines:
        cells = []
        for fuel, mw, gwh in (("wind", wind_mw, wind_gwh), ("solar", solar_mw, solar_gwh)):
            if not possible(mw, gwh):
                print(f"{day}: left out {name}, {fuel}: {gwh:g} GWh at {mw:g} MW", file=sys.stderr)
            cells += [f"{mw:g}", f"{gwh:.4f}" if possible(mw, gwh) else ""]
        rows.append([day.isoformat(), *STATIONS[re.sub(r" \d$", "", name)], *cells])
        rows[-1].insert(2, name)
    return sorted(rows)


def read_text(path: Path) -> str:
    data = path.read_bytes()
    return (gzip.decompress(data) if path.suffix == ".gz" else data).decode(errors="replace")


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        print(__doc__, file=sys.stderr)
        return 2
    days: dict[date, list[list[str]]] = {}
    for path in sorted(Path(argv[1]).glob("*.txt*")):
        try:
            report = read_report(path.name, read_text(path))
        except (OSError, EOFError, ValueError) as err:
            print(f"{path.name}: {err}", file=sys.stderr)
            continue
        # Some days have two copies. The first one counts, as in the first table.
        if report and report[0] not in days:
            days[report[0]] = csv_rows(*report)
    if not days:
        print(f"no table in {argv[1]}", file=sys.stderr)
        return 1
    with open(argv[2], "w", encoding="utf-8", newline="") as file:
        csv.writer(file).writerows([HEADER, *(row for day in sorted(days) for row in days[day])])
    print(f"{len(days)} days, {min(days)} to {max(days)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
