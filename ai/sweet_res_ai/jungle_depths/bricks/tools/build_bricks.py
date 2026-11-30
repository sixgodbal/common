# -*- coding: utf-8 -*-
"""Cut jungle brick sheets into 40px game sprites, then build idle/die frames.

Sheet A: 2048x1536, 4 cols x 2 rows, cell 512x768.
Sheet B: 1024x1536, 2 cols x 2 rows, cell 512x768.

Output:
  out/elements_40px/brick/<name>/idle/<name>_0.png
  out/elements_40px/brick/<name>/die/<name>_0..5.png
  out/elements_40px/bricks_contact_sheet.png
  out/elements_40px/die_preview.png
  out/elements_40px/sizes.csv
"""
from pathlib import Path
import csv
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "out"
ELEM = OUT / "elements_40px"
BG = np.array([244, 236, 223], dtype=np.int16)

SHEETS = [
    {
        "path": OUT / "jungle_bricks_a.png",
        "cols": 4,
        "rows": 2,
        "names": [
            "brick_moss_stone",
            "brick_vine_crate",
            "brick_bamboo_bundle",
            "brick_mushroom_cap",
            "brick_glow_fungus",
            "brick_honeycomb",
            "brick_serpent_stone",
            "brick_carnivorous_bud",
        ],
    },
    {
        "path": OUT / "jungle_bricks_b.png",
        "cols": 2,
        "rows": 2,
        "names": [
            "brick_ruins",
            "brick_bird_nest",
            "brick_tree_root",
            "brick_fruit_pile",
        ],
    },
]


# ---------------------------------------------------------------- background
def remove_bg(cell: Image.Image) -> Image.Image:
    rgb = np.array(cell.convert("RGB")).astype(np.int16)
    a = rgb
    mx = a.max(axis=2)
    mn = a.min(axis=2)
    near = (np.abs(a - BG).max(axis=2) <= 28)
    # pale neutral cast shadow
    shadow = (mx >= 175) & (mx <= 248) & ((mx - mn) <= 34) & (a[:, :, 2] <= 238) & ~near
    free = near | shadow

    lab, n = ndimage.label(free)
    if n:
        border = np.unique(np.concatenate([
            lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]
        ]))
        border = border[border > 0]
        kill = np.isin(lab, border)
    else:
        kill = np.zeros(free.shape, dtype=bool)

    alpha = np.where(kill, 0, 255).astype(np.uint8)
    return Image.fromarray(np.dstack([rgb.astype(np.uint8), alpha]), "RGBA")


def bleed(im: Image.Image, steps: int = 8) -> Image.Image:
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


def binarize(im: Image.Image, thr: int = 110) -> Image.Image:
    a = np.array(im)
    a[:, :, 3] = np.where(a[:, :, 3] >= thr, 255, 0)
    return Image.fromarray(a, "RGBA")


def strip_light_border(im: Image.Image, rounds: int = 3, mx_min: int = 180, sat_max: int = 60) -> Image.Image:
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
    pm = np.dstack([a[:, :, :3] * alpha, a[:, :, 3:4]])
    small = np.array(Image.fromarray(pm.astype(np.uint8), "RGBA").resize((nw, nh), Image.LANCZOS)).astype(np.float32)
    sa = small[:, :, 3:4] / 255.0
    safe = np.maximum(sa, 0.25)
    rgb = np.where(sa >= 0.25, small[:, :, :3] / safe, 0)
    out = np.dstack([np.clip(rgb, 0, 255), small[:, :, 3:4]])
    return strip_light_border(binarize(Image.fromarray(out.astype(np.uint8), "RGBA")))


def quantize_sprite(im: Image.Image, colors: int = 28) -> Image.Image:
    a = np.array(im)
    rgb = Image.fromarray(a[:, :, :3], "RGB")
    q = rgb.quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.NONE).convert("RGB")
    out = np.dstack([np.array(q), a[:, :, 3]])
    return Image.fromarray(out, "RGBA")


