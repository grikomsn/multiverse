# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["fonttools[woff]==4.60.1", "pillow==12.0.0", "numpy==2.3.4", "scikit-image==0.25.2", "scipy==1.16.3"]
# ///
"""The handwriting of /consulting: a small web font, and the way a pen moves through each letter.

The font is "Covered By Your Grace" by Kimberly Geswein (SIL OFL 1.1). This script writes, into
apps/web/src/data/hand/:

  hand.woff2   the letters that the page needs. The font has a name of its own in the file,
               because it is a changed version.
  hand.json    for each letter, the line that a pen draws through its middle, in thousandths of
               an em, and how wide the brush must be to cover the letter. `scripts/pen.ts` moves
               that brush, and the letter of the font is the mask.
  OFL.txt      the license.

    uv run scripts/make-hand.py

Run it again only to change the font or the letters. Commit what it writes.
"""

import io
import json
import math
import urllib.request
from pathlib import Path

import numpy as np
from fontTools import subset
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont
from skimage.morphology import skeletonize
from scipy.ndimage import distance_transform_edt, label

SOURCE = "https://raw.githubusercontent.com/google/fonts/main/ofl/coveredbyyourgrace/"
OUT = Path(__file__).parent.parent / "apps/web/src/data/hand"
CHARS = "".join(map(chr, range(0x21, 0x7F))) + "áàâäãåæçéèêëíìîïñóòôöõøœßúùûü’‘“”–—…€£"
PX = 400  # one em, in pixels
# A hand starts these with the bowl, and the way from the top left would start with the stem.
BACKWARDS = set("aegq9@")

Point = tuple[int, int]


def neighbours(p: Point, pixels: set[Point]) -> list[Point]:
    y, x = p
    straight = [(y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)]
    found = [q for q in straight if q in pixels]
    for dy, dx in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
        q = (y + dy, x + dx)
        # A step over a corner counts only where there is no way around it.
        if q in pixels and (y + dy, x) not in pixels and (y, x + dx) not in pixels:
            found.append(q)
    return found


def edges_of(pixels: set[Point]) -> list[list[Point]]:
    """The lines between the ends and the crossings of a skeleton."""
    nodes = {p for p in pixels if len(neighbours(p, pixels)) != 2}
    edges: list[list[Point]] = []
    used: set[tuple[Point, Point]] = set()
    for node in nodes:
        for step in neighbours(node, pixels):
            if (node, step) in used:
                continue
            line = [node, step]
            used.add((node, step))
            while line[-1] not in nodes:
                ways = [q for q in neighbours(line[-1], pixels) if q != line[-2]]
                if not ways:
                    break
                line.append(ways[0])
            used.add((line[-1], line[-2]))
            edges.append(line)
    seen = {p for line in edges for p in line} | nodes
    # What is left are rings, such as an "o". A hand starts one at the top and goes left.
    while rest := pixels - seen:
        start = min(rest, key=lambda p: (p[0], -p[1]))
        line = [start]
        ways = sorted(neighbours(start, pixels), key=lambda p: p[1])
        while ways:
            line.append(ways[0])
            seen.add(ways[0])
            ways = [q for q in neighbours(line[-1], pixels) if q not in line[-3:]]
            if line[-1] == start or len(line) > len(pixels) + 2:
                break
            if start in neighbours(line[-1], pixels) and len(line) > 4:
                line.append(start)
                break
        seen.update(line)
        edges.append(line)
    return edges


def length(line: list[Point]) -> float:
    return sum(math.dist(a, b) for a, b in zip(line, line[1:]))


def angle(a: Point, b: Point) -> float:
    return math.atan2(b[0] - a[0], b[1] - a[1])


def strokes_of(edges: list[list[Point]]) -> list[list[Point]]:
    """Joins the lines into strokes: a pen goes straight on where lines cross."""
    left = [e for e in edges if len(e) > 1]
    strokes: list[list[Point]] = []
    cost = lambda p: p[1] + 0.7 * p[0]  # from the top left
    while left:
        ends: dict[Point, int] = {}
        for e in left:
            for p in (e[0], e[-1]):
                ends[p] = ends.get(p, 0) + 1
        free = [p for p, n in ends.items() if n == 1] or list(ends)
        # The next stroke starts near the end of the last one, if there is one.
        start = min(free, key=cost)
        stroke = [start]
        while True:
            here = stroke[-1]
            ways = []
            for e in left:
                for line in (e, e[::-1]):
                    if line[0] != here:
                        continue
                    if len(stroke) < 2:
                        ways.append((0.0, e, line))
                        continue
                    came = angle(stroke[-min(len(stroke), 14)], here)
                    goes = angle(here, line[min(len(line) - 1, 13)])
                    turn = abs((goes - came + math.pi) % (2 * math.pi) - math.pi)
                    ways.append((turn, e, line))
            if not ways:
                break
            turn, edge, line = min(ways, key=lambda way: way[0])
            if turn > 2.3 and len(stroke) > 1:
                break
            left.remove(edge)
            stroke += line[1:]
        if len(stroke) > 1:
            strokes.append(stroke)
    return strokes


