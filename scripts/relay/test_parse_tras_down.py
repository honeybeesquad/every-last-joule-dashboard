"""unittest for parse_tras_down.py. CI has no pytest; tests/accept-append-only.test.ts
runs this file.
"""

from __future__ import annotations

import contextlib
import csv
import gzip
import importlib.util
import io
import tempfile
import unittest
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("parse_tras_down", HERE / "parse_tras_down.py")
assert spec and spec.loader
parser = importlib.util.module_from_spec(spec)
spec.loader.exec_module(parser)

NAME = "20.11.2026_NLDC_REMC_REPORT_120.txt"


def line(name: str, *figures: str) -> str:
    return f"      {name:<30}" + "".join(f"  {figure:>10}" for figure in figures)


def report(*lines: str) -> str:
    first = line("गुजर त / Bhadla", "9", "9.00", "9", "9.00")
    return "\n".join(["VRE Curtailment Details", first, "9. Emergency TRAS Down in VRE", *lines, "10. Significant information", first])


class ParseTrasDown(unittest.TestCase):
    def read(self, *lines: str, name: str = NAME):
        self.notes = io.StringIO()
        with contextlib.redirect_stderr(self.notes):
            day, rows = parser.read_report(name, report(*lines))
            self.day = day
            return {row[2]: row[4:] for row in parser.csv_rows(day, rows)}

    def test_reads_the_second_table_only(self) -> None:
        rows = self.read(
            line("NR ISTS  भ दल 2 / Bhadla2", "0", "0.00", "1579", "5.27", "TRAS Down from NLDC"),
            line("भुर्_2 / Bhuj_2", "26", "0.088", "0", "0.00", "--"),
            line("SUM", "26", "0.09", "1579", "5.27"),
        )
        self.assertEqual(self.day, date(2026, 11, 20))
        self.assertEqual(rows, {"Bhadla 2": ["0", "0.0000", "1579", "5.2700"], "Bhuj 2": ["26", "0.0880", "0", "0.0000"]})
        self.assertEqual(self.notes.getvalue(), "")

    def test_finds_figures_on_another_line_than_the_name(self) -> None:
        rows = self.read(
            line("WR ISTS  गांि र / GANDHAR", "--"),
            line("", "0", "0.00", "207", "0.38"),
            line("", "0", "0.00", "92", "0.18", "--"),
            line("NTPC_RGDM_FSP"),
            line("प वगड / Pavagada", "0", "0.00", "426", "1.00", "--"),
        )
        self.assertEqual({name: row[3] for name, row in rows.items()}, {"Gandhar": "0.3800", "RGDM": "0.1800", "Pavagada": "1.0000"})

    def test_reads_nil_and_dashes_as_zero(self) -> None:
        rows = self.read(line("करूर / Karur", "शून्य/NIL", "शून्य/NIL", "12", "0.03"), line("कोप्पल / KOPPAL", "--", "--", "-15", "0..04"))
        self.assertEqual(rows, {"Karur": ["0", "0.0000", "12", "0.0300"], "Koppal": ["0", "0.0000", "15", "0.0400"]})

    def test_puts_a_single_pair_in_the_fuel_of_its_column(self) -> None:
        rows = self.read(
            line("Bhadla", "0", "0.00", "606", "1.12"),
            line("Bachau", "428", "0.85"),
            line("Khavda", "", "", "108", "0.20"),
        )
        close = self.read(line("Bhadla", "0", "0.00", "606", "1.12"), "  Bachau  4  0.02", line("Khavda", "", "", "1,579", "5.27"))
        self.assertEqual(close["Bachau"], ["4", "0.0200", "0", "0.0000"])
        self.assertEqual(close["Khavda"], ["0", "0.0000", "1579", "5.2700"])
        self.assertEqual(rows["Bachau"], ["428", "0.8500", "0", "0.0000"])
        self.assertEqual(rows["Khavda"], ["0", "0.0000", "108", "0.2000"])

    def test_leaves_out_energy_that_the_power_cannot_make(self) -> None:
        rows = self.read(line("Bhuj", "128", "4.20", "0", "0.00"), line("Khavda", "0", "0.00", "5000", "24.00"))
        self.assertEqual(rows["Bhuj"], ["128", "", "0", "0.0000"])
        self.assertIn("2026-11-20: left out Bhuj, wind: 4.2 GWh at 128 MW", self.notes.getvalue())

    def test_leaves_out_a_state_when_too_much_of_it_is_wrong(self) -> None:
        rows = self.read(
            line("नीमच/Neemuch", "0", "0.00", "128", "463.82"),
            line("Rewa", "0", "0.00", "181", "0.47"),
            line("Khavda", "0", "0.00", "2000", "9.00"),
        )
        self.assertEqual(list(rows), ["Khavda"])
        self.assertIn("left out india-madhya-pradesh", self.notes.getvalue())

    def test_puts_khandwa_and_khavda_back(self) -> None:
        rows = self.read(line("Khandwa", "307", "1.30", "5065", "23.79"), line("Khavda", "22", "0.10", "0", "0.00"))
        self.assertEqual(rows["Khavda"], ["307", "1.3000", "5065", "23.7900"])
        self.assertEqual(rows["Khandwa"], ["22", "0.1000", "0", "0.0000"])
        rows = self.read(line("Khandwa", "0", "0.00", "452", "1.39"), line("Khavda", "0", "0.00", "126", "0.34"))
        self.assertEqual(rows["Khandwa"][2], "452")

    def test_puts_the_fuels_of_khavda_back(self) -> None:
        rows = self.read(line("Khandwa", "0", "0.00", "17", "0.04"), line("Khavda", "3833", "9.37", "185", "0.27"))
        self.assertEqual(rows["Khavda"], ["185", "0.2700", "3833", "9.3700"])

    def test_names_a_station_it_does_not_know(self) -> None:
        rows = self.read(line("Bhadla", "0", "0.00", "606", "1.12"), line("Newstation", "0", "0.00", "500", "1.00"))
        self.assertEqual(list(rows), ["Bhadla"])
        self.assertIn("unknown station Newstation, left out", self.notes.getvalue())

    def test_shares_what_rounding_took_by_power(self) -> None:
        rows = self.read(
            line("Bhadla", "0", "0", "1220", "5"),
            line("Fatehgarh 1", "0", "0", "300", "0"),
            line("Fatehgarh 4", "0", "0", "100", "0"),
            line("Ramgarh", "0", "0", "0", "0"),
            line("each Pooling station", "0", "0", "1620", "5.8"),
        )
        self.assertEqual([row[3] for row in rows.values()], ["5.0000", "0.6000", "0.2000", "0.0000"])

    def test_does_not_share_out_what_rounding_cannot_have_taken(self) -> None:
        exact = self.read(
            line("Bhadla", "0", "0", "1220", "5.12"),
            line("Ramgarh", "0", "0", "100", "0"),
            line("SUM", "0", "0", "1320", "5.40"),
        )
        self.assertEqual(exact["Ramgarh"][3], "0.0000")
        too_much = self.read(
            line("Bhadla", "0", "0", "1220", "5"),
            line("Ramgarh", "0", "0", "100", "0"),
            line("SUM", "0", "0", "1320", "6"),
        )
        self.assertEqual(too_much["Ramgarh"][3], "0.0000")

    def test_leaves_out_a_state_with_a_line_it_cannot_read(self) -> None:
        lines = [line("Bhadla", "0", "0.00", "1x579", "5.27"), line("Bikaner", "0", "0.00", "606", "1.12"), line("Bhuj", "26", "0.09", "0", "0.00")]
        self.assertEqual(list(self.read(*lines)), ["Bhuj"])
        self.assertIn("no figures for Bhadla, left out india-rajasthan", self.notes.getvalue())
        self.assertEqual(list(self.read(*lines, line("SUM", "26", "0.09", "2185", "6.39"))), ["Bhuj"])
        self.assertEqual(list(self.read(*lines, line("SUM", "26", "0.09", "606", "1.12"))), ["Bikaner", "Bhuj"])

    def test_reads_a_comma_in_a_number(self) -> None:
        self.assertEqual(self.read(line("Bhadla", "0", "0.00", "1,579", "5.27"))["Bhadla"][2:], ["1579", "5.2700"])

    def test_tells_a_first_figure_from_the_number_of_a_station(self) -> None:
        rows = self.read("  Bhadla  5  0.02  606  1.12", "  Bhadla 2  5  0.02  606  1.12", "  Bikaner II  0  0.00  7  0.01")
        self.assertEqual(rows, {
            "Bhadla": ["5", "0.0200", "606", "1.1200"],
            "Bhadla 2": ["5", "0.0200", "606", "1.1200"],
            "Bikaner 2": ["0", "0.0000", "7", "0.0100"],
        })

    def test_adds_up_two_lines_of_one_station(self) -> None:
        rows = self.read(line("Neemuch", "0", "0.00", "700", "2.00"), line("Neemuch", "0", "0.00", "900", "3.00"))
        self.assertEqual(rows["Neemuch"][2:], ["1600", "5.0000"])
        self.assertIn("2 lines for Neemuch, added up", self.notes.getvalue())
        again = [line("Neemuch", "0", "0.00", mw, gwh) for mw, gwh in (("700", "2.00"), ("900", "3.00"), ("700", "2.00"))]
        self.assertEqual(self.read(*again)["Neemuch"][2:], ["1600", "5.0000"])

    def test_keeps_a_state_when_a_name_is_printed_twice_and_has_figures(self) -> None:
        rows = self.read(line("Bhadla"), line("Bhadla", "0", "0.00", "606", "1.12"), line("Bikaner", "0", "0.00", "606", "1.13"))
        self.assertEqual(sorted(rows), ["Bhadla", "Bikaner"])
        rows = self.read(line("Bhadla", "0", "0.00", "6x6", "1.12"), line("Bhadla", "0", "0.00", "606", "1.12"), line("Bhuj", "0", "0.00", "6", "0.02"))
        self.assertEqual(list(rows), ["Bhuj"])

    def test_takes_the_sum_as_proof_only_when_the_lines_make_it(self) -> None:
        short = self.read(
            line("Karur", "0", "0.00", "2x0", "0.40"), line("Pugalur", "0", "0.00", "0", "0.00"),
            line("Bhadla", "0", "0.00", "606", "1.12"), line("SUM", "0", "0.00", "806", "1.52"),
        )
        self.assertEqual(list(short), ["Bhadla"])
        wrong = self.read(
            line("Bhadla", "0", "0.00", "1x579", "5.27"), line("Bikaner", "0", "0.00", "606", "1.12"),
            line("Neemuch", "0", "0.00", "128", "463.82"), line("SUM", "0", "0.00", "2313", "6.80"),
        )
        self.assertEqual(wrong, {})

    def test_reads_on_after_a_line_that_starts_with_ten(self) -> None:
        rows = self.read(line("Bikaner"), line("", "10.4", "0.05", "500", "1.00"), line("Pavagada", "0", "0.00", "426", "1.00"))
        self.assertEqual(sorted(rows), ["Bikaner", "Pavagada"])

    def test_says_when_the_lines_do_not_make_the_sum(self) -> None:
        self.read(line("Bhadla", "0", "0.00", "606", "1.12"), line("SUM", "0", "0.00", "2606", "5.12"))
        self.assertIn("the solar lines have 1.12 GWh and the sum 5.12", self.notes.getvalue())

    def test_takes_the_day_before_the_report_without_a_date_in_the_name(self) -> None:
        text = "Date of reporting: 01-Jul-25\n" + report(line("Bhadla", "0", "0.00", "606", "1.12"))
        self.assertEqual(parser.read_report("website_file_433.txt", text)[0], date(2025, 6, 30))

    def test_writes_one_table_of_all_reports(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            texts, out = Path(tmp) / "texts", Path(tmp) / "out.csv"
            texts.mkdir()
            old, new = (report(line("Bhadla", "0", "0.00", "606", gwh)) for gwh in ("1.12", "2.24"))
            (texts / "02.01.2027_NLDC_REMC_REPORT_1.txt").write_text(new)
            (texts / f"{NAME}.gz").write_bytes(gzip.compress(old.encode()))
            (texts / "20.11.2026_NLDC_REMC_REPORT_9.txt").write_text(new)  # a second copy
            (texts / "01.01.2025_NLDC_REMC_REPORT_1.txt").write_text("VRE Curtailment Details")
            (texts / "03.01.2027_NLDC_REMC_REPORT_1.txt.gz").write_bytes(b"not gzip")
            damaged = bytearray(gzip.compress(new.encode()))
            damaged[10:40] = b"\xff" * 30
            (texts / "04.01.2027_NLDC_REMC_REPORT_1.txt.gz").write_bytes(damaged)
            with contextlib.redirect_stderr(io.StringIO()) as notes, contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(parser.main(["x", str(texts), str(out)]), 0)
            self.assertIn("03.01.2027", notes.getvalue())
            self.assertIn("04.01.2027", notes.getvalue())
            header, *rows = csv.reader(io.StringIO(out.read_text()))
        self.assertEqual(header, parser.HEADER)
        self.assertEqual(rows, [
            ["2026-11-20", "north", "Bhadla", "india-rajasthan", "0", "0.0000", "606", "1.1200"],
            ["2027-01-02", "north", "Bhadla", "india-rajasthan", "0", "0.0000", "606", "2.2400"],
        ])

    def test_fails_without_any_table(self) -> None:
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(parser.main(["x", tmp, f"{tmp}/out.csv"]), 1)
            self.assertFalse(Path(tmp, "out.csv").exists())


if __name__ == "__main__":
    unittest.main()
