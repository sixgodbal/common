"""Cut the 6 opening tiles directly from panel_b_pebble.png (4x4 ring).

No generated masks: every edge comes from the panel, so the sand/grass
border keeps the panel's straight, lightly jittered look.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_sets as bs  # noqa: E402

ROOT = bs.ROOT
OUT = bs.OUT
STYLE = OUT / "sets" / "b_pebble"
PREV8 = OUT / "preview_8x" / "b_pebble"
STYLE.mkdir(parents=True, exist_ok=True)
PREV8.mkdir(parents=True, exist_ok=True)

CELL = 320
# opening type -> (row, col) in the 4x4 ring panel
SLOTS = [
    ("下右开口", (0, 0)),
    ("左右开口", (0, 1)),
    ("左下开口", (0, 3)),
    ("上下开口", (1, 0)),
    ("上右开口", (3, 0)),
    ("左上开口", (3, 3)),
]


def cell(panel: Image.Image, rc) -> Image.Image:
    r, c = rc
    t = panel.crop((c * CELL, r * CELL, (c + 1) * CELL, (r + 1) * CELL))
    return t.resize((40, 40), Image.LANCZOS)


def make_contact(tiles):
    cell, pad, bar = 320, 12, 24
    img = Image.new("RGB", (6 * (cell + pad) + pad, cell + bar + 2 * pad), (247, 241, 227))
    d = ImageDraw.Draw(img)
    font = bs.load_font(20)
    for i, (name, t) in enumerate(tiles):
        x = pad + i * (cell + pad)
        img.paste(t.resize((cell, cell), Image.NEAREST), (x, bar + pad))
        d.text((x + 2, 3), name, fill=(40, 40, 40), font=font)
    img.save(OUT / "_b_pebble_6tiles.png")


def make_diagram(tiles, grass: Image.Image):
    cell = 320
    img = Image.new("RGB", (4 * cell, 4 * cell), (247, 241, 227))
    d = ImageDraw.Draw(img)
    font = bs.load_font(18)
    by_name = dict(tiles)
    layout = [
        ["下右开口", "左右开口", "左右开口", "左下开口"],
        ["上下开口", None, None, "上下开口"],
        ["上下开口", None, None, "上下开口"],
        ["上右开口", "左右开口", "左右开口", "左上开口"],
    ]
    for r in range(4):
        for c in range(4):
            name = layout[r][c]
            x, y = c * cell, r * cell
            if name:
                img.paste(by_name[name].resize((cell, cell), Image.NEAREST), (x, y))
                label = name
            else:
                img.paste(grass.resize((cell, cell), Image.NEAREST), (x, y))
                label = "草地"
            tw = d.textlength(label, font=font)
            d.rectangle((x + 4, y + 4, x + 12 + tw, y + 28), fill=(30, 62, 28))
            d.text((x + 8, y + 6), label, fill=(255, 253, 235), font=font)
    img.save(OUT / "_rule_diagram_4x4.png")


def main():
    panel = Image.open(OUT / "panel_b_pebble.png").convert("RGB")
    tiles = [(name, cell(panel, rc)) for name, rc in SLOTS]
    for name, t in tiles:
        t.save(STYLE / f"{name}.png")
        t.resize((320, 320), Image.NEAREST).save(PREV8 / f"{name}.png")

    grass = Image.new("RGB", (40, 40), (115, 178, 80))
    make_contact(tiles)
    make_diagram(tiles, grass)
    bs.ring_preview(STYLE, grass).save(OUT / "preview_ring" / "b_pebble_碎石庭院.png")
    print("6 tiles from panel_b_pebble ->", STYLE)


if __name__ == "__main__":
    main()
