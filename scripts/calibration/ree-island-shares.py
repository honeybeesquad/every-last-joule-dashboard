#!/usr/bin/env python3
"""Measure Red Eléctrica's (REE's) charts of the renewable output that Spain's islands could not take.

REE's monthly document "Porcentaje de energía renovable no integrable en los sistemas no
peninsulares" has a bar chart for each island system and no figures. The charts are vector
drawings, so the height of a bar can be measured: three editions agree to 0.03 percentage points
for the Canary Islands.

    curl -o shares.pdf "https://api.esios.ree.es/documents/3916/download?locale=es"
    python3 scripts/calibration/ree-island-shares.py shares.pdf

prints one line per system and month: the total, the part for limits in the grid ("RRTT") and
the part for balance, in per cent. src/data/spain-island-losses.json.ts holds the totals of the
Canary Islands. The firewall refuses requests at random with a 403: ask again after a while.

Needs poppler's pdfinfo, pdftocairo and pdftotext (24.02 was used), and nothing else.
"""

import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

TITLE = re.compile(r"PORCENTAJE DE ENERGÍA RENOVABLE NO INTEGRABLE EN EL SISTEMA - (.+)")
NUMBER = re.compile(r"-?\d+\.?\d*(?:e-?\d+)?")
# The legend repeats the colours in short marks, so a series has to be wider than that (points).
CHART_WIDTH = 60


def run(*command):
    return subprocess.run(command, check=True, capture_output=True, text=True).stdout


def rgb(colour):
    """'rgb(1.6%, 42%, 73.7%)' as whole per cents, or None."""
    parts = re.findall(r"([\d.]+)%", colour or "")
    return tuple(round(float(p)) for p in parts) if len(parts) == 3 else None


def subpaths(path):
    """The corner points of each part of an SVG path, on the page."""
    matrix = re.match(r"matrix\((.*)\)", path.get("transform") or "")
    a, b, c, d, e, f = map(float, matrix[1].split(",")) if matrix else (1, 0, 0, 1, 0, 0)
    parts = []
    for command, arguments in re.findall(r"([MLCHVZ])([^MLCHVZ]*)", path.get("d") or ""):
        values = [float(v) for v in NUMBER.findall(arguments)]
        if command == "M":
            parts.append([])
        for x, y in zip(values[::2], values[1::2]):
            parts[-1].append((a * x + c * y + e, b * x + d * y + f))
    return [part for part in parts if part]


class Shape:
    def __init__(self, path):
        self.fill, self.stroke = rgb(path.get("fill")), rgb(path.get("stroke"))
        self.parts = subpaths(path)
        points = [point for part in self.parts for point in part]
        xs, ys = [x for x, _ in points], [y for _, y in points]
        self.empty = not points
        if points:
            self.top, self.bottom, self.width = min(ys), max(ys), max(xs) - min(xs)

    def is_grid_bar(self):
        return self.fill and self.fill[2] > 70 and self.fill[0] < 30 and self.width > CHART_WIDTH

    def is_balance_bar(self):
        return self.fill and self.fill[1] > 60 and self.fill[2] < 35 and self.width > CHART_WIDTH / 2

    def is_axis(self):
        return self.stroke == (85, 85, 85) and self.bottom - self.top < 0.02 and self.width > 300

    def is_total_line(self):
        return self.stroke == (65, 65, 65) and self.width > 300


def height(shapes, x, axis):
    """The height of the bar over x, in points. Bars end on the axis or on each other."""
    for shape in shapes:
        for part in shape.parts:
            xs, ys = [px for px, _ in part], [py for _, py in part]
            if min(xs) <= x <= max(xs) and max(ys) <= axis + 0.5:
                return max(ys) - min(ys)
    return 0.0


def measure_page(pdf, page, svg):
    run("pdftocairo", "-svg", "-f", page, "-l", page, pdf, svg)
    shapes = [Shape(path) for path in ET.parse(svg).iter("{http://www.w3.org/2000/svg}path")]
    shapes = [shape for shape in shapes if not shape.empty]
    words = [
        (float(x0), float(y0), float(x1), float(y1), word)
        for x0, y0, x1, y1, word in re.findall(
            r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)</word>',
            run("pdftotext", "-bbox", "-f", page, "-l", page, pdf, "-"),
        )
    ]
    lines = {}
    for x0, y0, _, _, word in words:
        lines.setdefault(round(y0), []).append((x0, word))
    titles = []
    for y, line in sorted(lines.items()):
        title = TITLE.match(" ".join(word for _, word in sorted(line)))
        if title:
            titles.append((y, title[1]))

    for (top, system), bottom in zip(titles, [y for y, _ in titles[1:]] + [float("inf")]):
        chart = [shape for shape in shapes if top < shape.top and shape.bottom < bottom]
        # Points of height per percentage point, from the first and the last label of the scale.
        scale = sorted(
            (float(word[:-1]), (y0 + y1) / 2)
            for _, y0, _, y1, word in words
            if re.fullmatch(r"\d+(\.\d+)?%", word) and top < y0 < bottom
        )
        per_point = (scale[-1][0] - scale[0][0]) / (scale[0][1] - scale[-1][1])
        axis = max(shape.bottom for shape in chart if shape.is_axis())
        total = [point for shape in chart if shape.is_total_line() for part in shape.parts for point in part]
        months = sorted(
            ((x0 + x1) / 2, word)
            for x0, y0, x1, _, word in words
            if re.fullmatch(r"[a-z]{3}-\d\d", word) and top < y0 < bottom
        )
        for x, month in months:
            _, y = min(total, key=lambda point: abs(point[0] - x))
            yield (
                system,
                month,
                (axis - y) * per_point,
                height([s for s in chart if s.is_grid_bar()], x, axis) * per_point,
                height([s for s in chart if s.is_balance_bar()], x, axis) * per_point,
            )


def main(pdf):
    pages = int(re.search(r"Pages:\s+(\d+)", run("pdfinfo", pdf))[1])
    print("system\tmonth\ttotal\tgrid\tbalance")
    with tempfile.TemporaryDirectory() as folder:
        for page in range(1, pages + 1):
            for system, month, *shares in measure_page(pdf, str(page), f"{folder}/{page}.svg"):
                print(system, month, *(f"{share:.2f}" for share in shares), sep="\t")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
