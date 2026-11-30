# -*- coding: utf-8 -*-
"""整理交付目录：按游戏命名规则 <ID>.png 输出，并生成清单"""
import os, shutil, json
from PIL import Image

ROOT = os.path.dirname(os.path.abspath(__file__))

def deliver(src, dst, ids=None):
    os.makedirs(dst, exist_ok=True)
    items = []
    for f in sorted(os.listdir(src)):
        if not f.lower().endswith(".png") or f.startswith("_"):
            continue
        stem = os.path.splitext(f)[0]
        iid = stem.split("_")[0]
        if ids and iid not in ids:
            continue
        out = os.path.join(dst, iid + ".png")
        shutil.copyfile(os.path.join(src, f), out)
        im = Image.open(out)
        items.append({"id": iid, "src": stem, "file": out, "w": im.width, "h": im.height})
    return items

if __name__ == "__main__":
    wall = deliver(os.path.join(ROOT, "assets"), os.path.join(ROOT, "deliver", "wall"))
    comp = deliver(os.path.join(ROOT, "deliver", "compose_src"), os.path.join(ROOT, "deliver", "compose"))
    manifest = {"wall": wall, "compose": comp}
    with open(os.path.join(ROOT, "deliver", "manifest.json"), "w", encoding="utf-8") as fp:
        json.dump(manifest, fp, ensure_ascii=False, indent=2)
    for it in wall + comp:
        print(f'{it["id"]}  {it["w"]}x{it["h"]}  <- {it["src"]}')
