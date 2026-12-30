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

The figures are the report's own, with these exceptions, and stderr names each one but the
rounding:

- Energy that the highest power could not have made in 24 hours is an error, and the field
  stays empty. On 8 July 2026 Neemuch has 463.82 GWh at 128 MW. When a state's errors are
  more than a fifth of what is left, too little is known, and its lines stay out. So they do
  when a station's figures cannot be read and the other lines do not make the sum.
- A regional grid sometimes gives whole GWh, and the last line, the sum, is not rounded.
  What the lines lack goes to its stations with power and no energy, by their power.
- Khandwa and Khavda, neighbours in the table and in different states, are sometimes the
  wrong way round. Khandwa has only solar plants, so wind on its line is the sign of it.
- Khavda's wind and solar are sometimes the wrong way round. It has far more solar.

Some reports repeat figures of an earlier day. Those are kept here, and
src/data/india.json.ts leaves them out.
"""
from __future__ import annotations

import csv
import gzip
import re
import sys
import zlib
from collections.abc import Iterable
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
END = re.compile(r"\n\s*10\s*\.(?!\d)|Significant information|\nNote")
# From November 2026 the last line reads "down to each Pooling station" in place of SUM.
NAME = re.compile(
    rf"(?i)(?<![a-z])(?:({'|'.join(STATIONS)})(?![a-hj-z])(?:[ _]{{0,2}}(\d|I{{2,3}}|IV)(?=\s|$))?|(SUM|each Pooling station)\b)"
)
# NIL, also with its Hindi word or garbled, is a zero. The width stays, because columns count.
NIL = re.compile(r"\S*\s?/\s?N?IL(?!\w)")
VALUE = r"(?:श\s*)?(NIL|IL|-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.+\d+)?|\.\d+|-{1,2}|à)"
FOUR = re.compile(r"(?<=\s)" + rf"{VALUE}\s+" * 3 + VALUE + r"(?=\s|$)")
TWO = re.compile(r"(?<=\s)(\d{1,3}(?:,\d{3})+|\d+)\s+(\d+\.\d+)\s*$")

FILE_DAY = re.compile(r"(\d{2})\.(\d{2})\.(\d{4})_NLDC_REMC_REPORT")
REPORTED = re.compile(r"Date of reporting:\s*(\d{1,2})[-/. ]([A-Za-z]{3})[a-z]*[-/. ](\d{2})(\d{2})?\b")

# Slack over MW x 24 h: the MW are rounded, and so are the lines in whole GWh.
SLACK = 1.15
ROUNDING_GWH = 0.06
# The most that rounding to a whole GWh takes from a line.
HALF_GWH = 0.5
# Khavda's wind never had more power than this, but for two days with solar's figures.
KHAVDA_WIND_MW = 1000
# A state's errors against the energy of its other lines.
MOST_LEFT_OUT = 0.2

ROMAN = {"II": "2", "III": "3", "IV": "4"}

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
        return abs(float(re.sub(r"\.\.+", ".", text.replace(",", ""))))
    except ValueError:
        return 0.0


def warn(day: date, text: str) -> None:
    print(f"{day}: {text}", file=sys.stderr)


def read_table(table: str, day: date) -> list[tuple[str, Figures | None]]:
    """The lines with their figures, or None for a station without any that can be read.
    A name and its figures may stand on two lines."""
    table = NIL.sub(lambda nil: "0".rjust(len(nil[0])), table)
    lines = []
    for text in table.splitlines():
        text = f" {text}"
        name = NAME.search(text)
        station, end = (label(name), name.end()) if name else (None, 0)
        four = FOUR.search(text, end)
        if name and name[2] and not four:
            four = FOUR.search(text, name.end(1))
            if four or (TWO.search(text, name.end(1)) and not TWO.search(text, end)):
                # The digit is the first figure, not a part of the name.
                station, end = CANONICAL[name[1].lower()], name.end(1)
        if four and not name and (other := re.search(r"[A-Za-z]{3,}.*", text[: four.start()])):
            warn(day, f"unknown station {other[0].strip()}, left out")
        elif name or four:
            lines.append((text, station, end, four))
    names = [station for _, station, _, _ in lines if station]
    figures = [[number(value) for value in four.groups()] for *_, four in lines if four]
    if len(names) == len(figures):
        return list(zip(names, figures))
    return by_column(lines)


def place(station: str) -> tuple[str, str]:
    """The regional grid and the state."""
    return STATIONS[re.sub(r" \d$", "", station)]


def label(name: re.Match[str]) -> str:
    if name[3]:
        return SUM
    station = CANONICAL[name[1].lower()]
    part = name[2] and name[2].upper()
    return f"{station} {ROMAN.get(part, part)}" if part else station


def by_column(lines) -> list[tuple[str, Figures | None]]:
    """For a table in which some lines have one fuel only: its column says which. A station
    whose figures cannot be read has an empty list, and one with a bare name None."""
    starts = [(four.start(1), four.start(3)) for *_, four in lines if four]
    if not starts:
        return []
    wind, solar = (sum(column) / len(starts) for column in zip(*starts))
    rows, waiting = [], None
    for text, station, end, four in lines:
        figures = [number(value) for value in four.groups()] if four else None
        if station and not figures and (two := TWO.search(text, end)):
            pair, at = [number(two[1]), number(two[2])], two.start(1)
            figures = [*pair, 0.0, 0.0] if abs(at - wind) < abs(at - solar) else [0.0, 0.0, *pair]
        if station:
            if waiting:
                rows.append((waiting, None))
            garbled = not figures and re.search(r"\d", text[end:])
            waiting = None if figures or garbled else station
            if not waiting:
                rows.append((station, figures or []))
        elif waiting:
            rows.append((waiting, figures))
            waiting = None
    return [*rows, (waiting, None)] if waiting else rows


def possible(mw: float, gwh: float) -> bool:
    return gwh <= mw * 24 / 1000 * SLACK + ROUNDING_GWH


def share_rounding(stations: dict[str, Figures], total: Figures) -> None:
    for power, energy in ((0, 1), (2, 3)):
        lacking = total[energy] - sum(figures[energy] for figures in stations.values())
        rounded = [
            grid for grid in ("north", "west", "south")
            if all(figures[energy].is_integer() for name, figures in stations.items() if place(name)[0] == grid)
        ]
        empty = [
            figures for name, figures in stations.items()
            if place(name)[0] in rounded and figures[energy] == 0 and figures[power] > 0
        ]
        mw = sum(figures[power] for figures in empty)
        if ROUNDING_GWH < lacking <= HALF_GWH * len(empty) and possible(mw, lacking):
            for figures in empty:
                figures[energy] = lacking * figures[power] / mw


def reaches(rows: Iterable[Figures], total: Figures, power: int, energy: int) -> bool:
    """Whether the lines make the sum. A line that cannot be right proves nothing."""
    rows = list(rows)
    count = sum(row[energy] for row in rows)
    return all(possible(row[power], row[energy]) for row in rows) and abs(total[energy] - count) <= ROUNDING_GWH


def mend(day: date, stations: dict[str, Figures]) -> None:
    """Put right the two mix-ups of the report that the docstring names."""
    khandwa, khavda = stations.get("Khandwa"), stations.get("Khavda")
    if not khandwa or not khavda:
        return
    if khandwa[0] > 0 and khandwa[0] + khandwa[2] > khavda[0] + khavda[2]:
        warn(day, "Khandwa and Khavda changed places")
        khandwa, khavda = khavda, khandwa
        stations.update(Khandwa=khandwa, Khavda=khavda)
    if khavda[0] > max(KHAVDA_WIND_MW, khavda[2]):
        warn(day, "Khavda's wind and solar changed places")
        stations["Khavda"] = [*khavda[2:], *khavda[:2]]


def read_report(filename: str, text: str) -> tuple[date, list[tuple[str, Figures]]] | None:
    """The day and its lines, or None without the table."""
    day, table = operating_day(filename, text), section(text)
    if day is None or table is None:
        return None
    found: dict[str, list[Figures]] = {}
    unread: list[str] = []
    bare: list[str] = []
    total = None
    for name, figures in read_table(table, day):
        if name == SUM:
            total = figures
        elif not figures:
            (bare if figures is None else unread).append(name)
        elif figures not in found.setdefault(name, []):
            found[name].append(figures)
    if not found:
        return None
    for name, several in found.items():
        if len(several) > 1:
            warn(day, f"{len(several)} lines for {name}, added up")
    stations = {name: [sum(column) for column in zip(*several)] for name, several in found.items()}
    unread += [name for name in bare if name not in stations]
    if total:
        share_rounding(stations, total)
        for fuel, energy in (("wind", 1), ("solar", 3)):
            count = sum(figures[energy] for figures in stations.values())
            if abs(count - total[energy]) > max(1, 0.05 * total[energy]):
                warn(day, f"the {fuel} lines have {count:.2f} GWh and the sum {total[energy]:.2f}")
        if all(reaches(stations.values(), total, power, energy) for power, energy in ((0, 1), (2, 3))):
            unread = []  # The sum is reached without them, so nothing was cut there.
    mend(day, stations)
    for name in unread:
        warn(day, f"no figures for {name}, left out {place(name)[1]}")
    unknown = {place(name)[1] for name in unread}
    return day, [(name, figures) for name, figures in stations.items() if place(name)[1] not in unknown]


def csv_rows(day: date, lines: list[tuple[str, Figures]]) -> list[list[str]]:
    rows = []
    kept: dict[str, float] = {}
    left_out: dict[str, float] = {}
    for name, (wind_mw, wind_gwh, solar_mw, solar_gwh) in lines:
        grid, state = place(name)
        cells = []
        for fuel, mw, gwh in (("wind", wind_mw, wind_gwh), ("solar", solar_mw, solar_gwh)):
            fits = possible(mw, gwh)
            if not fits:
                warn(day, f"left out {name}, {fuel}: {gwh:g} GWh at {mw:g} MW")
            part = kept if fits else left_out
            part[state] = part.get(state, 0) + gwh
            cells += [f"{mw:g}", f"{gwh:.4f}" if fits else ""]
        rows.append([day.isoformat(), grid, name, state, *cells])
    unknown = {state for state, gwh in left_out.items() if gwh > MOST_LEFT_OUT * kept.get(state, 0)}
    for state in sorted(unknown):
        warn(day, f"left out {state}, too much of it is wrong")
    return sorted(row for row in rows if row[3] not in unknown)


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
        except (OSError, EOFError, ValueError, zlib.error) as err:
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
