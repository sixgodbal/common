# EnemyTool

Boss 配置表（`Boss.xlsx`）里的怪物查看器，直接读取 Excel，显示每个怪物当前的血量、行为树、技能、阵型等信息。阵型以格子图的形式显示，鼠标悬停在格子上可以看到该格子的详细信息。

## 运行

双击 `run.bat`，或者：

```
pip install openpyxl
python enemy_tool.py
```

## 数据来源

配置表目录写在 `enemy_tool.py` 顶部的 `XLS_ROOTS`，按顺序查找，第一个存在的生效（与 `开始.txt` 的顺延规则一致）。读取的文件：

- `xls/Boss.xlsx`：怪物本体（血量、行为树、技能 ID、掉落等）
- `xls/Skill.xlsx`：技能（类型、冷却、通用参数）
- `xls/Battle/Shape.xlsx`：阵型（描述、形状、资源名）
- `xls/Battle/FlyItem.xlsx`：飞行物描述
- `xls/Buff.xlsx`：Buff 效果名称

阵型格子数据来自 Unity 工程的 `Assets/Data/Shape/<资源名>.bytes`，Unity 工程目录写在 `UNITY_PROJECT_DIRS`。`nrbf.py` 负责解析这些 .NET BinaryFormatter 格式的文件，不需要 .NET 运行时。

点击界面的“刷新”按钮可重新读取 Excel 和阵型文件，无需重启。

## 界面说明

- 右侧详情下方的“阵型”下拉框列出该怪物所有带阵型的技能，选择后在下方显示对应的格子图。
- 格子图中每个格子左上角为类型，右上角为威力（大于 0 时显示），底部为延迟（大于 0 时显示）。没有元素的格子显示“空”。
- 鼠标悬停在格子上，下方会显示该格子的坐标、类型、威力、延迟、道具 ID、标记 ID 和飞行物。

## 说明

- 技能类型中，3 泡泡阵、4 Buff效果、5 碰撞效果 来自 `Skill.xlsx` 表头；其他类型显示为数字。
- Buff 效果的名称按 `Buff.xlsx` 的 ID 查找，查不到则显示“Buff表中无此ID”。
- 部分旧阵型文件没有 `mark_id` 字段，显示为 0。
