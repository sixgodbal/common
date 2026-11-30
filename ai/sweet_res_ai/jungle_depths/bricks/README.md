# 丛林深处 · 可破坏砖（12 个）

按《像素资源风格与AI提示词指南》第 9 节砖块规则设计，主题为**丛林/森林深处**，与 `jungle_depths` 现有淡绿丛林风格同色系。

## 1. 产物总览

| 文件 | 说明 |
|---|---|
| `out/jungle_bricks_a.png` | 方案图 A：4×2 共 8 个砖，2048×1536 |
| `out/jungle_bricks_b.png` | 方案图 B：2×2 共 4 个砖，1024×1536 |
| `out/elements_40px/brick/` | **游戏用切图**：12 组，每组 `idle` 1 帧 + `die` 6 帧 |
| `out/elements_40px/bricks_contact_sheet.png` | 12 个砖 idle 的 8× 总览（透明棋盘底） |
| `out/elements_40px/die_preview.png` | 12 个砖的 die 6 帧 4× 预览 |
| `out/elements_40px/_check_1x_4x.png` | 1× 比例的 4× 放大检查图 |
| `out/elements_40px/sizes.csv` | 每张图的宽高、die 帧数 |
| `refs/style_ref_jungle_bricks.png` | 组合参考图：上=现有丛林风格锚点，下=既有砖块版式 |
| `prompts/bricks_a.json` / `bricks_b.json` | 两批提示词 + seed |
| `tools/build_bricks.py` | 切图 + 去底 + 底座 + die 动画生成 |
| `tools/compose_ref.ps1` | 拼参考图 |

## 2. 12 个砖

| # | 文件 | 名称 | 定位 | 主色 |
|---|---|---|---|---|
| 1 | `brick_moss_stone` | 苔藓石砖 | 普通 | 青玉灰 + 苔绿 |
| 2 | `brick_vine_crate` | 藤蔓木箱 | 普通 | 暖木棕 + 叶绿 |
| 3 | `brick_bamboo_bundle` | 竹节捆 | 普通 | 嫩竹黄绿 + 橄榄 |
| 4 | `brick_mushroom_cap` | 巨型蘑菇砖 | 高价值 | 朱红 + 奶白点 |
| 5 | `brick_glow_fungus` | 荧光菌砖 | 特殊（发光） | 青蓝 + 墨绿 |
| 6 | `brick_honeycomb` | 蜂巢砖 | 高价值（宝箱级） | 琥珀金 |
| 7 | `brick_serpent_stone` | 远古蛇纹石 | 稀有 | 灰绿石 + 金嵌 |
| 8 | `brick_carnivorous_bud` | 食人花苞砖 | 危险/特殊 | 洋红紫 + 苔绿 |
| 9 | `brick_ruins` | 遗迹石砖 | 稀有 | 灰绿石 + 螺旋纹 |
| 10 | `brick_bird_nest` | 鸟巢砖 | 特殊（含蛋） | 木棕 + 奶白蛋 |
| 11 | `brick_tree_root` | 树根砖 | 普通 | 深根棕 + 苔绿 |
| 12 | `brick_fruit_pile` | 果堆砖 | 高价值（回复） | 红/黄/紫果 + 木箱 |

颜色语义遵循规范：普通=绿/木/石，高价值=金/琥珀/果实，特殊=荧光青/洋红，危险物有明确颜色区分。

## 3. 成品规格

| 项 | 数值 |
|---|---|
| 画布宽 | **40px**（严格 1 格） |
| 画布高 | **53px**（`brick_moss_stone` 为 55px） |
| 锚点 | **bottom-left**，底座中心 = 格子中心 |
| 放置 | `x = col*40`，`y = (row+1)*40 - sprite.height` |
| 色数 | 每组 **20–22 色**（含底座） |
| 透明 | RGBA，Alpha 二值化，无半透明羽化 |
| 描边 | 保留原 1px 深色描边 + 碎块 1px 深色断口 |

### 底座处理

AI 原始出图的砖偏扁（内容仅 40×41~47），正面带不足 10px。切图脚本在降采样后：

1. 按对象底部轮廓向下延展一条 **8–12px 的深色正面带**，使总高达到 53–55；
2. 正面带颜色取底部 4 行中位色，做纵向明暗渐变 + 轻微列抖动；
3. 最后统一量化到 22 色，保证与规范色数一致。

因此底部是实体正面带，不是阴影，也不会有竖条缝隙。

## 4. die 动画

每个砖 6 帧（`die/die_0.png` ~ `die/die_5.png`）：

| 帧 | 内容 |
|---|---|
| 0 | 完整砖 + 少量裂纹 |
| 1 | 裂纹增多 + 30% 闪白（受击） |
| 2 | **Voronoi 不规则碎块**开始分离（8 块） |
| 3 | 碎块外移、缩小到 72% |
| 4 | 碎块缩小到 50%，白色孢子/烟尘扩散 |
| 5 | 碎块缩小到 28%，大量白色像素孢子点 |

- 碎块用 Voronoi 分区生成，不是矩形切片；断口带 1px 深色边，碎块之间留 1–2px 透明裂缝。
- 烟尘由 1px 白色/淡绿/米色像素点组成，无模糊、无外发光。
- 所有帧同画布、同底部基线，播放时不会整体位移。

## 5. 目录

```
out/elements_40px/brick/
├─ brick_moss_stone/
│  ├─ idle/brick_moss_stone_0.png
│  └─ die/brick_moss_stone_0..5.png
├─ brick_vine_crate/
...
└─ brick_fruit_pile/
```

## 6. 复现

```powershell
cd D:\ai\git_tools\common\ai\sweet_res_ai\jungle_depths\bricks

# 参考图
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\compose_ref.ps1

# 出图（已出过可跳过）
powershell -NoProfile -ExecutionPolicy Bypass -File D:\ai\git_tools\common\ai\sweet_cg\tools\ark_image.ps1 `
  -Prompts .\prompts\bricks_a.json -OutDir .\out -Size "2048x1536,2K"
powershell -NoProfile -ExecutionPolicy Bypass -File D:\ai\git_tools\common\ai\sweet_cg\tools\ark_image.ps1 `
  -Prompts .\prompts\bricks_b.json -OutDir .\out -Size "1024x1536,2K"

# 切图 + die 动画（不调用 API）
python .\tools\build_bricks.py

# 1× 检查图
python .\tools\make_1x_check.py

# 尺寸/色数验收
python .\tools\verify.py
```

## 7. 备注

- `brick_mushroom_cap`、`brick_carnivorous_bud`、`brick_bird_nest` 的顶部是装饰化小道具造型，不是严格平顶方砖；底座仍严格 1 格。
- 若需要严格的 `hit` 3–4 帧（抖动/裂痕不碎），可在 `build_bricks.py` 里复用 die_0/die_1 再补 2 帧。
- 正式进游戏前建议在 Aseprite 里逐帧检查 1× 下的碎块是否仍有浅色外缘；当前已用亮边阈值清理 3 轮。