def fit_brick(im: Image.Image) -> Image.Image:
    """Width-normalise to 40, then extrude a dark front band to reach 50-55 px total."""
    scale = min(40.0 / im.width, 60.0 / im.height)
    small = quantize_sprite(downscale(im, scale))
    hc = small.height
    band = max(8, min(14, 53 - hc))
    total_h = hc + band
    canvas = Image.new("RGBA", (40, total_h), (0, 0, 0, 0))
    canvas.alpha_composite(small, ((40 - small.width) // 2, 0))

    a = np.array(canvas)
    op = a[:, :, 3] > 0
    ys, xs = np.where(op)
    if len(xs):
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        # base colour = median of the bottom 4 rows of the block
        bottom_rows = a[max(0, hc - 4):hc, x0:x1, :]
        bmask = bottom_rows[:, :, 3] > 0
        if bmask.any():
            base = np.median(bottom_rows[:, :, :3][bmask], axis=0).astype(np.float32)
        else:
            base = np.array([90, 80, 60], dtype=np.float32)
        rng = np.random.default_rng(7)
        jitter = rng.uniform(-0.025, 0.025, size=40).astype(np.float32)
        for x in range(x0, x1):
            col = np.where(a[:, x, 3] > 0)[0]
            start = int(col.max()) + 1 if len(col) else hc
            span = max(1, total_h - 1 - start)
            for y in range(start, total_h):
                t = (total_h - 1 - y) / span  # 1 at top, 0 at bottom
                shade = 0.55 + 0.33 * t
                s = shade * (1.0 + jitter[x])
                a[y, x, :3] = np.clip(base * s, 0, 255)
                a[y, x, 3] = 255
            # top ledge highlight follows the block's bottom contour
            if start < total_h:
                a[start, x, :3] = np.clip(base * 0.95, 0, 255)
        # dark ground line
        a[total_h - 1, x0:x1, :3] = np.clip(base * 0.40, 0, 255)
    canvas = Image.fromarray(a, "RGBA")
    canvas = quantize_sprite(bleed(canvas, 2), colors=22)
    print(f"    src {im.width}x{im.height} -> 40x{hc}, band {band}, total {total_h}")
    return canvas


# ---------------------------------------------------------------- die frames
def darkest_color(im: Image.Image):
    a = np.array(im)
    m = a[:, :, 3] > 0
    if not m.any():
        return (30, 40, 25)
    px = a[m][:, :3].astype(np.int32)
    lum = px[:, 0] * 0.3 + px[:, 1] * 0.55 + px[:, 2] * 0.15
    return tuple(int(v) for v in px[lum.argmin()])


def make_die(idle: Image.Image, seed: int):
    rng = random.Random(seed)
    W, H = idle.size
    arr = np.array(idle)
    alpha = arr[:, :, 3] > 0
    ys, xs = np.where(alpha)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    dark = darkest_color(idle)

    # Voronoi shards: assign every opaque pixel to the nearest seed
    nfrag = 8
    seeds = [(rng.randint(x0, max(x0, x1 - 2)), rng.randint(y0, max(y0, y1 - 2))) for _ in range(nfrag)]
    yy, xx = np.mgrid[0:H, 0:W]
    dmat = np.stack([(xx - sx) ** 2 + (yy - sy) ** 2 for sx, sy in seeds], axis=2)
    lab = dmat.argmin(axis=2)

    frags = []
    for i in range(nfrag):
        mask = alpha & (lab == i)
        if mask.sum() < 6:
            continue
        fy, fx = np.where(mask)
        fx0, fx1, fy0, fy1 = fx.min(), fx.max() + 1, fy.min(), fy.max() + 1
        sub = arr[fy0:fy1, fx0:fx1].copy()
        submask = mask[fy0:fy1, fx0:fx1]
        sub[~submask, 3] = 0
        # 1px dark rim so shards read as debris
        core = ndimage.binary_erosion(submask, iterations=1)
        rim = submask & ~core
        sub[rim, :3] = np.array(dark, dtype=np.uint8)
        fcx, fcy = (fx0 + fx1) / 2, (fy0 + fy1) / 2
        dx, dy = fcx - cx, fcy - cy
        dist = max(0.001, (dx * dx + dy * dy) ** 0.5)
        frags.append({"img": Image.fromarray(sub, "RGBA"), "cx": fcx, "cy": fcy,
                      "dx": dx / dist, "dy": dy / dist})

    offs = [0.0, 0.0, 1.6, 3.2, 5.2, 7.2]
    scales = [1.0, 1.0, 0.92, 0.72, 0.50, 0.28]
    frames = []

    for t in range(6):
        canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))

        if t <= 1:
            canvas.alpha_composite(idle, (0, 0))
            # crack lines
            n_cracks = 2 if t == 0 else 5
            for _ in range(n_cracks):
                px = rng.randint(x0 + 2, max(x0 + 3, x1 - 3))
                py = rng.randint(y0 + 2, max(y0 + 3, y1 - 3))
                ln = rng.randint(2, 5)
                ang = rng.choice([(1, 0), (0, 1), (1, 1), (1, -1)])
                for k in range(ln):
                    qx, qy = px + ang[0] * k, py + ang[1] * k
                    if 0 <= qx < W and 0 <= qy < H and alpha[qy, qx]:
                        canvas.putpixel((qx, qy), (dark[0], dark[1], dark[2], 255))
            if t == 1:
                wa = np.array(canvas)
                wa[:, :, 3] = np.where(wa[:, :, 3] > 0, 255, 0)
                whiten = np.array(canvas, dtype=np.float32)
                whiten[:, :, :3] = whiten[:, :, :3] * 0.70 + 255 * 0.30
                canvas = Image.fromarray(np.dstack([np.clip(whiten[:, :, :3], 0, 255).astype(np.uint8), wa[:, :, 3]]), "RGBA")
        else:
            f0 = scales[t]
            mag = offs[t]
            for fr in frags:
                f = max(0.10, f0 + rng.uniform(-0.04, 0.04))
                img = fr["img"]
                nw = max(1, round(img.width * f))
                nh = max(1, round(img.height * f))
                img = img.resize((nw, nh), Image.NEAREST)
                px = fr["cx"] + fr["dx"] * mag + rng.uniform(-0.4, 0.4) - nw / 2
                py = fr["cy"] + fr["dy"] * mag + mag * 0.45 + rng.uniform(-0.4, 0.4) - nh / 2
                canvas.alpha_composite(img, (int(round(px)), int(round(py))))

        # white pixel smoke / spores
        if t >= 1:
            counts = [0, 6, 14, 22, 30, 40]
            radius = [0, 2, 4, 6, 8, 11]
            for _ in range(counts[t]):
                ang = rng.uniform(0, 6.283)
                rad = rng.uniform(0, radius[t])
                px = int(round(cx + np.cos(ang) * rad * 1.1 + rng.uniform(-1, 1)))
                py = int(round(cy + np.sin(ang) * rad * 0.9 + rng.uniform(-1, 1)))
                if not (0 <= px < W and 0 <= py < H):
                    continue
                r = rng.random()
                if r < 0.66:
                    col = (255, 254, 245, 255)
                elif r < 0.88:
                    col = (205, 232, 160, 255)
                else:
                    col = (232, 214, 160, 255)
                canvas.putpixel((px, py), col)
                if t >= 2 and rng.random() < 0.30 and 0 <= px + 1 < W:
                    canvas.putpixel((px + 1, py), col)

        frames.append(canvas)

    return frames


