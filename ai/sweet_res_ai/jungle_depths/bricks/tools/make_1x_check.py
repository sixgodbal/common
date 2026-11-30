from PIL import Image

src = r"D:\ai\git_tools\common\ai\sweet_res_ai\jungle_depths\bricks\out\elements_40px\bricks_contact_sheet.png"
im = Image.open(src).convert("RGBA")
w, h = im.size[0] // 8, im.size[1] // 8
small = im.resize((w, h), Image.LANCZOS)
big = small.resize((w * 4, h * 4), Image.NEAREST)
out = r"D:\ai\git_tools\common\ai\sweet_res_ai\jungle_depths\bricks\out\elements_40px\_check_1x_4x.png"
big.save(out)
print(out, small.size)
