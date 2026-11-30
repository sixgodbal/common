# -*- coding: utf-8 -*-
"""Assemble a 20x20 demo map from the sliced 40px elements (no image API involved).

Placement rule (same as the reference project):
  x = col * 40
  y = (row + 1) * 40 - sprite.height   # bottom edge on the cell bottom
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ELEM = ROOT / "elements_40px"
OUT = ROOT / "demo_map_20x20"
SIZE, TILE = 20, 40

# ---------------------------------------------------------------- layout
WATER = {(9, r) for r in range(1, 19)} | {(10, r) for r in range(1, 19)}
STONE = {(c, r) for r in range(2, 5) for c in range(2, 5)}
DIRT = {(c, r) for r in range(11, 14) for c in range(2, 5)}

FLOORS = [
    ("water_lily", "water", 9, 5), ("water_lily_lotus", "water", 10, 12),
    ("water_lily", "water", 9, 12), ("water_stepping", "water", 9, 16),
    ("water_lily_lotus", "water", 10, 4),
]
DECO = [
    ("deco_mushrooms", "deco", 2, 14), ("deco_grass_tuft", "deco", 7, 2),
    ("deco_grass_tuft", "deco", 11, 13), ("deco_pebbles", "deco", 14, 7),
    ("prop_flower_pink", "prop", 8, 2), ("deco_flower_yellow", "deco", 12, 2),
    ("prop_berry_shrub", "prop", 16, 13), ("prop_boulder", "prop", 4, 16),
    ("prop_signpost", "prop", 16, 10), ("prop_fern", "prop", 3, 9),
    ("prop_ivy", "prop", 17, 14), ("water_swamp", "water", 13, 17),
    ("prop_slab_broken", "prop", 6, 11),
]
OBJECTS = [
    ("wall_hedge", "wall", 5, 5), ("brick_hedge", "brick", 6, 5),
    ("brick_stone", "brick", 12, 4), ("brick_stone_moss", "brick", 13, 4),
    ("brick_log", "brick", 4, 12), ("brick_hedge", "brick", 5, 12),
    ("brick_stone", "brick", 14, 11), ("brick_stone_moss", "brick", 15, 11),
    ("brick_hedge", "brick", 12, 15),
    ("wall_stump", "wall", 3, 7), ("wall_stump", "wall", 16, 6),
    ("wall_palm", "wall", 1, 1), ("wall_palm", "wall", 18, 18),
    ("wall_ruin_pillar", "wall", 17, 3),
    ("prop_cobra", "prop", 7, 8), ("prop_cobra", "prop", 12, 8),
    ("prop_chest", "prop", 6, 15), ("prop_button", "prop", 10, 6),
]
COMPOSE = [("gate_ruin", "compose", 5, 15), ("bridge_h", "compose", 8, 8)]

# hedge border
for c in range(SIZE):
    OBJECTS.append(("wall_hedge", "wall", c, 0))
    OBJECTS.append(("wall_hedge", "wall", c, SIZE - 1))
for r in range(1, SIZE - 1):
    OBJECTS.append(("wall_hedge", "wall", 0, r))
    OBJECTS.append(("wall_hedge", "wall", SIZE - 1, r))


def load(name: str, sub: str) -> Image.Image:
    return Image.open(ELEM / sub / f"{name}.png").convert("RGBA")


def place(layer: Image.Image, name: str, sub: str, col: int, row: int) -> None:
    im = load(name, sub)
    x = col * TILE
    y = (row + 1) * TILE - im.height
    layer.alpha_composite(im, (x, y))


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    floor = Image.new("RGB", (SIZE * TILE, SIZE * TILE), (0, 0, 0))
    fg = load("floor_grass", "floor").convert("RGB")
    fs = load("floor_stone_path", "floor").convert("RGB")
    fd = load("floor_dirt", "floor").convert("RGB")
    fw = load("floor_water", "floor").convert("RGB")
    for r in range(SIZE):
        for c in range(SIZE):
            tile = fw if (c, r) in WATER else fs if (c, r) in STONE else fd if (c, r) in DIRT else fg
            floor.paste(tile, (c * TILE, r * TILE))
    floor.save(OUT / "floor_layer.png")

    obj = Image.new("RGBA", floor.size, (0, 0, 0, 0))
    for name, sub, c, r in FLOORS + DECO:
        place(obj, name, sub, c, r)
    for name, sub, c, r in OBJECTS + COMPOSE:
        place(obj, name, sub, c, r)
    obj.save(OUT / "object_layer.png")

    map_img = floor.convert("RGBA")
    map_img.alpha_composite(obj)
    map_img.convert("RGB").save(OUT / "map_20x20.png")
    map_img.convert("RGB").resize((SIZE * TILE * 2,) * 2, Image.NEAREST).save(OUT / "map_20x20_2x.png")

    gc = map_img.convert("RGB").copy()
    d = ImageDraw.Draw(gc, "RGBA")
    for i in range(SIZE + 1):
        d.line([(i * TILE, 0), (i * TILE, gc.height)], fill=(255, 0, 0, 90))
        d.line([(0, i * TILE), (gc.width, i * TILE)], fill=(255, 0, 0, 90))
    gc.save(OUT / "map_20x20_gridcheck.png")
    print("demo map ->", OUT)


if __name__ == "__main__":
    main()
