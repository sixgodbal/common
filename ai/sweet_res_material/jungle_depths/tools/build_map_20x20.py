"""Compose a 20x20 jungle map from pre-sliced 40px elements (no AI generation).

Outputs (out/map_20x20/):
  floor_layer.png        800x800 地板层（不透明）
  object_layer.png       800x800 物品层（透明底，墙/砖/门）
  map_20x20.png          800x800 合成图
  map_20x20_2x.png       1600x1600 最近邻预览
  map_20x20_gridcheck.png 40px 网格验收图
  layout_20x20.json      格子布局数据
"""

import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "out"
ELEM = OUT / "elements"
MAPOUT = OUT / "map_20x20"

N = 20
TILE = 40

# 4x4 pond footprint (inclusive rows / cols)
POND_R0, POND_R1 = 14, 17
POND_C0, POND_C1 = 3, 6

# 4x2 gate footprint: base rows 1-2, cols 8-11
GATE_R, GATE_C = 2, 8


def h(r, c, salt=0):
    return ((r * 73856093) ^ (c * 19349663) ^ (salt * 83492791)) & 0x7FFFFFFF


def load(name):
    return Image.open(ELEM / f"{name}.png").convert("RGBA")


def flip(tile, r, c, salt=7):
    v = h(r, c, salt) % 4
    if v & 1:
        tile = tile.transpose(Image.FLIP_LEFT_RIGHT)
    if v & 2:
        tile = tile.transpose(Image.FLIP_TOP_BOTTOM)
    return tile


def pick(options, r, c, salt):
    """options: [(name, weight), ...]"""
    total = sum(w for _, w in options)
    roll = h(r, c, salt) % total
    for name, weight in options:
        if roll < weight:
            return name
        roll -= weight
    return options[-1][0]


def on_path(r, c):
    return 9 <= r <= 10 or 9 <= c <= 10 or (7 <= r <= 12 and 7 <= c <= 12)


def quadrant(r, c):
    if r <= 8 and c <= 8:
        return "nw"
    if r <= 8 and c >= 11:
        return "ne"
    if r >= 11 and c <= 8:
        return "sw"
    if r >= 11 and c >= 11:
        return "se"
    return "path"


def floor_pick(r, c):
    q = quadrant(r, c)
    s = 11
    if on_path(r, c):
        # 石路 / 中央广场：边缘带青苔过渡
        edge = on_path(r - 1, c) and on_path(r + 1, c) and on_path(r, c - 1) and on_path(r, c + 1)
        if edge:
            return pick(
                [("floor2_stone_plain", 52), ("floor2_stone_moss", 30), ("floor2_stone_leaves", 18)],
                r, c, s,
            )
        return pick(
            [("floor2_stone_moss", 62), ("floor2_stone_plain", 30), ("floor2_stone_leaves", 8)],
            r, c, s,
        )
    if q == "nw":
        return pick(
            [("floor2_stone_plain", 58), ("floor2_stone_moss", 30), ("floor2_stone_leaves", 12)],
            r, c, s,
        )
    if q == "ne":
        # 靠石路的 L 形草边，向内过渡为泥土地
        if c == 11 or r == 8:
            return pick(
                [("floor2_grass_moss", 45), ("floor2_grass_plain", 35), ("floor2_earth_leaves", 20)],
                r, c, s,
            )
        return pick(
            [("floor2_earth_plain", 66), ("floor2_earth_leaves", 34)],
            r, c, s,
        )
    if q == "sw":
        if POND_R0 - 1 <= r <= POND_R1 + 1 and POND_C0 - 1 <= c <= POND_C1 + 1:
            return pick([("floor2_grass_moss", 78), ("floor2_grass_plain", 22)], r, c, s)
        return pick(
            [("floor2_grass_moss", 54), ("floor2_grass_plain", 34), ("floor2_grass_flowers", 12)],
            r, c, s,
        )
    # se
    return pick(
        [("floor2_grass_flowers", 46), ("floor2_grass_plain", 38), ("floor2_grass_moss", 16)],
        r, c, s,
    )


