# -*- coding: utf-8 -*-
"""3x3 rounded floor slab: center = original tile, 8 border tiles are new.
Edge treatment: outer drop shadow + inner darkening + top-left highlight.
"""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageChops

ROOT = os.path.dirname(os.path.abspath(__file__))
MAT = r"D:\ai\git_tools\common\ai\sweet_res_material"
SRC = os.path.join(MAT, "参照-地板", "1003.png")
OUT = os.path.join(ROOT, "deliver", "floor_3x3")

CELL = 40
N = 3
W = CELL * N            # 120
INSET = 4
RADIUS = 30
SEED = 20261201


def shift(mask, dx, dy):
    return ImageChops.offset(mask, dx, dy)


def ring(mask_a, mask_b):
    return ImageChops.subtract(mask_a, mask_b)


def tint_alpha(mask, color, alpha):
    layer = Image.new("RGBA", mask.size, color + (0,))
    a = mask.point(lambda v: alpha if v > 0 else 0)
    layer.putalpha(a)
    return layer


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(os.path.join(OUT, "tiles"), exist_ok=True)

    tile = Image.open(SRC).convert("RGBA")
    base = Image.new("RGBA", (W, W))
    for y in range(N):
        for x in range(N):
            base.alpha_composite(tile, (x * CELL, y * CELL))

    # rounded mask, inset from the 3x3 bounds so the shadow fits
    mask = Image.new("L", (W, W), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([INSET, INSET, W - 1 - INSET, W - 1 - INSET], radius=RADIUS, fill=255)

    # --- outer shadow (two hard pixel rings, light from top-left) ---
    sh1 = shift(mask, 2, 4).filter(ImageFilter.MaxFilter(3))
    sh2 = shift(mask, 1, 2).filter(ImageFilter.MaxFilter(3))
    shadow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    shadow.alpha_composite(tint_alpha(sh1, (22, 30, 18), 55))
    shadow.alpha_composite(tint_alpha(sh2, (22, 30, 18), 80))

    # --- inner shading: 6 rings, darkest at the rim ---
    levels = [mask]
    cur = mask
    for _ in range(7):
        cur = cur.filter(ImageFilter.MinFilter(3))
        levels.append(cur)

    up_out = ImageChops.invert(shift(mask, 0, 1))
    left_out = ImageChops.invert(shift(mask, 1, 0))
    down_out = ImageChops.invert(shift(mask, 0, -1))
    right_out = ImageChops.invert(shift(mask, -1, 0))
    lit = ImageChops.lighter(up_out, left_out)
    shaded = ImageChops.lighter(down_out, right_out)

    body = base.copy()

    def shade(mask_r, factor):
        nonlocal body
        if mask_r.getbbox() is None:
            return
        target = Image.eval(body.convert("RGB"), lambda v: max(0, min(255, int(v * factor)))).convert("RGBA")
        body = Image.composite(target, body, mask_r)

    # rim rings
    shade(ring(levels[0], levels[1]), 0.55)   # outline
    shade(ring(levels[1], levels[2]), 0.80)
    shade(ring(levels[2], levels[3]), 0.90)
    shade(ring(levels[3], levels[4]), 0.96)
    # directional rim: lit top-left, darker bottom-right
    shade(ImageChops.multiply(ring(levels[0], levels[1]), lit), 0.82)
    shade(ImageChops.multiply(ring(levels[0], levels[1]), shaded), 0.38)
    shade(ImageChops.multiply(ring(levels[1], levels[2]), lit), 1.10)
    shade(ImageChops.multiply(ring(levels[1], levels[2]), shaded), 0.70)

    # --- moss speckles along the rim (pixel clusters) ---
    import random
    rnd = random.Random(SEED)
    px = body.load()
    mp = mask.load()
    moss = [(90, 112, 44), (122, 142, 60), (150, 168, 84)]
    for _ in range(90):
        x = rnd.randint(INSET + 2, W - INSET - 3)
        y = rnd.randint(INSET + 2, W - INSET - 3)
        if mp[x, y] == 0:
            continue
        # only near the rim
        near = False
        for dx, dy in ((3, 0), (-3, 0), (0, 3), (0, -3)):
            if 0 <= x + dx < W and 0 <= y + dy < W and mp[x + dx, y + dy] == 0:
                near = True
        if not near:
            continue
        c = rnd.choice(moss)
        px[x, y] = c + (255,)
        if rnd.random() < 0.6 and x + 1 < W:
            px[x + 1, y] = c + (255,)

    # --- compose: shadow behind body, keep the mask alpha ---
    body.putalpha(mask)
    out = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    out.alpha_composite(shadow)
    out.alpha_composite(body)

    out.save(os.path.join(OUT, "floor_3x3.png"))

    # --- cut into 9 tiles (center keeps the original art) ---
    names = [["tl", "t", "tr"], ["l", "c", "r"], ["bl", "b", "br"]]
    for j in range(N):
        for i in range(N):
            cell = out.crop((i * CELL, j * CELL, (i + 1) * CELL, (j + 1) * CELL))
            if names[j][i] == "c":
                cell = tile.copy()  # center = original, untouched
            cell.save(os.path.join(OUT, "tiles", names[j][i] + ".png"))

    # --- assembled preview on grass, 6x ---
    grass = Image.open(os.path.join(MAT, "参照-地板", "1012.png")).convert("RGBA")
    pad = 2
    pw = W + pad * 2 * CELL
    preview = Image.new("RGBA", (pw, pw))
    for y in range(pw // CELL):
        for x in range(pw // CELL):
            preview.alpha_composite(grass, (x * CELL, y * CELL))
    preview.alpha_composite(out, (pad * CELL, pad * CELL))
    preview.resize((pw * 6, pw * 6), Image.NEAREST).convert("RGB").save(
        os.path.join(OUT, "preview_on_grass_6x.png"))

    # --- tileset sheet with grid lines (like the diagram) ---
    S = 6
    sheet = Image.new("RGB", (W * S, W * S), (18, 22, 18))
    for j in range(N):
        for i in range(N):
            name = names[j][i]
            t = Image.open(os.path.join(OUT, "tiles", name + ".png")).convert("RGBA")
            sheet.paste(t.resize((CELL * S, CELL * S), Image.NEAREST).convert("RGB"),
                        (i * CELL * S, j * CELL * S))
    dd = ImageDraw.Draw(sheet)
    for i in range(1, N):
        dd.line([(i * CELL * S, 0), (i * CELL * S, W * S)], fill=(210, 60, 60), width=3)
        dd.line([(0, i * CELL * S), (W * S, i * CELL * S)], fill=(210, 60, 60), width=3)
    sheet.save(os.path.join(OUT, "tileset_6x.png"))

    print("done", OUT)


if __name__ == "__main__":
    main()
