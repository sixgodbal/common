from pathlib import Path
from PIL import Image
import numpy as np

root = Path(r"D:\ai\git_tools\common\ai\sweet_res_ai\jungle_depths\bricks\out\elements_40px\brick")
for d in sorted(root.iterdir()):
    idle = d / "idle" / f"{d.name}_0.png"
    im = Image.open(idle).convert("RGBA")
    a = np.array(im)
    al = a[:, :, 3] > 0
    ys, xs = np.where(al)
    colors = len(set(map(tuple, a[al][:, :3].tolist())))
    print(f"{d.name:26s} {im.width}x{im.height}  bbox=({xs.min()},{ys.min()})-({xs.max()},{ys.max()})  colors={colors}")
