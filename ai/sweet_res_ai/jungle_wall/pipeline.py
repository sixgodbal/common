# -*- coding: utf-8 -*-
"""
Jungle wall asset pipeline.
  1) python pipeline.py props   -> out/props big renders => assets/<name>.png (42x81, alpha, 12 colors)
  2) python pipeline.py sheet   -> 8x contact sheet on a checkerboard
  3) python pipeline.py compose -> multi-tile walls: key bg, scale to integer tile width
  4) python pipeline.py verify  -> print spec checks (canvas / content h / bottom / center / colors / base)
"""
import os, argparse
from PIL import Image, ImageDraw

BG = (126, 200, 227)  # #7EC8E3


def load_rgba(path):
    return Image.open(path).convert("RGBA")


def is_blue_bg(r, g, b):
    # background is the only blue-ish family in this asset set
    return (b >= g - 4) and (b > r + 6)


def bg_key(img, ref=None, t_near=34, t_far=96):
    w, h = img.size
    px = img.load()
    if ref is None:
        corners = [px[2, 2], px[w - 3, 2], px[2, h - 3], px[w - 3, h - 3]]
        ref = tuple(sorted(c[i] for c in corners)[1] for i in range(3))
    r0, g0, b0 = ref
    mask = Image.new("L", (w, h), 0)
    mp = mask.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                mp[x, y] = 0
                continue
            d = abs(r - r0) + abs(g - g0) + abs(b - b0)
            mp[x, y] = 0 if (is_blue_bg(r, g, b) and d < t_far) else 255
    out = img.copy()
    out.putalpha(mask)
    return out, ref


def trim(img):
    bbox = img.getchannel("A").getbbox()
    return img.crop(bbox) if bbox else img


def key_blue_soft(img, ref, t_near=40, t_far=150):
    w, h = img.size
    px = img.load()
    r0, g0, b0 = ref
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            d = abs(r - r0) + abs(g - g0) + abs(b - b0)
            if is_blue_bg(r, g, b) and d < t_far:
                px[x, y] = (r, g, b, 0)


def fit(img, max_w, max_h):
    s = min(max_w / img.width, max_h / img.height)
    # BOX (area average) avoids ringing when shrinking to tile size
    return img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.BOX)


def quantize_keep_alpha(img, colors=12):
    a = img.getchannel("A")
    rgb = img.convert("RGB").quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.NONE).convert("RGB")
    out = rgb.convert("RGBA")
    out.putalpha(a)
    return out


def sharpen_alpha(img, cut=128):
    a = img.getchannel("A").point(lambda v: 255 if v >= cut else 0)
    img.putalpha(a)
    return img


