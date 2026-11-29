"""Rebuild the b_pebble style only: 6 opening pieces + single floor tiles.

Floor tiles are direct crops from panel_b_pebble.png so they keep the panel's
pebbles / shell / clover instead of the procedural grain used earlier.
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
FLOORS = STYLE / "floors"
FLOORS.mkdir(parents=True, exist_ok=True)
(OUT / "preview_8x" / "b_pebble").mkdir(parents=True, exist_ok=True)


def make_floor(panel: Image.Image, box, mode: str = "80box") -> Image.Image:
    c = panel.crop(box)
    if mode == "lanc":
        return c.resize((40, 40), Image.LANCZOS)
    if mode == "lancflat":
        return bs.flatten_edges(c.resize((40, 40), Image.LANCZOS))
    t = c.resize((80, 80), Image.LANCZOS).quantize(colors=16).convert("RGB")
    return t.resize((40, 40), Image.BOX)


def floor_preview(files):
    cell, pad, bar = 360, 12, 24
    img = Image.new("RGB", (len(files) * (cell + pad) + pad, bar + cell + 2 * pad), (247, 241, 227))
    d = ImageDraw.Draw(img)
    font = bs.load_font(20)
    for i, p in enumerate(files):
        t = Image.open(p).convert("RGB")
        tiled = Image.new("RGB", (120, 120))
        for y in range(3):
            for x in range(3):
                tiled.paste(t, (x * 40, y * 40))
        x = pad + i * (cell + pad)
        img.paste(tiled.resize((cell, cell), Image.NEAREST), (x, bar + pad))
        d.text((x + 2, 3), p.stem, fill=(40, 40, 40), font=font)
    img.save(FLOORS / "_preview_3x3.png")


def overview(path_pieces, floor_files):
    cell, pad, bar = 240, 12, 24
    cols = 6
    img = Image.new("RGB", (cols * (cell + pad) + pad, 2 * (cell + bar + pad) + pad), (247, 241, 227))
    d = ImageDraw.Draw(img)
    font = bs.load_font(18)
    rows = [path_pieces, floor_files]
    for r, files in enumerate(rows):
        for c, p in enumerate(files):
            t = Image.open(p).convert("RGB").resize((cell, cell), Image.NEAREST)
            x = pad + c * (cell + pad)
            y = pad + r * (cell + bar + pad)
            img.paste(t, (x, y + bar))
            prefix = "b_pebble · " if r == 0 else ""
            d.text((x + 2, y + 3), prefix + p.stem, fill=(40, 40, 40), font=font)
    img.save(OUT / "_b_pebble_overview.png")


def rule_diagram():
    cell = 320
    img = Image.new("RGB", (4 * cell, 4 * cell), (247, 241, 227))
    d = ImageDraw.Draw(img)
    font = bs.load_font(18)
    grass = Image.open(FLOORS / "草地.png").convert("RGB")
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
                img.paste(Image.open(STYLE / f"{name}.png").resize((cell, cell), Image.NEAREST), (x, y))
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

    # --- 6 opening pieces, same look as the approved b_pebble path set ---
    grass = bs.crop_base(panel, 0.5, 0.5, 0.18)
    sand = bs.crop_base(panel, 0.5, 0.14, 0.13, 0.85)
    grass = bs.tint(grass, (0.90, 0.97, 0.90))
    sand = bs.tint(sand, (1.00, 0.94, 0.88))
    masks = bs.make_masks()
    for name, _ in bs.PIECES:
        t = bs.compose(grass, sand, masks[name], None)
        t = bs.decorate(t, masks[name], "b_pebble", name)
        t.save(STYLE / f"{name}.png")
        t.resize((320, 320), Image.NEAREST).save(OUT / "preview_8x" / "b_pebble" / f"{name}.png")
    # --- single floor tiles: direct panel crops ---
    specs = [
        ("沙地", (360, 70, 560, 270), "80box"),
        ("沙地_石子", (350, 155, 470, 275), "80box"),
        ("沙地_贝壳", (45, 170, 165, 290), "80box"),
        ("草地", (480, 480, 800, 800), "lanc"),
        ("草地_三叶草", (780, 355, 940, 515), "lancflat"),
    ]
    files = []
    for name, box, mode in specs:
        t = make_floor(panel, box, mode)
        p = FLOORS / f"{name}.png"
        t.save(p)
        files.append(p)
    floor_preview(files)
    overview([STYLE / f"{name}.png" for name, _ in bs.PIECES], files)
    rule_diagram()
    bs.ring_preview(STYLE, Image.open(FLOORS / "草地.png")).save(
        OUT / "preview_ring" / "b_pebble_碎石庭院.png"
    )
    print("b_pebble rebuilt:", STYLE)
    print("floors:", [p.name for p in files])


if __name__ == "__main__":
    main()