# ---------------------------------------------------------------- sheet cuts
def cut_sheet(sheet_cfg):
    path = sheet_cfg["path"]
    if not path.exists():
        print(f"skip missing sheet: {path.name}")
        return []
    sheet = Image.open(path).convert("RGB")
    cw = sheet.width // sheet_cfg["cols"]
    chh = sheet.height // sheet_cfg["rows"]
    out = []
    for idx, name in enumerate(sheet_cfg["names"]):
        r, c = divmod(idx, sheet_cfg["cols"])
        cell = sheet.crop((c * cw, r * chh, (c + 1) * cw, (r + 1) * chh))
        sprite = fit_brick(trim(bleed(remove_bg(cell))))
        out.append((name, sprite))
        print(f"  {name}: {sprite.width}x{sprite.height}")
    return out


def checker(size, step=8):
    bmp = Image.new("RGBA", size, (255, 255, 255, 255))
    d = ImageDraw.Draw(bmp)
    for y in range(0, size[1], step):
        for x in range(0, size[0], step):
            if ((x // step) + (y // step)) % 2:
                d.rectangle([x, y, x + step - 1, y + step - 1], fill=(226, 226, 226, 255))
    return bmp


def load_font(size=16):
    for p in [r"C:\Windows\Fonts\arial.ttf", r"C:\Windows\Fonts\msyh.ttc", r"C:\Windows\Fonts\simhei.ttf"]:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def contact_sheet(sprites):
    cols = 4
    rows = (len(sprites) + cols - 1) // cols
    cw, ch = 320, 480
    pad = 10
    canvas = Image.new("RGBA", (cols * cw, rows * ch), (247, 241, 227, 255))
    font = load_font(15)
    for i, (name, im) in enumerate(sprites):
        r, c = divmod(i, cols)
        cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        cell.alpha_composite(checker((cw, ch), 16))
        big = im.resize((im.width * 8, im.height * 8), Image.NEAREST)
        cell.alpha_composite(big, ((cw - big.width) // 2, ch - 8 - big.height))
        d = ImageDraw.Draw(cell)
        d.text((8, 8), name.replace("brick_", ""), font=font, fill=(40, 50, 35, 255))
        canvas.alpha_composite(cell, (c * cw, r * ch))
    return canvas


def die_preview(sprites, frames_map):
    cols = 6
    fw, fh = 160, 240
    label_w = 210
    rows = len(sprites)
    canvas = Image.new("RGBA", (label_w + cols * fw, rows * fh), (247, 241, 227, 255))
    font = load_font(15)
    for r, (name, im) in enumerate(sprites):
        d = ImageDraw.Draw(canvas)
        d.text((8, r * fh + 8), name.replace("brick_", ""), font=font, fill=(40, 50, 35, 255))
        for c in range(cols):
            cell = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
            cell.alpha_composite(checker((fw, fh), 16))
            fr = frames_map[name][c]
            big = fr.resize((fr.width * 4, fr.height * 4), Image.NEAREST)
            cell.alpha_composite(big, ((fw - big.width) // 2, fh - 8 - big.height))
            canvas.alpha_composite(cell, (label_w + c * fw, r * fh))
    return canvas


def main():
    sprites = []
    for cfg in SHEETS:
        print(f"sheet: {cfg['path'].name}")
        sprites += cut_sheet(cfg)
    if not sprites:
        raise SystemExit("no sprites")

    frames_map = {}
    ELEM.mkdir(parents=True, exist_ok=True)
    for i, (name, im) in enumerate(sprites):
        base = ELEM / "brick" / name
        (base / "idle").mkdir(parents=True, exist_ok=True)
        (base / "die").mkdir(parents=True, exist_ok=True)
        im.save(base / "idle" / f"{name}_0.png")
        frames = make_die(im, seed=9000 + i)
        frames_map[name] = frames
        for k, fr in enumerate(frames):
            fr.save(base / "die" / f"{name}_{k}.png")

    contact_sheet(sprites).save(ELEM / "bricks_contact_sheet.png")
    die_preview(sprites, frames_map).save(ELEM / "die_preview.png")

    with open(ELEM / "sizes.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["name", "idle_w", "idle_h", "die_frames"])
        for name, im in sprites:
            w.writerow([name, im.width, im.height, len(frames_map[name])])

    print(f"done: {len(sprites)} bricks -> {ELEM}")


if __name__ == "__main__":
    main()