# 单格墙（不可穿越）
WALLS = [
    (2, 2, "wall_stump"), (2, 3, "wall_bush"), (3, 2, "wall_root"),
    (2, 7, "wall_bush"), (2, 12, "wall_bush"),
    (4, 6, "wall_stump"), (6, 6, "wall_bush"),
    (7, 2, "wall_tree"), (7, 5, "wall_bush"),
    (3, 17, "wall_snake_totem"),
    (4, 15, "wall_root"), (4, 16, "wall_tree"), (5, 15, "wall_bush"),
    (5, 12, "wall_bush"), (7, 17, "wall_fern"),
    (11, 5, "wall_root"), (12, 2, "wall_fern"), (18, 2, "wall_bush"),
    (18, 7, "wall_fern"),
    (11, 16, "wall_fern"), (12, 17, "wall_tree"), (13, 15, "wall_snake_totem"),
    (17, 12, "wall_tree"), (17, 17, "wall_bush"),
]

# 可破坏树砖
BRICKS = [
    (3, 5, "brick_bush"), (3, 6, "brick_sapling"),
    (5, 4, "brick_bush"), (5, 5, "brick_log"), (6, 4, "brick_sapling"),
    (6, 13, "brick_log"), (6, 14, "brick_stump"), (7, 13, "brick_bush"),
    (13, 2, "brick_stump"), (13, 7, "brick_sapling"),
    (15, 8, "brick_bush"), (16, 8, "brick_stump"),
    (16, 16, "brick_bush"), (16, 17, "brick_log"), (17, 16, "brick_stump"),
    (17, 14, "brick_log"), (17, 15, "brick_bush"),
]

# 蛇纹砖（特殊高价值砖）
SNAKE_BRICKS = [(14, 14), (14, 15), (15, 14), (15, 15)]


def boundary_sprite(r, c):
    roll = h(r, c, 21) % 100
    if r in (0, 19) and c in (0, 19):
        return "wall_tree"
    if roll < 58:
        return "wall_bush"
    if roll < 82:
        return "wall_tree"
    if roll < 93:
        return "wall_root"
    return "wall_fern"


