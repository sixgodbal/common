# -*- coding: utf-8 -*-
"""Cut the Ark-generated element sheets into game-size sprites (40px grid).

Sheet A / B : 1280x1920, 4 cols x 4 rows, each cell 320x480 (footprint 320x320 at cell bottom).
Compose     : single objects on cream, scaled by width to 3 tiles (120 px).

Output:
  elements_40px/floor/*.png    40x40
  elements_40px/wall/*.png     40 x h  (bottom-aligned, width-normalised to the sheet)
  elements_40px/brick/*.png    40 x h
  elements_40px/prop/*.png     40 x h
  elements_40px/compose/*.png  120 x h
  elements_contact_sheet_4x.png
  sizes.csv
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
SHEETS = ROOT / "sheets"
OUT = ROOT / "elements_40px"
ELEM = OUT
CELL_W, CELL_H = 320, 480
BG = np.array([247, 241, 227], dtype=np.int16)
TARGET_W = 38  # widest prop of a sheet becomes 38 px wide (1 cell = 40 px)


# ---------------------------------------------------------------- background
def removable_mask(rgb: np.ndarray) -> np.ndarray:
    """Cream background + soft neutral cast shadow (no saturation, mid-light)."""
    a = rgb.astype(np.int16)
    mx = a.max(axis=2)
    mn = a.min(axis=2)
    near_bg = (np.abs(a - BG).max(axis=2) <= 26)
    shadow = (mx >= 140) & (mx <= 246) & ((mx - mn) <= 24) & (a[:, :, 2] <= 236)
    return near_bg | shadow


def label_components(mask: np.ndarray):
    """4-connected components; returns (labels, count) without scipy."""
    h, w = mask.shape
    lab = np.zeros((h, w), dtype=np.int32)
    n = 0
    for sy in range(h):
        for sx in range(w):
            if mask[sy, sx] and lab[sy, sx] == 0:
                n += 1
                q = deque([(sy, sx)])
                lab[sy, sx] = n
                while q:
                    y, x = q.popleft()
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = y + dy, x + dx
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and lab[ny, nx] == 0:
                            lab[ny, nx] = n
                            q.append((ny, nx))
    return lab, n


def remove_bg(cell: Image.Image) -> Image.Image:
    rgb = np.array(cell.convert("RGB"))
    a = rgb.astype(np.int16)
    mx = a.max(axis=2)
    mn = a.min(axis=2)
    near = (np.abs(a - BG).max(axis=2) <= 26)
    shadow = (mx >= 185) & (mx <= 246) & ((mx - mn) <= 40) & (a[:, :, 2] <= 232) & ~near
    alpha = np.full(near.shape, 255, dtype=np.uint8)

    # cream: anything touching the border, plus big enclosed cream areas (hollow arches)
    lab, n = label_components(near)
    sizes = np.bincount(lab.ravel())
    for i in range(1, n + 1):
        if sizes[i] > 400:
            alpha[lab == i] = 0

    # background + soft cast shadow: everything connected to the outside
    free = (near | shadow) & (alpha > 0)
    h, w = free.shape
    seen = np.zeros_like(free)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if free[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if free[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and free[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((ny, nx))
    alpha[seen] = 0

    # drop thin panel seams on the cell border
    alpha[:2, :] = 0
    alpha[-2:, :] = 0
    alpha[:, :2] = 0
    alpha[:, -2:] = 0
    return Image.fromarray(np.dstack([rgb, alpha]), "RGBA")


def bleed(im: Image.Image, steps: int = 10) -> Image.Image:
    a = np.array(im).astype(np.float32)
    rgb, alpha = a[:, :, :3], a[:, :, 3]
    known = alpha > 0
    for _ in range(steps):
        acc = np.zeros_like(rgb)
        cnt = np.zeros(alpha.shape, dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            sr = np.roll(np.roll(rgb, dy, axis=0), dx, axis=1)
            ok = np.roll(np.roll(known, dy, axis=0), dx, axis=1)
            acc += sr * ok[:, :, None]
            cnt += ok
        fill = (~known) & (cnt > 0)
        rgb[fill] = acc[fill] / cnt[fill][:, None]
        known = known | fill
    return Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8), "RGBA")


def trim(im: Image.Image) -> Image.Image:
    b = im.getbbox()
    return im.crop(b) if b else im


def drop_top_slivers(im: Image.Image, band: int = 16) -> Image.Image:
    """Remove small opaque blobs that sit in the top band (bleed from the cell above)."""
    a = np.array(im)
    alpha = a[:, :, 3] > 0
    h, w = alpha.shape
    seen = np.zeros_like(alpha)
    for sy in range(h):
        for sx in range(w):
            if not alpha[sy, sx] or seen[sy, sx]:
                continue
            q = deque([(sy, sx)])
            seen[sy, sx] = True
            comp = []
            maxy = sy
            while q:
                y, x = q.popleft()
                comp.append((y, x))
                maxy = max(maxy, y)
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < h and 0 <= nx < w and alpha[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
            if maxy < band and len(comp) < 0.02 * h * w:
                for y, x in comp:
                    a[y, x, 3] = 0
    return Image.fromarray(a, "RGBA")


def binarize(im: Image.Image, thr: int = 110) -> Image.Image:
    a = np.array(im)
    a[:, :, 3] = np.where(a[:, :, 3] >= thr, 255, 0)
    return Image.fromarray(a, "RGBA")


def strip_light_border(im: Image.Image, rounds: int = 2, mx_min: int = 185, sat_max: int = 55) -> Image.Image:
    """Delete pale background/shadow pixels that still cling to the 1-2 px silhouette rim."""
    a = np.array(im)
    for _ in range(rounds):
        al = a[:, :, 3] > 0
        if not al.any():
            break
        trans = ~al
        nb = np.zeros_like(al)
        nb[1:, :] |= trans[:-1, :]
        nb[:-1, :] |= trans[1:, :]
        nb[:, 1:] |= trans[:, :-1]
        nb[:, :-1] |= trans[:, 1:]
        rgb = a[:, :, :3].astype(np.int16)
        mx = rgb.max(axis=2)
        mn = rgb.min(axis=2)
        pale = (mx >= mx_min) & ((mx - mn) <= sat_max)
        kill = al & nb & pale
        if not kill.any():
            break
        a[kill, 3] = 0
    return Image.fromarray(a, "RGBA")


def downscale(im: Image.Image, scale: float) -> Image.Image:
    w, h = im.size
    nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
    a = np.array(im).astype(np.float32)
    alpha = a[:, :, 3:4] / 255.0
    pm = np.dstack([a[:, :, :3] * alpha, a[:, :, 3:4]])  # premultiply: no cream fringe
    small = np.array(Image.fromarray(pm.astype(np.uint8), "RGBA").resize((nw, nh), Image.LANCZOS)).astype(np.float32)
    sa = small[:, :, 3:4] / 255.0
    safe = np.maximum(sa, 0.25)
    rgb = np.where(sa >= 0.25, small[:, :, :3] / safe, 0)
    out = np.dstack([np.clip(rgb, 0, 255), small[:, :, 3:4]])
    return strip_light_border(binarize(Image.fromarray(out.astype(np.uint8), "RGBA")))


def put_bottom_center(im: Image.Image, canvas_w: int) -> Image.Image:
    c = Image.new("RGBA", (canvas_w, max(1, im.height)), (0, 0, 0, 0))
    c.alpha_composite(im, ((canvas_w - im.width) // 2, 0))
    return c


def fit_box(im: Image.Image, max_w: int, max_h: int, canvas_w: int = 40) -> Image.Image:
    """Scale one sprite to the biggest size that fits (max_w, max_h), bottom centered."""
    scale = min(max_w / im.width, max_h / im.height)
    return put_bottom_center(downscale(im, scale), canvas_w)


# ---------------------------------------------------------------- sheet cuts
def cut_floor(cell: Image.Image) -> Image.Image:
    rgb = np.array(cell.convert("RGB")).astype(np.int16)
    mask = np.abs(rgb - BG).max(axis=2) > 26
    ys, xs = np.where(mask)
    if not len(xs):
        raise SystemExit("empty floor cell")
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    side = int(min(x1 - x0, y1 - y0) * 0.9)
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    box = (cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2)
    tile = cell.crop(box).resize((40, 40), Image.LANCZOS).convert("RGB")
    return make_seamless(tile)


def make_seamless(tile: Image.Image, band: int = 6) -> Image.Image:
    """Offset-filter seam fix: move the seam to the centre, feather it with the unshifted copy."""
    a = np.array(tile).astype(np.float32)
    h, w = a.shape[:2]
    off = np.roll(a, (h // 2, w // 2), axis=(0, 1))
    yy = np.arange(h, dtype=np.float32)[:, None]
    xx = np.arange(w, dtype=np.float32)[None, :]
    dx = np.minimum(np.abs(xx - w / 2), np.abs(xx - (w / 2 - w)))
    dy = np.minimum(np.abs(yy - h / 2), np.abs(yy - (h / 2 - h)))
    def weight(d):
        t = np.clip(d / (band + 1e-6), 0, 1)
        return t * t * (3 - 2 * t)
    m = np.minimum(weight(dx), weight(dy))[:, :, None]
    out = off * m + a * (1 - m)
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).convert("RGB")
    q = img.quantize(colors=32, method=Image.MEDIANCUT, dither=Image.NONE)
    return q.convert("RGB")


SHEET_A = [
    ("floor", ["floor_grass", "floor_stone_path", "floor_dirt", "floor_water"]),
    ("wall", ["wall_hedge", "wall_stump", "wall_palm", "wall_ruin_pillar"]),
    ("skip", [None, None, None, None]),  # row 3 bricks come from the dedicated brick sheet
    ("prop", ["prop_cobra", "prop_snake", "prop_chest", "prop_flower_pink"]),
]
SHEET_B = [
    ("water", ["water_lily_lotus", "water_lily", "water_stepping", "water_swamp"]),
    ("deco", ["deco_grass_tuft", "deco_pebbles", "deco_mushrooms", "deco_flower_yellow"]),
    ("prop", ["prop_button", "prop_bridge_section", "prop_ivy", "prop_fern"]),
    ("prop", ["prop_boulder", "prop_slab_broken", "prop_berry_shrub", "prop_signpost"]),
]
BRICKS = ["brick_stone", "brick_stone_moss", "brick_hedge", "brick_log"]

# per-kind target box (max_w, max_h); None = keep the sheet's shared relative scale
FIT = {
    "wall": (38, 78),
    "brick": (38, 52),
    "prop": (38, 72),
    "water": None,
    "deco": None,
}


def cut_sheet(path: Path, layout) -> dict:
    sheet = Image.open(path).convert("RGB")
    assert sheet.size == (CELL_W * 4, CELL_H * 4), sheet.size
    cells = {}
    for r, (kind, names) in enumerate(layout):
        for c, name in enumerate(names):
            if kind == "skip" or name is None:
                continue
            cell = sheet.crop((c * CELL_W, r * CELL_H, (c + 1) * CELL_W, (r + 1) * CELL_H))
            if kind != "floor" and r > 0:
                cell = cell.crop((0, 30, CELL_W, CELL_H))  # drop the floor tile bleeding in from the row above
            if kind == "floor":
                cells[name] = (kind, cut_floor(cell))
            else:
                cells[name] = (kind, trim(bleed(drop_top_slivers(remove_bg(cell)))))
    rel = [im.width for kind, im in cells.values() if FIT.get(kind) is None and kind != "floor"]
    rel_scale = (38 / max(rel)) if rel else 1.0
    out = {}
    for name, (kind, im) in cells.items():
        if kind == "floor":
            out[name] = (kind, im)
        elif FIT.get(kind) is None:
            out[name] = (kind, put_bottom_center(downscale(im, rel_scale), 40))
        else:
            out[name] = (kind, fit_box(im, *FIT[kind]))
    return out


def cut_bricks(path: Path) -> dict:
    """4 bricks in one row, each cell 320x768 (output of the second generation)."""
    sheet = Image.open(path).convert("RGB")
    cell_w, cell_h = sheet.width // 4, sheet.height
    out = {}
    for i, name in enumerate(BRICKS):
        cell = sheet.crop((i * cell_w, 0, (i + 1) * cell_w, cell_h))
        out[name] = ("brick", fit_box(trim(bleed(remove_bg(cell))), 38, 52))
    return out


def cut_object(path: Path, canvas_w: int) -> Image.Image:
    im = trim(bleed(remove_bg(Image.open(path).convert("RGB"))))
    scale = canvas_w / im.width
    return put_bottom_center(downscale(im, scale), canvas_w)


def main() -> None:
    if ELEM.exists():
        import shutil
        shutil.rmtree(ELEM)
    for d in ("floor", "wall", "brick", "prop", "water", "deco", "compose"):
        (ELEM / d).mkdir(parents=True, exist_ok=True)

    items = {}
    items.update(cut_sheet(SHEETS / "conglin_elements_a.png", SHEET_A))
    items.update(cut_sheet(SHEETS / "conglin_elements_b.png", SHEET_B))
    items.update(cut_bricks(SHEETS / "conglin_bricks.png"))

    compose = {
        "gate_ruin": cut_object(SHEETS / "conglin_gate.png", 120),
        "bridge_h": cut_object(SHEETS / "conglin_bridge.png", 120),
        "bridge_broken_h": cut_object(SHEETS / "conglin_bridge_broken.png", 120),
    }
    for name, (sub, im) in items.items():
        im.save(ELEM / sub / f"{name}.png")
    for name, im in compose.items():
        im.save(ELEM / "compose" / f"{name}.png")

    # ------------------------------------------------------------- preview
    order = [
        ("floor", "floor_grass"), ("floor", "floor_stone_path"), ("floor", "floor_dirt"),
        ("floor", "floor_water"),
        ("wall", "wall_hedge"), ("wall", "wall_stump"), ("wall", "wall_palm"),
        ("wall", "wall_ruin_pillar"),
        ("brick", "brick_stone"), ("brick", "brick_stone_moss"),
        ("brick", "brick_hedge"), ("brick", "brick_log"),
        ("prop", "prop_cobra"), ("prop", "prop_snake"), ("prop", "prop_chest"),
        ("prop", "prop_flower_pink"),
        ("water", "water_lily_lotus"), ("water", "water_lily"),
        ("water", "water_stepping"), ("water", "water_swamp"),
        ("deco", "deco_grass_tuft"), ("deco", "deco_pebbles"),
        ("deco", "deco_mushrooms"), ("deco", "deco_flower_yellow"),
        ("prop", "prop_button"), ("prop", "prop_bridge_section"),
        ("prop", "prop_ivy"), ("prop", "prop_fern"),
        ("prop", "prop_boulder"), ("prop", "prop_slab_broken"),
        ("prop", "prop_berry_shrub"), ("prop", "prop_signpost"),
        ("compose", "gate_ruin"), ("compose", "bridge_h"),
        ("compose", "bridge_broken_h"),
    ]
    cols, cell = 6, 150
    rows = (len(order) + cols - 1) // cols
    sheet2 = Image.new("RGB", (cols * cell, rows * cell), (28, 30, 34))
    d = ImageDraw.Draw(sheet2)
    for i, (sub, name) in enumerate(order):
        im = Image.open(ELEM / sub / f"{name}.png").convert("RGBA")
        sc = max(1.0, min(120 / im.width, 104 / im.height))
        im = im.resize((round(im.width * sc), round(im.height * sc)), Image.NEAREST)
        cx, cy = (i % cols) * cell, (i // cols) * cell
        d.rectangle([cx + 1, cy + 1, cx + cell - 2, cy + cell - 2], fill=(40, 43, 49))
        sheet2.paste(im, (cx + (cell - im.width) // 2, cy + cell - 16 - im.height), im)
        d.text((cx + 6, cy + 5), name, fill=(235, 235, 235))
        orig = Image.open(ELEM / sub / f"{name}.png")
        d.text((cx + 6, cy + cell - 13), f"{orig.width}x{orig.height}px", fill=(150, 200, 150))
    sheet2.save(OUT / "elements_contact_sheet.png")

    # floor tiling check (3x3 at 4x)
    floors = ["floor_grass", "floor_stone_path", "floor_dirt", "floor_water"]
    tile = 40 * 4
    tl = Image.new("RGB", (tile * 3 * len(floors) + 12 * (len(floors) - 1), tile * 3), (28, 30, 34))
    for k, name in enumerate(floors):
        f = Image.open(ELEM / "floor" / f"{name}.png").convert("RGB").resize((tile, tile), Image.NEAREST)
        ox = k * (tile * 3 + 12)
        for ty in range(3):
            for tx in range(3):
                tl.paste(f, (ox + tx * tile, ty * tile))
    tl.save(OUT / "floors_tiling_check.png")

    with open(OUT / "sizes.csv", "w", encoding="utf-8") as f:
        f.write("name,subdir,w,h\n")
        for sub, name in order:
            im = Image.open(ELEM / sub / f"{name}.png")
            f.write(f"{name},{sub},{im.width},{im.height}\n")
    print("done ->", ELEM)


if __name__ == "__main__":
    main()
