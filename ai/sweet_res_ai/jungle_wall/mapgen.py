# -*- coding: utf-8 -*-
"""40x40 jungle map assembled from delivered wall assets + existing floor tiles.
No image generation: pure grid placement of PNGs.
"""
import os, json, random
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.abspath(__file__))
MAT = r"D:\ai\git_tools\common\ai\sweet_res_material"
CELL = 40
N = 40

FLOOR_SRC = {
    "grass":  os.path.join(MAT, "参照-地板", "1012.png"),
    "grass2": os.path.join(MAT, "参照-地板", "1008.png"),
    "trail":  os.path.join(MAT, "参照-地板", "1003.png"),
    "bridge": os.path.join(MAT, "参照-地板", "1002.png"),
    "water":  os.path.join(MAT, "参照-地板", "1035.png"),
    "water2": os.path.join(MAT, "参照-地板", "1036.png"),
}

PROP_SRC = {
    "tree":     "2201_tree_trunk",
    "bush":     "2202_bush",
    "fern":     "2203_fern",
    "boulder":  "2204_boulder",
    "stones":   "2205_stones",
    "mushroom": "2206_mushrooms",
    "log":      "2207_fallen_log",
    "totem":    "2208_totem",
    "flower":   "2209_carnivorous_plant",
    "bamboo":   "2210_bamboo",
    "stump":    "2211_stump",
    "crystal":  "2212_crystal",
}
COMPOSE_SRC = {
    "bigtree":  ("2213_great_tree", 2, 2),
    "shrine":   ("2214_shrine", 3, 2),
    "vinewall": ("2215_vine_wall", 8, 2),
}

REGIONS = {
    "A": ("入口空地", (1, 1, 9, 9)),
    "B": ("蕨类湿地", (23, 1, 38, 9)),
    "C": ("碎石坡",   (1, 12, 12, 22)),
    "D": ("图腾祭坛", (23, 13, 35, 22)),
    "E": ("竹林迷径", (2, 26, 16, 37)),
    "F": ("水晶深林", (25, 26, 37, 37)),
}

FLOORS = {}
OCC = set()
TALL_BLOCK = set()
TALL = {"tree", "fern", "mushroom", "totem", "bamboo", "crystal"}
OBJECTS = []


def inside(x, y):
    return 0 <= x < N and 0 <= y < N


def set_floor(x, y, name):
    FLOORS[(x, y)] = name


def get_floor(x, y):
    return FLOORS.get((x, y), "grass")


def open_ground(x, y):
    return get_floor(x, y) in ("grass", "grass2")


def can_place(x, y, w=1, h=1):
    for dy in range(h):
        for dx in range(w):
            cx, cy = x + dx, y + dy
            if not inside(cx, cy) or (cx, cy) in OCC:
                return False
            if not open_ground(cx, cy):
                return False
    return True


def occupy(x, y, w=1, h=1):
    for dy in range(h):
        for dx in range(w):
            OCC.add((x + dx, y + dy))


def place_prop(name, x, y):
    if not can_place(x, y):
        return False
    if name in TALL and ((x, y - 1) in TALL_BLOCK or (x, y + 1) in TALL_BLOCK):
        return False
    occupy(x, y)
    if name in TALL:
        TALL_BLOCK.add((x, y - 1))
        TALL_BLOCK.add((x, y + 1))
    OBJECTS.append(("prop", name, x, y, 1, 1))
    return True


def place_compose(name, x, y):
    stem, w, h = COMPOSE_SRC[name]
    if not can_place(x, y, w, h):
        return False
    occupy(x, y, w, h)
    OBJECTS.append(("compose", name, x, y, w, h))
    return True


