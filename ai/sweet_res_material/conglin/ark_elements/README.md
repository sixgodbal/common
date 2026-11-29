# conglin 元素切图（方舟生图 → 40px 小图）

把 `../5bfdc03aa36f773b9e651b7c7ddce282.png`（丛林地图）里的元素，按
`../../像素资源风格与AI提示词指南.md` 与 `参照-*` 的规则重新生成为**独立小图**并切好。

> 生图模型：火山方舟 `doubao-seedream-5-5-261028`（OpenCode 里登记为 `ark/doubao-seedream-5-5`）
> 参考图：`../grid_40px/conglin_40px_1280x720.png`（同一张图对齐到 40px 网格后的版本）

---

## 1. 产物

```
ark_elements/
├─ sheets/                       # 方舟原始出图（2 张元素表 + 1 张砖块表 + 1 张门 + 2 张桥）
│   ├─ conglin_elements_a.png    # 1280x1920，4x4：地板 / 墙 / 道具
│   ├─ conglin_elements_b.png    # 1280x1920，4x4：水面装饰 / 小装饰 / 小道具
│   ├─ conglin_bricks.png        # 1280x768，1x4：石砖 / 苔石砖 / 草块 / 木桩砖
│   ├─ conglin_gate.png          # 1200x1000：3x2 遗迹门
│   ├─ conglin_bridge.png        # 2048x1024：3x1 木桥
│   └─ conglin_bridge_broken.png # 2048x1024：3x1 断桥
├─ elements_40px/                # ★ 游戏用切图
│   ├─ floor/    4 张  40x40     # 草 / 石板路 / 泥土 / 水面（四边无缝）
│   ├─ wall/     4 张  40 x 31~48
│   ├─ brick/    4 张  40 x 39~41
│   ├─ prop/    12 张  40 x 23~52
│   ├─ water/    4 张  40 x 21~23
│   ├─ deco/     4 张  40 x 15~31
│   ├─ compose/  3 张  120 x 40~81
│   ├─ sizes.csv                 # 每张图的实际宽高
│   ├─ elements_contact_sheet.png# 全部元素及尺寸总览
│   └─ floors_tiling_check.png   # 地板 3x3 平铺检查
├─ demo_map_20x20/               # 用切图拼的 20x20 示例地图（不调用 API）
│   ├─ floor_layer.png / object_layer.png
│   ├─ map_20x20.png / _2x.png / _gridcheck.png
├─ prompts/                      # 每次生图用的 prompt + seed
└─ tools/
    ├─ build_elements.py         # 切图（去底、去投影、无缝化、缩放到 40px）
    └─ build_demo_map.py         # 拼装示例地图
```

### 元素清单

| 分类 | 文件 |
|---|---|
| 地板 `floor/` | `floor_grass` `floor_stone_path` `floor_dirt` `floor_water` |
| 墙 `wall/` | `wall_hedge` `wall_stump` `wall_palm` `wall_ruin_pillar` |
| 可破坏砖 `brick/` | `brick_stone` `brick_stone_moss` `brick_hedge` `brick_log` |
| 道具 `prop/` | `prop_cobra` `prop_snake` `prop_chest` `prop_flower_pink` `prop_button` `prop_bridge_section` `prop_ivy` `prop_fern` `prop_boulder` `prop_slab_broken` `prop_berry_shrub` `prop_signpost` |
| 水面装饰 `water/` | `water_lily_lotus` `water_lily` `water_stepping` `water_swamp` |
| 小装饰 `deco/` | `deco_grass_tuft` `deco_pebbles` `deco_mushrooms` `deco_flower_yellow` |
| 组合墙 `compose/` | `gate_ruin`（3x2，120x81）`bridge_h`（3x1，120x56）`bridge_broken_h`（3x1，120x40） |

---

## 2. 尺寸与对格规则

| 类别 | 画布 | 锚点 | 说明 |
|---|---|---|---|
| 地板 | 40×40 | 左上 | 四边无缝；四方向翻转复用 |
| 墙 | 40 × 31~48 | **底边对齐** | 底座宽 40 = 一格，只向上溢出；水平居中 |
| 砖 | 40 × 39~41 | 底边对齐 | 顶面约 40×30 + 正面深色带；水平居中 |
| 小道具 | 40 × h | 底边对齐 | 宽度归一化到 40 内，保持原比例 |
| 水面/小装饰 | 40 × h | 底边对齐 | 保持元素表内的相对大小 |
| 组合墙 | 120 × h | 底边对齐 | 3 格宽整数倍 |

