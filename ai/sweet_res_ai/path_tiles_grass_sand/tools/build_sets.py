"""Build 4 styles x 6 opening-rule path tiles from the AI ring panels.

The AI panels give the textures; the opening geometry is generated here so
every edge follows the rule exactly:
  - open edge  : 30 px of sand centered (5 px grass at each end)
  - closed edge: all grass
  - corner     : two adjacent open edges, organic inner/outer border
  - strip      : two opposite open edges
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "out"
SHEET = OUT / "path_styles_sheet_a.png"
SETS = OUT / "sets"
for d in (SETS, OUT / "preview_8x", OUT / "preview_ring", OUT / "preview_edge"):
    d.mkdir(parents=True, exist_ok=True)

CREAM = np.array([247, 241, 227], dtype=np.int16)
STYLES = [
    ("a_soft", "柔和草地", "panel_a_soft.png"),
    ("b_pebble", "碎石庭院", "panel_b_pebble.png"),
    ("d_flower", "花径", "panel_d_flower.png"),
]
PANEL_SLOTS = {"a_soft": (0, 0), "b_pebble": (1, 0), "d_flower": (1, 1)}
PIECES = [
    ("上下开口", ("T", "B")),
    ("左右开口", ("L", "R")),
    ("上右开口", ("T", "R")),
    ("下右开口", ("B", "R")),
    ("左上开口", ("L", "T")),
    ("左下开口", ("L", "B")),
]
OPEN = 5
SPAN = 30


def split_panels():
    sheet = Image.open(SHEET).convert("RGB")
    w, h = sheet.size
    for i, (key, _, fname) in enumerate(STYLES):
        qx, qy = PANEL_SLOTS[key]
        q = sheet.crop((qx * w // 2, qy * h // 2, (qx + 1) * w // 2, (qy + 1) * h // 2))
        a = np.array(q).astype(np.int16)
        m = np.abs(a - CREAM).max(axis=2) > 18
        ys, xs = np.where(m)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        side = min(x1 - x0, y1 - y0)
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        panel = q.crop((cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2))
        panel = panel.resize((1280, 1280), Image.LANCZOS)
        panel.save(OUT / fname)


def quant(img: Image.Image, n: int = 14) -> Image.Image:
    return img.quantize(colors=n, method=Image.MEDIANCUT, dither=Image.NONE).convert("RGB")


def edge_blend(tile: Image.Image, band: int = 4) -> Image.Image:
    a = np.array(tile).astype(np.float32)
    for axis in (0, 1):
        if axis == 0:
            target = (a[0, :] + a[-1, :]) / 2
            dt, db = target - a[0, :], target - a[-1, :]
            for k in range(band):
                wgt = 1 - k / band
                a[k, :] += dt * wgt
                a[-1 - k, :] += db * wgt
        else:
            target = (a[:, 0] + a[:, -1]) / 2
            dl, dr = target - a[:, 0], target - a[:, -1]
            for k in range(band):
                wgt = 1 - k / band
                a[:, k] += dl * wgt
                a[:, -1 - k] += dr * wgt
    return quant(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)))


def flatten_edges(img: Image.Image, band: int = 4) -> Image.Image:
    """Remove the darker border band without forcing opposite edges equal."""
    a = np.array(img).astype(np.float32)
    for side in range(4):
        if side == 0:
            ref, edge = a[band:band + 2].mean(0), a[0]
        elif side == 1:
            ref, edge = a[-band - 2:-band].mean(0), a[-1]
        elif side == 2:
            ref, edge = a[:, band:band + 2].mean(1), a[:, 0]
        else:
            ref, edge = a[:, -band - 2:-band].mean(1), a[:, -1]
        d = ref - edge
        for k in range(band):
            w = 1 - k / band
            if side == 0:
                a[k] += d * w
            elif side == 1:
                a[-1 - k] += d * w
            elif side == 2:
                a[:, k] += d * w
            else:
                a[:, -1 - k] += d * w
    return quant(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)))


def speckle(img: Image.Image, seed: int, clusters: int = 8) -> Image.Image:
    """Replace a texture with a clean, seamless 1px grain of the same palette."""
    import random

    a = np.array(img).reshape(-1, 3)
    base = np.median(a, axis=0)
    dark = np.clip(base - 14, 0, 255).astype(np.uint8)
    light = np.clip(base + 9, 0, 255).astype(np.uint8)
    rng = random.Random(seed)
    out = np.zeros((40, 40, 3), dtype=np.uint8)
    out[:] = base.astype(np.uint8)
    for y in range(40):
        for x in range(40):
            r = rng.random()
            if r < 0.20:
                out[y, x] = dark
            elif r < 0.28:
                out[y, x] = light
    for _ in range(clusters):
        x, y = rng.randint(2, 36), rng.randint(2, 36)
        out[y:y + 2, x:x + 2] = dark
    return Image.fromarray(out)


def crop_base(panel: Image.Image, cx: float, cy: float, side: float, inner: float = 0.7) -> Image.Image:
    w = panel.size[0]
    x, y, s = int(w * cx - w * side / 2), int(w * cy - w * side / 2), int(w * side)
    c = panel.crop((x, y, x + s, y + s))
    m = int(s * (1 - inner) / 2)
    c = c.crop((m, m, s - m, s - m)).resize((80, 80), Image.LANCZOS)
    c = quant(c)
    c = c.resize((40, 40), Image.NEAREST)
    return flatten_edges(quant(c))


def seg_dist(x, y, ax, ay, bx, by):
    vx, vy = bx - ax, by - ay
    wx, wy = x - ax, y - ay
    t = np.clip((wx * vx + wy * vy) / (vx * vx + vy * vy), 0, 1)
    return np.hypot(x - (ax + t * vx), y - (ay + t * vy))


def noise(x, y):
    return (
        0.9 * np.sin(x / 3.7 + y / 5.3)
        + 0.6 * np.sin(x / 7.1 - y / 4.3 + 1.7)
        + 0.4 * np.sin((x + y) / 2.9 + 0.4)
    )


def box_smooth(mask: np.ndarray, passes: int = 1) -> np.ndarray:
    m = mask.astype(np.float32)
    for _ in range(passes):
        p = np.pad(m, 1)
        acc = np.zeros_like(m)
        for dy in range(3):
            for dx in range(3):
                acc += p[dy:dy + 40, dx:dx + 40]
        m = (acc / 9 > 0.5).astype(np.float32)
    return m > 0.5


def enforce_edges(mask: np.ndarray, sides) -> np.ndarray:
    m = mask.copy()
    m[0, :] = 0
    m[-1, :] = 0
    m[:, 0] = 0
    m[:, -1] = 0
    if "T" in sides:
        m[0, OPEN:OPEN + SPAN] = 1
    if "B" in sides:
        m[-1, OPEN:OPEN + SPAN] = 1
    if "L" in sides:
        m[OPEN:OPEN + SPAN, 0] = 1
    if "R" in sides:
        m[OPEN:OPEN + SPAN, -1] = 1
    return m


def make_masks():
    yy, xx = np.mgrid[0:40, 0:40].astype(np.float32)
    d = np.minimum(seg_dist(xx, yy, 20, -10, 20, 20), seg_dist(xx, yy, 20, 20, 50, 20))
    corner = d < 15 + noise(xx, yy)
    corner = enforce_edges(box_smooth(corner, 1), ("T", "R"))
    strip = np.abs(xx - 20) < 15 + noise(xx, yy)
    strip = enforce_edges(box_smooth(strip, 1), ("T", "B"))
    masks = {
        "上右开口": corner,
        "下右开口": np.rot90(corner, -1),
        "左下开口": np.rot90(corner, 2),
        "左上开口": np.rot90(corner, 1),
        "上下开口": strip,
        "左右开口": np.rot90(strip, 1),
    }
    for k, (name, sides) in enumerate(PIECES):
        masks[name] = enforce_edges(masks[name], sides)
    return masks


def erode(mask):
    p = np.pad(mask, 1, constant_values=True)
    out = np.ones_like(mask)
    for dy in range(3):
        for dx in range(3):
            out &= p[dy:dy + 40, dx:dx + 40]
    return out


def dilate(mask):
    p = np.pad(mask, 1)
    out = np.zeros_like(mask)
    for dy in range(3):
        for dx in range(3):
            out |= p[dy:dy + 40, dx:dx + 40]
    return out


def tint(img: Image.Image, mul) -> Image.Image:
    a = np.array(img).astype(np.float32) * np.array(mul, dtype=np.float32)
    return quant(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)))


def grass_flowers(img: Image.Image, seed: int, n: int = 3) -> Image.Image:
    import random

    a = np.array(img).copy()
    rng = random.Random(seed)
    for _ in range(n):
        x, y = rng.randint(4, 35), rng.randint(4, 35)
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            a[y + dy, x + dx] = (255, 253, 240)
        a[y, x] = (255, 230, 140)
    return Image.fromarray(a)


def decorate(tile: Image.Image, mask: np.ndarray, key: str, piece: str) -> Image.Image:
    """Add per-piece decorations so a map does not repeat one grid pattern."""
    import random
    import zlib

    a = np.array(tile).copy()
    rng = random.Random(zlib.crc32((key + piece).encode()))
    safe = erode(erode(erode(mask)))
    ys, xs = np.where(safe)
    if len(xs) == 0:
        return Image.fromarray(a)

    def pick():
        i = rng.randrange(len(xs))
        return int(xs[i]), int(ys[i])

    if key == "b_pebble":
        for _ in range(rng.randint(2, 3)):
            x, y = pick()
            if safe[y, x] and safe[y, x + 1] and safe[y + 1, x] and safe[y + 1, x + 1]:
                a[y, x] = (228, 214, 190)
                a[y, x + 1] = (196, 182, 160)
                a[y + 1, x] = (164, 150, 128)
                a[y + 1, x + 1] = (126, 114, 96)
    elif key == "c_dry":
        for _ in range(2):
            x, y = pick()
            for _ in range(rng.randint(7, 12)):
                x += rng.choice((-1, 0, 1))
                y += rng.choice((0, 1))
                if 0 <= x < 40 and 0 <= y < 40 and mask[y, x]:
                    a[y, x] = (186, 142, 84)
    elif key == "d_flower":
        for _ in range(2):
            x, y = pick()
            if x + 1 < 40 and mask[y, x] and mask[y, x + 1]:
                a[y, x] = (206, 120, 52)
                a[y, x + 1] = (172, 94, 40)
        for _ in range(3):
            x, y = pick()
            a[y, x] = (250, 236, 214)
        grass_safe = erode(erode(~mask))
        gys, gxs = np.where(grass_safe)
        if len(gxs):
            for _ in range(2):
                i = rng.randrange(len(gxs))
                x, y = int(gxs[i]), int(gys[i])
                if 2 <= x < 38 and 2 <= y < 38 and not mask[y - 1:y + 2, x - 1:x + 2].any():
                    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        a[y + dy, x + dx] = (255, 253, 240)
                    a[y, x] = (255, 230, 140)
    return Image.fromarray(a)


def compose(grass: Image.Image, sand: Image.Image, mask: np.ndarray, dark: np.ndarray):
    g = np.array(grass)
    s = np.array(sand)
    out = np.where(mask[..., None], s, g)
    # dark 1px fringe on the grass side, tinted from the grass texture
    fringe = dilate(mask) & ~mask
    out[fringe] = (g[fringe] * 0.25 + np.array([38, 86, 32]) * 0.75).astype(np.uint8)
    inner = mask & ~erode(mask)
    out[inner] = (s[inner] * 0.60 + np.array([180, 128, 72]) * 0.40).astype(np.uint8)
    return Image.fromarray(out)


def load_font(size=20):
    for f in ("C:/Windows/Fonts/msyh.ttc", "C:/Windows/Fonts/simhei.ttf"):
        if Path(f).exists():
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def ring_preview(folder: Path, grass: Image.Image):
    cell = 40
    n = 6
    img = Image.new("RGB", (n * cell, n * cell))
    for r in range(n):
        for c in range(n):
            img.paste(grass, (c * cell, r * cell))
    layout = [
        (0, "下右开口"), (3, "左下开口"),
        (2, "上右开口"), (5, "左上开口"),
    ]
    for i in range(1, n - 1):
        img.paste(Image.open(folder / "左右开口.png"), (i * cell, 0))
        img.paste(Image.open(folder / "左右开口.png"), (i * cell, (n - 1) * cell))
        img.paste(Image.open(folder / "上下开口.png"), (0, i * cell))
        img.paste(Image.open(folder / "上下开口.png"), ((n - 1) * cell, i * cell))
    for c, name in ((0, "下右开口"), (n - 1, "左下开口")):
        img.paste(Image.open(folder / f"{name}.png"), (c * cell, 0))
    for c, name in ((0, "上右开口"), (n - 1, "左上开口")):
        img.paste(Image.open(folder / f"{name}.png"), (c * cell, (n - 1) * cell))
    return img.resize((n * cell * 8, n * cell * 8), Image.NEAREST)


def main():
    split_panels()
    masks = make_masks()
    pieces = {}
    rings = []
    grid = Image.new("RGB", (6 * 332 + 64, len(STYLES) * 350 + 24), (247, 241, 227))
    draw = ImageDraw.Draw(grid)
    font = load_font(22)

    for row, (key, zh, fname) in enumerate(STYLES):
        panel = Image.open(OUT / fname).convert("RGB")
        grass = crop_base(panel, 0.5, 0.5, 0.18)
        sand = crop_base(panel, 0.5, 0.14, 0.13, 0.85)
        floor_sand = speckle(sand, 301 + row, clusters=8)
        floor_grass = grass
        if key == "b_pebble":
            grass = tint(grass, (0.90, 0.97, 0.90))
            sand = tint(sand, (1.00, 0.94, 0.88))
        elif key == "d_flower":
            grass = tint(grass, (1.04, 1.02, 0.96))
        garr = np.array(grass).reshape(-1, 3)
        idx = np.argsort(garr.sum(1))[: max(1, len(garr) // 20)]
        dark = np.median(garr[idx], axis=0)

        folder = SETS / key
        folder.mkdir(exist_ok=True)
        floors = folder / "floors"
        floors.mkdir(exist_ok=True)
        floor_grass.save(floors / "草地.png")
        floor_sand.save(floors / "沙地.png")
        full_sand = np.zeros((40, 40), dtype=bool)
        full_sand[3:37, 3:37] = True
        full_grass = np.zeros((40, 40), dtype=bool)
        if key == "b_pebble":
            decorate(floor_sand, full_sand, key, "floor_pebbles").save(floors / "沙地_石子.png")
        elif key == "d_flower":
            decorate(floor_sand, full_sand, key, "floor_leaves").save(floors / "沙地_落花.png")
            grass_flowers(floor_grass, 401 + row, 1).save(floors / "草地_花.png")
        # 4x floor preview: each tile tiled 3x3
        floor_files = sorted(p for p in floors.glob("*.png") if not p.name.startswith("_"))
        fp_cell, fp_pad, fp_bar = 480, 14, 26
        fp = Image.new(
            "RGB",
            (len(floor_files) * (fp_cell + fp_pad) + fp_pad, fp_bar + fp_cell + 2 * fp_pad),
            (247, 241, 227),
        )
        fd = ImageDraw.Draw(fp)
        fsmall = load_font(20)
        for j, path in enumerate(floor_files):
            t = Image.open(path).convert("RGB")
            tiled = Image.new("RGB", (120, 120))
            for ry in range(3):
                for rx in range(3):
                    tiled.paste(t, (rx * 40, ry * 40))
            x = fp_pad + j * (fp_cell + fp_pad)
            fp.paste(tiled.resize((fp_cell, fp_cell), Image.NEAREST), (x, fp_bar + fp_pad))
            fd.text((x + 2, 4), path.stem, fill=(40, 40, 40), font=fsmall)
        fp.save(floors / "_preview_3x3.png")
        (OUT / "preview_8x" / key).mkdir(parents=True, exist_ok=True)
        pieces[key] = {}
        for col, (name, _) in enumerate(PIECES):
            t = compose(grass, sand, masks[name], dark)
            t = decorate(t, masks[name], key, name)
            t.save(folder / f"{name}.png")
            t.resize((320, 320), Image.NEAREST).save(OUT / "preview_8x" / key / f"{name}.png")
            pieces[key][name] = t
            x = 24 + col * 332
            y = 24 + row * 350
            grid.paste(t.resize((320, 320), Image.NEAREST), (x, y + 24))
            draw.text((x + 2, y + 2), f"{zh} · {name}", fill=(40, 40, 40), font=font)
        ring = ring_preview(folder, grass)
        ring.save(OUT / "preview_ring" / f"{key}_{zh}.png")
        rings.append((zh, ring))

    grid.save(OUT / "_styles_x_pieces.png")

    # assembled-style comparison
    cell = 760
    bar = 28
    cmp = Image.new("RGB", (len(rings) * cell, cell + bar), (247, 241, 227))
    dc = ImageDraw.Draw(cmp)
    f22 = load_font(22)
    for i, (zh, ring) in enumerate(rings):
        x, y = i * cell, 0
        cmp.paste(ring.resize((cell, cell), Image.LANCZOS), (x, y + bar))
        dc.text((x + 8, y + 3), zh, fill=(40, 40, 40), font=f22)
    cmp.save(OUT / "_style_rings_3x1.png")

    # rule diagram: 4x4 ring, every cell labelled with its opening type
    a = STYLES[0][0]
    grass_a = Image.open(OUT / "sets" / a / "floors" / "草地.png")
    cell = 320
    dia = Image.new("RGB", (4 * cell, 4 * cell), (247, 241, 227))
    d = ImageDraw.Draw(dia)
    little = load_font(18)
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
                dia.paste(Image.open(OUT / "sets" / a / f"{name}.png").resize((cell, cell), Image.NEAREST), (x, y))
                label = name
            else:
                dia.paste(grass_a.resize((cell, cell), Image.NEAREST), (x, y))
                label = "草地"
            tw = d.textlength(label, font=little)
            d.rectangle((x + 4, y + 4, x + 12 + tw, y + 28), fill=(30, 62, 28))
            d.text((x + 8, y + 6), label, fill=(255, 253, 235), font=little)
    dia.save(OUT / "_rule_diagram_4x4.png")

    # edge compatibility report
    def edge_sand(t, side):
        a = np.array(t).astype(int)
        r, g, b = a[..., 0], a[..., 1], a[..., 2]
        sand = (r > 160) & (g > 120) & (r > g)
        if side == "T":
            row = sand[1, :]
        elif side == "B":
            row = sand[-2, :]
        elif side == "L":
            row = sand[:, 1]
        else:
            row = sand[:, -2]
        return np.where(row)[0]

    print("style  T(上右) vs B(上下) span:", end=" ")
    for key, zh, _ in STYLES:
        a = edge_sand(pieces[key]["上右开口"], "T")
        b = edge_sand(pieces[key]["上下开口"], "B")
        print(f"{key}:{a.min()}-{a.max()}/{b.min()}-{b.max()}", end="  ")
    print()


if __name__ == "__main__":
    main()