def build():
    rnd = random.Random(20261130)

    # 1) base grass: brighter at the entrance, darker toward the deep grove
    def in_region(x, y, key):
        _, (x0, y0, x1, y1) = REGIONS[key]
        return x0 <= x <= x1 and y0 <= y <= y1

    for y in range(N):
        for x in range(N):
            if y >= 23:
                p_dark = min(0.9, (y - 22) / 5.0 * 0.9)
            elif 12 <= y <= 22:
                p_dark = 0.16
            else:
                p_dark = 0.06
            set_floor(x, y, "grass2" if rnd.random() < p_dark else "grass")

    # 2) river with smooth-ish bend (straight under bridges)
    bridge_rows = set(range(6, 9)) | set(range(16, 19)) | set(range(31, 34))
    for y in range(N):
        cx = 20 if y in bridge_rows else 20 + int(round(2.0 * ((y % 10) / 9.0 - 0.5) * 2))
        cx = max(18, min(22, cx))
        for x in range(cx - 1, cx + 2):
            set_floor(x, y, "water2" if rnd.random() < 0.3 else "water")

    # wetland ponds (kept away from the river)
    for (px, py, pw, ph) in [(27, 3, 3, 2), (34, 6, 2, 3), (25, 8, 3, 1)]:
        ok = True
        for yy in range(py, py + ph):
            for xx in range(px, px + pw):
                if not inside(xx, yy) or get_floor(xx, yy) not in ("grass", "grass2"):
                    ok = False
        if ok:
            for yy in range(py, py + ph):
                for xx in range(px, px + pw):
                    set_floor(xx, yy, "water")

    # 3) three stone bridges
    for by in (6, 16, 31):
        for yy in range(by, by + 3):
            for xx in range(19, 22):
                set_floor(xx, yy, "bridge")

    # 4) one-tile trails
    def trail_h(y, x0, x1):
        for x in range(x0, x1 + 1):
            if inside(x, y) and get_floor(x, y) not in ("water", "water2"):
                set_floor(x, y, "trail")

    def trail_v(x, y0, y1):
        for y in range(y0, y1 + 1):
            if inside(x, y) and get_floor(x, y) not in ("water", "water2"):
                set_floor(x, y, "trail")

    trail_h(7, 5, 18)      # A -> bridge1
    trail_h(7, 22, 27)     # bridge1 -> B
    trail_v(34, 8, 15)     # B -> D
    trail_h(17, 13, 18)    # C -> bridge2
    trail_h(17, 22, 27)    # bridge2 -> D
    trail_v(11, 20, 26)    # C -> E
    trail_h(32, 12, 18)    # E -> bridge3
    trail_h(32, 22, 28)    # bridge3 -> F
    trail_v(34, 20, 26)    # D -> F

    # small plaza in front of the shrine
    for (x, y) in [(26, 16), (26, 17), (27, 18), (28, 16), (28, 17), (29, 16), (29, 17)]:
        if open_ground(x, y):
            set_floor(x, y, "trail")

    # 5) border thicket
    for y in range(N):
        for x in range(N):
            if x in (0, N - 1) or y in (0, N - 1):
                if not open_ground(x, y):
                    continue
                name = rnd.choices(["bush", "boulder", "tree", "bamboo"], [4, 3, 2, 1])[0]
                place_prop(name, x, y)

    # 6) hedges between regions (with corridor gaps)
    def hedge_h(y, x0, x1, gaps=()):
        for x in range(x0, x1 + 1):
            if x in gaps or not open_ground(x, y):
                continue
            if rnd.random() < 0.12:
                continue  # natural hole
            name = rnd.choices(["bush", "boulder", "tree", "bamboo", "fern"], [4, 3, 2, 1, 1])[0]
            place_prop(name, x, y)

    def hedge_v(x, y0, y1, gaps=()):
        for y in range(y0, y1 + 1):
            if y in gaps or not open_ground(x, y):
                continue
            if rnd.random() < 0.12:
                continue
            name = rnd.choices(["bush", "boulder", "tree", "bamboo", "fern"], [4, 3, 2, 1, 1])[0]
            place_prop(name, x, y)

    hedge_h(10, 1, 17)                    # A | C
    hedge_h(24, 1, 10)                    # C | E
    hedge_h(24, 12, 17, gaps=(12,))       # C | E, gap where trail passes (x=11)
    hedge_h(11, 23, 38, gaps=(33, 34))    # B | D
    hedge_h(24, 23, 38, gaps=(33, 34))    # D | F
    hedge_v(18, 11, 23)                   # west bank

    # 7) landmarks
    place_compose("bigtree", 1, 1)
    place_compose("bigtree", 36, 1)
    place_compose("bigtree", 2, 34)
    place_compose("bigtree", 35, 34)
    place_compose("shrine", 27, 14)
    place_compose("vinewall", 2, 19)

    place_prop("totem", 24, 18)
    place_prop("totem", 32, 18)
    place_prop("totem", 30, 20)
    place_prop("log", 4, 33)
    place_prop("log", 29, 7)
    place_prop("flower", 8, 5)
    place_prop("flower", 25, 3)
    place_prop("flower", 30, 33)

    # 8) clustered scatter per region
    plan = {
        "A": ([("bush", 4), ("fern", 3), ("mushroom", 2), ("stump", 1)], 8),
        "B": ([("fern", 6), ("mushroom", 3), ("bamboo", 3), ("bush", 2)], 14),
        "C": ([("boulder", 4), ("stones", 5), ("tree", 3), ("fern", 2)], 13),
        "D": ([("fern", 3), ("boulder", 3), ("flower", 3), ("mushroom", 2)], 10),
        "E": ([("bamboo", 9), ("fern", 2), ("mushroom", 2), ("stump", 1)], 15),
        "F": ([("crystal", 7), ("mushroom", 3), ("boulder", 2), ("fern", 2)], 12),
    }
    for key, (table, n_clusters) in plan.items():
        label, (x0, y0, x1, y1) = REGIONS[key]
        bag = []
        for name, wgt in table:
            bag += [name] * wgt
        placed = 0
        tries = 0
        centers = []
        while placed < n_clusters and tries < 600:
            tries += 1
            cx, cy = rnd.randint(x0, x1), rnd.randint(y0, y1)
            if not open_ground(cx, cy) or (cx, cy) in OCC:
                continue
            if any(abs(cx - px) < 3 and abs(cy - py) < 3 for px, py in centers):
                continue
            name = rnd.choice(bag)
            size = 3 if name in ("bamboo", "fern", "mushroom", "crystal") else 2
            ok = False
            for _ in range(size):
                dx, dy = rnd.randint(-1, 1), rnd.randint(-1, 1)
                if place_prop(name, cx + dx, cy + dy):
                    ok = True
            if ok:
                placed += 1
                centers.append((cx, cy))

    # 9) accents along both river banks and beside trails
    for y in range(1, N - 1):
        for x in (17, 18, 22, 23):
            if open_ground(x, y) and rnd.random() < 0.10:
                name = rnd.choices(["stones", "fern", "mushroom", "bush"], [3, 3, 2, 2])[0]
                place_prop(name, x, y)
    for y in range(1, N - 1):
        for x in range(1, N - 1):
            if get_floor(x, y) != "trail":
                continue
            if rnd.random() > 0.07:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if rnd.random() < 0.5 and place_prop(rnd.choice(["stones", "fern", "mushroom"]), x + dx, y + dy):
                    break