def main():
    MAPOUT.mkdir(parents=True, exist_ok=True)

    floor_names = {
        "floor_stone",
        "floor_moss",
        "floor_earth",
        "floor2_stone_plain", "floor2_stone_moss", "floor2_stone_leaves",
        "floor2_earth_plain", "floor2_earth_leaves",
        "floor2_grass_plain", "floor2_grass_flowers", "floor2_grass_moss",
    }
    floors = {n: load(n) for n in floor_names}
    walls = {n for _, _, n in WALLS} | {"wall_tree", "wall_bush", "wall_root", "wall_fern"}
    walls = {n: load(n) for n in walls}
    bricks = {n for _, _, n in BRICKS}
    bricks = {n: load(n) for n in bricks}
    snake_brick = load("brick_snake")
    gate = load("gate_ancient_tree")
    pond = load("pond_4x4_160")

    # ---------- floor layer ----------
    floor_layer = Image.new("RGBA", (N * TILE, N * TILE), (0, 0, 0, 0))
    water_cells = set()
    for r in range(POND_R0, POND_R1 + 1):
        for c in range(POND_C0, POND_C1 + 1):
            water_cells.add((r, c))

    for r in range(N):
        for c in range(N):
            if (r, c) in water_cells:
                continue
            name = floor_pick(r, c)
            tile = flip(floors[name], r, c)
            floor_layer.alpha_composite(tile, (c * TILE, r * TILE))

    # continuous pond texture + 1px bank
    x0, y0 = POND_C0 * TILE, POND_R0 * TILE
    w = (POND_C1 - POND_C0 + 1) * TILE
    hgt = (POND_R1 - POND_R0 + 1) * TILE
    floor_layer.alpha_composite(pond.resize((w, hgt), Image.LANCZOS), (x0, y0))
    d = ImageDraw.Draw(floor_layer)
    d.rectangle([x0 - 1, y0 - 1, x0 + w, y0 + hgt], outline=(58, 79, 46, 255), width=1)

    # ---------- object layer ----------
    object_layer = Image.new("RGBA", (N * TILE, N * TILE), (0, 0, 0, 0))

    props = []  # (bottom_row, col, sprite, footprint_w)
    for r in range(N):
        for c in range(N):
            border = r in (0, N - 1) or c in (0, N - 1)
            if not border:
                continue
            # 门上方溢出的位置不画边界树
            if r == 0 and GATE_C <= c < GATE_C + 4:
                continue
            props.append((r, c, walls[boundary_sprite(r, c)], 1))

    for r, c, name in WALLS:
        props.append((r, c, walls[name], 1))
    for r, c, name in BRICKS:
        props.append((r, c, bricks[name], 1))
    for r, c in SNAKE_BRICKS:
        props.append((r, c, snake_brick, 1))

    props.append((GATE_R, GATE_C, gate, 4))

    for bottom_row, col, sprite, _ in sorted(props, key=lambda p: (p[0], p[1])):
        x = col * TILE
        y = (bottom_row + 1) * TILE - sprite.height
        object_layer.alpha_composite(sprite, (x, y))

    # ---------- composite / previews ----------
    composed = floor_layer.copy()
    composed.alpha_composite(object_layer)

    composed.convert("RGB").save(MAPOUT / "map_20x20.png")
    floor_layer.convert("RGB").save(MAPOUT / "floor_layer.png")
    object_layer.save(MAPOUT / "object_layer.png")
    composed.convert("RGB").resize((N * TILE * 2, N * TILE * 2), Image.NEAREST).save(
        MAPOUT / "map_20x20_2x.png"
    )

    # grid check
    check = composed.copy()
    dc = ImageDraw.Draw(check)
    for i in range(N + 1):
        dc.line([(i * TILE, 0), (i * TILE, N * TILE)], fill=(255, 0, 0, 90), width=1)
        dc.line([(0, i * TILE), (N * TILE, i * TILE)], fill=(255, 0, 0, 90), width=1)
    dc.rectangle(
        [GATE_C * TILE, (GATE_R - 1) * TILE, (GATE_C + 4) * TILE - 1, (GATE_R + 1) * TILE - 1],
        outline=(255, 230, 0, 255), width=2,
    )
    check.convert("RGB").save(MAPOUT / "map_20x20_gridcheck.png")

    # ---------- layout json ----------
    grid = [[0 for _ in range(N)] for _ in range(N)]
    for r in range(N):
        for c in range(N):
            if r in (0, N - 1) or c in (0, N - 1):
                grid[r][c] = 1
    for r, c in water_cells:
        grid[r][c] = 4
    for r, c, _ in WALLS:
        grid[r][c] = 1
    for r, c, _ in BRICKS:
        grid[r][c] = 2
    for r, c in SNAKE_BRICKS:
        grid[r][c] = 6
    for r in range(GATE_R - 1, GATE_R + 1):
        for c in range(GATE_C, GATE_C + 4):
            grid[r][c] = 3
    # 门上方溢出的边界格仍视为阻挡
    for c in range(GATE_C, GATE_C + 4):
        grid[0][c] = 1

    layout = {
        "size": [N, N],
        "tile": TILE,
        "legend": {
            "0": "floor",
            "1": "wall",
            "2": "brick",
            "3": "gate(4x2)",
            "4": "water",
            "6": "snake_brick",
        },
        "gate": {"bottom_row": GATE_R, "col": GATE_C, "footprint": [4, 2]},
        "pond": {"rows": [POND_R0, POND_R1], "cols": [POND_C0, POND_C1]},
        "grid": grid,
    }
    (MAPOUT / "layout_20x20.json").write_text(
        json.dumps(layout, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    print(f"OK {composed.size} -> {MAPOUT}")


if __name__ == "__main__":
    main()