def simple(line: list[Point], most: float) -> list[Point]:
    """The same line with fewer points (Ramer, Douglas and Peucker)."""
    if len(line) < 3:
        return line
    a, b = np.array(line[0], float), np.array(line[-1], float)
    points = np.array(line, float)
    along = b - a
    size = np.hypot(*along)
    away = (
        np.hypot(*(points - a).T)
        if size == 0
        else np.abs(along[0] * (points[:, 1] - a[1]) - along[1] * (points[:, 0] - a[0])) / size
    )
    far = int(away.argmax())
    if away[far] <= most:
        return [line[0], line[-1]]
    return simple(line[: far + 1], most)[:-1] + simple(line[far:], most)


def pen_through(font: ImageFont.FreeTypeFont, char: str):
    edge = PX // 2
    size = (PX * 2, PX * 2)
    base = PX + edge // 2
    picture = Image.new("L", size, 0)
    ImageDraw.Draw(picture).text((edge, base), char, font=font, fill=255, anchor="ls")
    ink = np.array(picture) > 127
    parts, count = label(ink, np.ones((3, 3)))
    depth = distance_transform_edt(ink)
    strokes, small = [], []
    tallest = max(np.ptp(np.nonzero(parts == part)[0]) for part in range(1, count + 1))
    for part in range(1, count + 1):
        shape = parts == part
        if shape.sum() < 30:
            continue
        thick = float(depth[shape].max())
        ys, xs = np.nonzero(shape)
        pixels = set(zip(*map(lambda v: v.tolist(), np.nonzero(skeletonize(shape)))))
        lines = edges_of(pixels)
        # Short side lines come from corners of the shape, not from the pen.
        ends = {}
        for line in lines:
            for p in (line[0], line[-1]):
                ends[p] = ends.get(p, 0) + 1
        kept = [
            line
            for line in lines
            if len(lines) == 1
            or not (length(line) < thick * 1.5 and min(ends[line[0]], ends[line[-1]]) == 1)
        ]
        found = strokes_of(kept or lines)
        if not found or max(map(length, found)) < thick * 1.2:
            # A dot: one short press of the pen.
            y, x = int(ys.mean()), int(xs.mean())
            found = [[(y - 2, x), (y + 2, x)]]
            small.append((x, found))
        else:
            # The dot of an "i" and an accent come after the letter.
            later = np.ptp(ys) < tallest * 0.35 and ys.mean() < base - PX * 0.2
            (small if later else strokes).append((int(xs.min()), found))
    order = [s for _, f in sorted(strokes, key=lambda s: s[0]) for s in f]
    order += [s for _, f in sorted(small, key=lambda s: s[0]) for s in f]
    if not order:
        return None
    if char in BACKWARDS:
        order[0] = order[0][::-1]

    width = float(depth.max()) * 2 * 1.7
    # Does the brush reach all of the letter?
    brush = Image.new("L", size, 0)
    draw = ImageDraw.Draw(brush)
    for stroke in order:
        line = [(x, y) for y, x in simple(stroke, 1.6)]
        draw.line(line, fill=255, width=round(width), joint="curve")
        for x, y in line:
            r = width / 2
            draw.ellipse((x - r, y - r, x + r, y + r), fill=255)
    covered = (ink & (np.array(brush) > 127)).sum() / ink.sum()

    unit = 1000 / PX
    flat = [
        [round(v * unit) for y, x in simple(stroke, 1.6) for v in (x - edge, y - base)]
        for stroke in order
    ]
    return round(width * unit), flat, covered


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    data = urllib.request.urlopen(SOURCE + "CoveredByYourGrace.ttf").read()
    (OUT / "OFL.txt").write_bytes(urllib.request.urlopen(SOURCE + "OFL.txt").read())

    font = TTFont(io.BytesIO(data))
    chars = [c for c in CHARS if ord(c) in font.getBestCmap()]
    options = subset.Options(flavor="woff2", layout_features=["*"], name_IDs=[0, 13, 14])
    tool = subset.Subsetter(options)
    tool.populate(unicodes=[ord(c) for c in chars] + [0x20, 0xA0])
    tool.subset(font)
    for name_id, text in ((1, "Reply Card Hand"), (2, "Regular"), (4, "Reply Card Hand"), (6, "ReplyCardHand")):
        font["name"].setName(text, name_id, 3, 1, 0x409)
    font.flavor = "woff2"
    font.save(OUT / "hand.woff2")

    pil = ImageFont.truetype(io.BytesIO(data), PX)
    letters, worst = {}, []
    for char in chars:
        found = pen_through(pil, char)
        if found:
            letters[char] = [found[0], *found[1]]
            worst.append((found[2], char))
    (OUT / "hand.json").write_text(
        json.dumps(letters, ensure_ascii=False, separators=(",", ":")) + "\n"
    )
    worst.sort()
    print(f"{len(letters)} letters, {(OUT / 'hand.json').stat().st_size} bytes of lines,")
    print(f"{(OUT / 'hand.woff2').stat().st_size} bytes of font. Least covered:")
    print(", ".join(f"{c} {share:.1%}" for share, c in worst[:8]))


main()
