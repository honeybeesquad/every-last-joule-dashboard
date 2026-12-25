"""unittest for merge_days.py. CI has no pytest; tests/accept-append-only.test.ts
runs this file.
"""

from __future__ import annotations

import importlib.util
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("merge_days", HERE / "merge_days.py")
assert spec and spec.loader
merge_days = importlib.util.module_from_spec(spec)
spec.loader.exec_module(merge_days)

HEADER = "date,entity_name,solar_curtailed_gwh"
MONDAY = ["2026-12-14,Gujarat,3.1", "2026-12-14,KHAVDA,0"]
TUESDAY = ["2026-12-15,Gujarat,2.4", "2026-12-15,KHAVDA,0"]
WEDNESDAY = ["2026-12-16,Gujarat,0", "2026-12-16,KHAVDA,0.5"]


class MergeDays(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.src = Path(self.tmp.name) / "src.csv"
        self.dst = Path(self.tmp.name) / "dst.csv"
        self.write(self.dst, HEADER, *MONDAY, *TUESDAY)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def write(self, path: Path, *lines: str) -> None:
        path.write_text("\n".join(lines) + "\n")

    def merged(self, *relay: str) -> list[str]:
        self.write(self.src, *relay)
        self.assertEqual(merge_days.main(["x", str(self.src), str(self.dst)]), 0)
        header, *lines = self.dst.read_text().splitlines()
        self.assertEqual(header, HEADER)
        return lines

    def test_adds_new_days(self) -> None:
        self.assertEqual(self.merged(HEADER, *MONDAY, *TUESDAY, *WEDNESDAY), MONDAY + TUESDAY + WEDNESDAY)

    def test_keeps_the_days_that_the_relay_lacks(self) -> None:
        self.assertEqual(self.merged(HEADER, *WEDNESDAY), MONDAY + TUESDAY + WEDNESDAY)
        self.assertEqual(self.merged(HEADER, *TUESDAY), MONDAY + TUESDAY + WEDNESDAY)

    def test_takes_a_corrected_day_whole(self) -> None:
        corrected = ["2026-12-14,Gujarat,3.3", "2026-12-14,Khavda PS,0"]
        self.assertEqual(self.merged(HEADER, *corrected, *TUESDAY), corrected + TUESDAY)

    def test_refuses_another_header(self) -> None:
        self.assertEqual(self.merged("date,entity_name,solar_mw", *WEDNESDAY), MONDAY + TUESDAY)

    def test_leaves_out_a_row_cut_off_in_its_date_or_with_a_day_to_come(self) -> None:
        for bad in ("2026-12-1", "2999-01-05,Gujarat,3.1"):
            self.assertEqual(self.merged(HEADER, *MONDAY, *TUESDAY, bad), MONDAY + TUESDAY)

    def test_refuses_a_copy_that_cannot_be_read(self) -> None:
        self.src.write_bytes(f"{HEADER}\n2026-12-16,".encode() + b"\xff\n")
        for src in (self.src, self.src.with_name("missing.csv")):
            self.assertEqual(merge_days.main(["x", str(src), str(self.dst)]), 0)
            self.assertEqual(self.dst.read_text().splitlines(), [HEADER, *MONDAY, *TUESDAY])

    def test_an_empty_copy_changes_nothing(self) -> None:
        self.assertEqual(self.merged(HEADER), MONDAY + TUESDAY)
        self.assertEqual(self.merged(""), MONDAY + TUESDAY)

    def test_takes_the_copy_when_no_file_is_committed(self) -> None:
        self.dst.unlink()
        self.assertEqual(self.merged(HEADER, *TUESDAY), TUESDAY)


if __name__ == "__main__":
    unittest.main()
