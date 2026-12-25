#!/usr/bin/env python3
"""Copy an append-only relay CSV over the committed one only if it loses nothing.

Usage: accept_append_only.py [--key COLUMN,...] SRC DST

abed's relay fetchers (CAMMESA, CENACE, PREPA) only ever append rows. A relay
copy is accepted when it has the same header as the committed file and contains
every committed data line; otherwise the committed file stays as it is, so a
re-seeded or truncated relay file can never rewind the dashboard's series.

With --key, a committed line is there when the relay copy has a line with the
same values in these columns. It is for a table that is made anew from all its
sources each time, where a corrected report changes an old line.

A missing DST is accepted outright. Always exits 0: a refusal is logged, not a
failure of the pull, so one source cannot hold the other relay files back.
"""
from __future__ import annotations

import argparse
import csv
import shutil
import sys
from pathlib import Path
from typing import Sequence


def read_lines(path: Path) -> list[str]:
    return [line.rstrip("\r\n") for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def keys(lines: list[str], columns: Sequence[str]) -> list[str]:
    """What tells each data line of a file from the others: the line itself, or its values in `columns`."""
    if not columns:
        return lines[1:]
    return [",".join(row[column] or "" for column in columns) for row in csv.DictReader(lines)]


def decide(src: Path, dst: Path, key: Sequence[str] = ()) -> tuple[bool, str]:
    if not src.exists():
        return False, f"{src} missing"
    new = read_lines(src)
    if not new:
        return False, f"{src} is empty"
    if not dst.exists():
        return True, f"{dst} absent - taking {len(new) - 1} rows"
    old = read_lines(dst)
    if old and old[0] != new[0]:
        return False, f"header changed: {old[0]!r} -> {new[0]!r}"
    have = set(keys(new, key))
    lost = [row for row in keys(old, key) if row not in have]
    if lost:
        return False, f"relay copy drops {len(lost)} committed row(s), first {lost[0]!r}"
    changed = set(new) - set(old)
    if not changed:
        return False, "no new rows"
    return True, f"{len(changed)} new or changed row(s)"


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--key", metavar="COLUMN,...", type=lambda names: names.split(","), default=[])
    parser.add_argument("src", type=Path)
    parser.add_argument("dst", type=Path)
    args = parser.parse_args(argv[1:])
    ok, why = decide(args.src, args.dst, args.key)
    if ok:
        shutil.copyfile(args.src, args.dst)
        print(f"accept {args.dst.name}: {why}")
    else:
        print(f"keep committed {args.dst.name}: {why}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