摆放公式（与 jungle_depths 一致）：

```
x = col * 40
y = (row + 1) * 40 - sprite.height
```

`demo_map_20x20/map_20x20_gridcheck.png` 是 40px 红线验收图：所有元素底边都落在格线上。

---

## 3. 生图规则（prompt 要点）

- 一张图里放 4×4 个元素，每格 **320×480**，格子底部 **320×320 = 1 格（8×）**；
  道具可向上长进额外的 160px，保证底座居中、贴格子底边。
- 平涂奶油底 `#F7F1E3`，**不画投影、不画地面**，方便脚本一键去底。
- 砖块单独出一张 1×4（每格 320×768），要求**顶面是正俯视的 320×320 方块 + 100px 正面**
  （第一版砖块被画成 3/4 小方块，只有 26px 高，所以重出了这一张）。
- 遗迹门 / 桥单独出图，按 3 格宽整数倍要求画布。
- 6 张图共用同一张参考图 + 同一段风格前缀，保证与源图同色系。

prompt 与 seed 见 `prompts/`。

---

## 4. 切图处理（build_elements.py）

1. **去底**：奶油色按连通域删除（含拱门内部的封闭奶油区）；贴边的软投影一并删除。
2. **去浅色毛边**：轮廓外 1~2px 的浅色/投影残边按亮度+饱和度阈值删除。
3. **缩放**：按类别目标框等比缩到 40px 宽（`Image.LANCZOS`，预乘 alpha，避免奶油色边）。
4. **Alpha 二值化**：保持像素硬边，不留半透明羽化。
5. **地板无缝化**：把接缝移到图中央，用 6px 羽化与未偏移副本混合（offset-filter），
   再做 32 色量化；`floors_tiling_check.png` 里 3×3 平铺无接缝。
6. **去上一行的残片**：元素表每行底部贴边，会漏 1~30px 到下一行，切图时裁掉顶部 30px
   并清理贴顶小连通块。

---

## 5. 复现

```powershell
cd D:\Sixgod\MyGit\common\ai\sweet_res_material\conglin\ark_elements

# 1) 重新出图（会消耗方舟额度，已出过可跳过）
& D:\Sixgod\MyGit\common\ai\sweet_cg\tools\ark_image.ps1 -Prompts prompts\sheet_a.json   -OutDir sheets -Size 1280x1920,2K
& D:\Sixgod\MyGit\common\ai\sweet_cg\tools\ark_image.ps1 -Prompts prompts\sheet_b.json   -OutDir sheets -Size 1280x1920,2K
& D:\Sixgod\MyGit\common\ai\sweet_cg\tools\ark_image.ps1 -Prompts prompts\bricks.json    -OutDir sheets -Size 1280x640,1280x768,2K
& D:\Sixgod\MyGit\common\ai\sweet_cg\tools\ark_image.ps1 -Prompts prompts\gate.json      -OutDir sheets -Size 1200x1000,2048x2048
& D:\Sixgod\MyGit\common\ai\sweet_cg\tools\ark_image.ps1 -Prompts prompts\bridges.json   -OutDir sheets -Size 1200x600,2048x1024

# 2) 本地切图（不调用 API）
python tools\build_elements.py

# 3) 拼 20x20 示例地图（不调用 API）
python tools\build_demo_map.py
```

> 注意：方舟图片接口要求最小 921600 像素，`1200x600` 会被拒；脚本会自动回退到 `2048x1024`，
> 切图时按内容宽度等比缩放，不受影响。

---

## 6. 已知差异 / 可再改

- **墙偏矮**：本套墙高 31–48，原资源规范是 49–81。原因是这张图的草块/树桩本身就是矮胖风格；
  宽度必须保持 40（底座 = 1 格），不能横向放大。要严格 49+ 需重出更瘦高的墙。
- **砖偏扁**：重出后为 40×39~41（规范 49–60），同样是原图砖块比例偏扁。
- **遗迹门是 3/4 透视**：门洞透明、可透视到后面地板，视觉上比纯俯视更立体；底座仍按 3×2 格对齐。
- **个别小元素仍带 1px 浅边**（如宝箱、荷叶）：可用 Aseprite 再擦，或把
  `strip_light_border(rounds=3)` 调大。
- 地板是从 AI 正方形贴图降采样 + 无缝化得到的，放大看图案重复度比手绘高。