def render(path, scale=1):
    base = Image.new("RGBA", (N * CELL, N * CELL), (0, 0, 0, 255))
    floors = {k: Image.open(v).convert("RGBA") for k, v in FLOOR_SRC.items()}
    for y in range(N):
        for x in range(N):
            base.alpha_composite(floors[get_floor(x, y)], (x * CELL, y * CELL))

    items = []
    for kind, name, x, y, w, h in OBJECTS:
        if kind == "prop":
            img = Image.open(os.path.join(ROOT, "assets", PROP_SRC[name] + ".png")).convert("RGBA")
            px, py = x * CELL - 1, (y + 1) * CELL - img.height
        else:
            stem, cw, ch = COMPOSE_SRC[name]
            img = Image.open(os.path.join(ROOT, "out", "compose_cut", stem + ".png")).convert("RGBA")
            px, py = x * CELL, (y + h) * CELL - img.height
        items.append((py + img.height, px, py, img))

    items.sort(key=lambda t: (t[0], t[1]))
    for _, px, py, img in items:
        base.alpha_composite(img, (px, py))

    if scale != 1:
        base = base.resize((base.width * scale, base.height * scale), Image.NEAREST)
    base.convert("RGB").save(path)
    print("saved", path, base.size)


def label(src, dst, scale=2):
    base = Image.open(src).convert("RGBA")
    W, H = base.size
    pad = 150
    out = Image.new("RGB", (W, H + pad), (24, 32, 26))
    out.paste(base.convert("RGB"), (0, 0))
    d = ImageDraw.Draw(out)
    try:
        font = ImageFont.truetype(r"C:\Windows\Fonts\msyh.ttc", 30 * scale // 2)
        small = ImageFont.truetype(r"C:\Windows\Fonts\msyh.ttc", 22 * scale // 2)
    except Exception:
        font = small = ImageFont.load_default()

    for key, (name, (x0, y0, x1, y1)) in REGIONS.items():
        # pill at the top-left inside the region, away from landmarks
        px = (x0 + 0.5) * CELL * scale
        py = (y0 + 0.5) * CELL * scale
        text = f"{key}  {name}"
        tw = d.textlength(text, font=font)
        d.rounded_rectangle([px - 8, py - 22, px + tw + 20, py + 22],
                            radius=12, fill=(0, 0, 0, 150))
        d.text((px + 6, py - 17), text, font=font, fill=(255, 250, 230))

    d.text((36, H + 22), "丛林深处 40×40 ｜ 6 区域 ｜ 河流 3 桥 ｜ 资源 2201–2215",
           font=font, fill=(230, 240, 220))
    d.text((36, H + 74), "A 入口空地   B 蕨类湿地   C 碎石坡   D 图腾祭坛   E 竹林迷径   F 水晶深林",
           font=small, fill=(170, 200, 170))
    out.save(dst)
    print("labeled", dst, out.size)


if __name__ == "__main__":
    build()
    os.makedirs(os.path.join(ROOT, "out"), exist_ok=True)
    render(os.path.join(ROOT, "out", "_map_40x40.png"), 1)
    render(os.path.join(ROOT, "out", "_map_40x40_2x.png"), 2)
    label(os.path.join(ROOT, "out", "_map_40x40_2x.png"), os.path.join(ROOT, "out", "_map_40x40_labeled.png"), 2)
    with open(os.path.join(ROOT, "out", "_map_layout.json"), "w", encoding="utf-8") as fp:
        json.dump({
            "size": [N, N],
            "regions": {k: {"name": v[0], "rect": v[1]} for k, v in REGIONS.items()},
            "objects": [{"type": k, "name": n, "cell": [x, y], "footprint": [w, h]}
                        for k, n, x, y, w, h in OBJECTS],
            "floors": {f"{x},{y}": v for (x, y), v in FLOORS.items() if v != "grass"},
        }, fp, ensure_ascii=False, indent=1)
    print("objects:", len(OBJECTS))