def canvas_place(img, cw, ch):
    c = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    c.alpha_composite(img, ((cw - img.width) // 2, ch - img.height))
    return c


def make_sheet(files, out, scale=8, cols=4, cell=(420, 760), checker=20):
    rows = (len(files) + cols - 1) // cols
    W, H = cols * cell[0], rows * cell[1]
    sheet = Image.new("RGBA", (W, H), (240, 238, 232, 255))
    d = ImageDraw.Draw(sheet)
    for i, f in enumerate(files):
        cx, cy = (i % cols) * cell[0], (i // cols) * cell[1]
        for yy in range(cy, cy + cell[1], checker):
            for xx in range(cx, cx + cell[0], checker):
                if ((xx - cx) // checker + (yy - cy) // checker) % 2 == 0:
                    d.rectangle([xx, yy, xx + checker - 1, yy + checker - 1], fill=(228, 226, 220, 255))
        img = Image.open(f).convert("RGBA")
        big = img.resize((img.width * scale, img.height * scale), Image.NEAREST)
        if big.width > cell[0] - 20 or big.height > cell[1] - 20:
            s = min((cell[0] - 20) / big.width, (cell[1] - 20) / big.height)
            big = big.resize((int(big.width * s), int(big.height * s)), Image.NEAREST)
        sheet.alpha_composite(big, (cx + (cell[0] - big.width) // 2, cy + cell[1] - 12 - big.height))
    sheet.convert("RGB").save(out)
    print("SHEET", out, sheet.size)


def do_props(src, outdir, colors, max_w, max_h, cw, ch):
    os.makedirs(outdir, exist_ok=True)
    files = sorted(f for f in os.listdir(src) if f.lower().endswith(".png") and not f.startswith("_"))
    for f in files:
        img = load_rgba(os.path.join(src, f))
        cut, ref = bg_key(img)
        cut = trim(cut)
        if cut.width == 0:
            print("EMPTY", f)
            continue
        flat = Image.new("RGBA", cut.size, ref + (255,))
        flat.alpha_composite(cut)
        small = fit(flat, max_w, max_h)
        key_blue_soft(small, ref)
        small = sharpen_alpha(small)
        small = trim(small)
        small = quantize_keep_alpha(small, colors)
        out = canvas_place(small, cw, ch)
        out.save(os.path.join(outdir, f))
        print(f"OK {f}  {cut.size} -> {small.size}  canvas {cw}x{ch}")


def do_compose(src, outdir, cols, cell=40):
    os.makedirs(outdir, exist_ok=True)
    files = sorted(f for f in os.listdir(src) if f.lower().endswith(".png") and not f.startswith("_"))
    for f in files:
        img = load_rgba(os.path.join(src, f))
        cut, ref = bg_key(img, t_near=30, t_far=260)
        cut = trim(cut)
        flat = Image.new("RGBA", cut.size, ref + (255,))
        flat.alpha_composite(cut)
        tw = cols * cell
        small = flat.resize((tw, max(1, round(flat.height * tw / flat.width))), Image.LANCZOS)
        key_blue_soft(small, ref, t_far=260)
        small = sharpen_alpha(small)
        small = quantize_keep_alpha(small, 24)
        out = canvas_place(small, tw, small.height)
        out.save(os.path.join(outdir, f))
        print(f"OK {f} -> {tw}x{small.height}  ({tw // cell} tiles wide)")


def verify(dirpath):
    files = sorted(f for f in os.listdir(dirpath) if f.endswith(".png") and not f.startswith("_"))
    print(f"{'file':30s} {'canvas':8s} {'content':8s} {'bottom':6s} {'center':7s} {'colors':6s} {'baseW':5s} spec")
    for f in files:
        img = Image.open(os.path.join(dirpath, f)).convert("RGBA")
        a = img.getchannel("A")
        bb = a.getbbox()
        if not bb:
            print(f"{f:30s} EMPTY")
            continue
        x0, y0, x1, y1 = bb
        px = a.load()
        span = 0
        for y in range(max(0, img.height - 2), img.height):
            xs = [x for x in range(img.width) if px[x, y] > 0]
            if xs:
                span = max(span, xs[-1] - xs[0] + 1)
        colors = set()
        p2 = img.load()
        for y in range(img.height):
            for x in range(img.width):
                r, g, b, al = p2[x, y]
                if al > 0:
                    colors.add((r, g, b))
        content_h = y1 - y0
        ok_h = "OK" if 49 <= content_h <= 81 else "LOW/HIGH"
        ok_b = "OK" if y1 == img.height else "BAD"
        center = (x0 + x1 - 1) / 2
        print(f"{f:30s} {img.width}x{img.height:<4} {x1-x0}x{content_h:<4} {y1:^6} {center:^7.1f} {len(colors):<6} {span:<5} {ok_h}/{ok_b}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["props", "sheet", "compose", "verify"])
    ap.add_argument("--src", default="out/props")
    ap.add_argument("--dir", default="assets")
    ap.add_argument("--out", default="out/_sheet.png")
    ap.add_argument("--scale", type=int, default=8)
    ap.add_argument("--colors", type=int, default=12)
    ap.add_argument("--cols", type=int, default=4)
    ap.add_argument("--max-w", type=int, default=40)
    ap.add_argument("--max-h", type=int, default=80)
    ap.add_argument("--cw", type=int, default=42)
    ap.add_argument("--ch", type=int, default=81)
    a = ap.parse_args()
    if a.mode == "props":
        do_props(a.src, a.dir, a.colors, a.max_w, a.max_h, a.cw, a.ch)
    elif a.mode == "verify":
        verify(a.dir)
    elif a.mode == "sheet":
        files = [os.path.join(a.dir, f) for f in sorted(os.listdir(a.dir)) if f.endswith(".png") and not f.startswith("_")]
        make_sheet(files, a.out, scale=a.scale, cols=a.cols)
    else:
        do_compose(a.src, a.dir, a.cols)


if __name__ == "__main__":
    main()
