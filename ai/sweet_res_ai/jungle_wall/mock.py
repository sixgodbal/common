# -*- coding: utf-8 -*-
"""10x10 map mock: floor tiled + walls placed on the 40px grid (alignment check)."""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.abspath(__file__))
MAT = r"D:\ai\git_tools\common\ai\sweet_res_material"
FLOOR = os.path.join(MAT, "参照-地板", "1003.png")
GRASS = os.path.join(MAT, "参照-地板", "1012.png")

cell = 40
cols = rows = 10
W = cols * cell
H = rows * cell

floor = Image.open(FLOOR).convert("RGBA")
grass = Image.open(GRASS).convert("RGBA")
base = Image.new("RGBA", (W, H), (0, 0, 0, 255))
for y in range(rows):
    for x in range(cols):
        t = grass if (x + y) % 7 == 0 else floor
        base.alpha_composite(t, (x * cell, y * cell))

walls = {
    "2202_bush": [(1, 2)],
    "2203_fern": [(3, 2)],
    "2201_tree_trunk": [(4, 3)],
    "2204_boulder": [(5, 3)],
    "2205_stones": [(1, 4)],
    "2206_mushrooms": [(3, 4)],
    "2207_fallen_log": [(2, 5)],
    "2208_totem": [(5, 5)],
    "2209_carnivorous_plant": [(7, 5)],
    "2210_bamboo": [(8, 3)],
    "2211_stump": [(8, 6)],
    "2212_crystal": [(6, 7)],
}
compose = {
    "2213_great_tree": (6, 1, 2),
    "2214_shrine": (1, 7, 3),
    "2215_vine_wall": (2, 9, 8),
}

draw = []
for name, cells in walls.items():
    img = Image.open(os.path.join(ROOT, "assets", name + ".png")).convert("RGBA")
    for (cx, cy) in cells:
        x = cx * cell - 1
        y = cy * cell + cell - img.height
        draw.append((y + img.height, x, y, img))
for name, (cx, cy, tiles) in compose.items():
    img = Image.open(os.path.join(ROOT, "out", "compose_cut", name + ".png")).convert("RGBA")
    x = cx * cell
    y = cy * cell + cell - img.height
    draw.append((y + img.height, x, y, img))

draw.sort(key=lambda t: (t[0], t[1]))
for _, x, y, img in draw:
    base.alpha_composite(img, (x, y))

big = base.resize((W * 4, H * 4), Image.NEAREST)
big.convert("RGB").save(os.path.join(ROOT, "out", "_mock_map_10x10.png"))
print("saved", big.size)
