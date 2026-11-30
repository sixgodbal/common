from PIL import Image
from collections import Counter

p = r"D:\ai\git_tools\common\ai\sweet_res_ai\jungle_depths\bricks\out\jungle_bricks_a.png"
im = Image.open(p).convert("RGBA")
print(im.size)
for xy in [(0, 0), (10, 10), (1023, 10), (5, 1530), (2040, 1530), (511, 400), (512, 400)]:
    print(xy, im.getpixel(xy))
c = Counter(im.getdata())
for col, n in c.most_common(12):
    print(col, n)
