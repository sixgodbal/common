# -*- coding: utf-8 -*-
"""探测 AI 像素图的“假像素格”尺寸，并按整数格还原"""
import os, sys
from collections import Counter
from PIL import Image

def run_mode(img, sample_rows=200):
    w, h = img.size
    px = img.load()
    hist = Counter()
    step = max(1, h // sample_rows)
    for y in range(0, h, step):
        run = 1
        prev = px[0, y]
        for x in range(1, w):
            c = px[x, y]
            if c == prev:
                run += 1
            else:
                if 2 <= run <= 24:
                    hist[run] += 1
                run = 1
                prev = c
        if 2 <= run <= 24:
            hist[run] += 1
    if not hist:
        return 1
    return hist.most_common(3)

def best_block(img, candidates):
    """候选块大小里，选“缩小再放大”误差最小的那个"""
    small = img.resize((img.width // 2, img.height // 2), Image.LANCZOS)
    best, best_err = 1, None
    for b in candidates:
        w2, h2 = small.width // b, small.height // b
        if w2 < 8 or h2 < 8:
            continue
        down = small.resize((w2, h2), Image.BOX)
        up = down.resize(small.size, Image.NEAREST)
        # 误差
        pa, pb = small.load(), up.load()
        err = 0
        for y in range(0, small.height, 7):
            for x in range(0, small.width, 7):
                ca, cb = pa[x, y], pb[x, y]
                err += abs(ca[0]-cb[0]) + abs(ca[1]-cb[1]) + abs(ca[2]-cb[2])
        if best_err is None or err < best_err:
            best, best_err = b, err
    return best

if __name__ == "__main__":
    src = sys.argv[1] if len(sys.argv) > 1 else "out/props"
    for f in sorted(os.listdir(src)):
        if not f.endswith(".png"):
            continue
        img = Image.open(os.path.join(src, f)).convert("RGB")
        print(f, "runs:", run_mode(img), "best:", best_block(img, range(3, 13)))
