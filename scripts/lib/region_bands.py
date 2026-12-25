"""The rows whose ± band is not their tier's, read from src/lib/uncertainty.ts."""

from __future__ import annotations

import re
from pathlib import Path

UNCERTAINTY_TS = Path(__file__).resolve().parents[2] / "src" / "lib" / "uncertainty.ts"
_TABLE_RE = re.compile(r"const REGION_FRACTION\b[^=]*= \{(?P<rows>.*?)\n\};", re.DOTALL)
_ROW_RE = re.compile(r'^\s*"?(?P<id>[a-z0-9-]+)"?:\s*(?P<fraction>[0-9.]+),', re.MULTILINE)


def load_region_fractions(path: Path = UNCERTAINTY_TS) -> dict[str, float]:
    """{region_id: fraction}. A row that is not in it takes its tier's default."""
    table = _TABLE_RE.search(path.read_text(encoding="utf-8"))
    if table is None:
        raise ValueError(f"{path} has no REGION_FRACTION table")
    return {row["id"]: float(row["fraction"]) for row in _ROW_RE.finditer(table["rows"])}
