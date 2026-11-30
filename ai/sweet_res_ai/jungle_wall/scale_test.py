# -*- coding: utf-8 -*-
import os
from PIL import Image, ImageFilter

SRC = "out/props"
OUT = "out/_scale_test"
os.makedirs(OUT, exist_ok=True)

def cut(img):
    w, h = img.size
    px = img.load()
    m = Image.new("L", (w, h), 0)
    mp = m.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            blue = (b >= g - 4) and (b > r + 6)
            mp[x, y] = 0 if blue else 255
    out = img.copy(); out.putalpha(m)
    bb = m.getbbox()
    return out.crop(bb) if bb else out

def q(img, n):
    a = img.getchannel("A")
    rgb = img.convert("RGB").quantize(colors=n, method=Image.MEDIANCUT, dither=Image.NONE).convert("RGB")
    o = rgb.convert("RGBA"); o.putalpha(a)
    return o

for name in ["2206_mushrooms", "2203_fern", "2210_bamboo", "2201_tree_trunk"]:
    im = Image.open(os.path.join(SRC, name + ".png")).convert("RGBA")
    c = cut(im)
    H = 60
    W = max(1, round(c.width * H / c.height))
    # A: 平铺平均 -> 12 色
    a = c.resize((W, H), Image.BOX)
    a = q(a, 12)
    a.save(os.path.join(OUT, name + "_A_box12.png"))
    # B: 先高分辨率量化 12 -> 平均 -> 再量化 8
    b = q(c, 12).resize((W, H), Image.BOX)
    b = q(b, 8)
    b.save(os.path.join(OUT, name + "_B_pre12_box8.png"))
    # C: 缩到 2 倍 -> 中值去噪 -> 最近邻到目标
    cc = c.resize((W * 2, H * 2), Image.BOX)
    cc = cc.filter(ImageFilter.MedianFilter(3))
    cc = cc.resize((W, H), Image.LANCZOS)
    cc = q(cc, 10)
    cc.save(os.path.join(OUT, name + "_C_med10.png"))
    print(name, "->", W, H)
