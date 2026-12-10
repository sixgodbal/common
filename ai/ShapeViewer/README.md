# ShapeViewer

阵型查看器：读取 Unity 工程里的阵型文件（`Assets/Data/Shape/*.bytes`），以格子图的形式显示阵型，并列出每个元素的类型、威力、延迟、道具、飞行物等信息。格子的绘制方式与 ShapeEditor 一致。

## 运行

双击 `run.bat`，或者：

```
pip install openpyxl
python shape_viewer.py
```

## 数据来源

- 阵型列表、描述、形状：配置表 `Battle/Shape.xlsx`
- 飞行物描述：配置表 `Battle/FlyItem.xlsx`
- 阵型格子数据：Unity 工程 `Assets/Data/Shape/<res>.bytes`

Unity 工程目录和配置表目录写在 `shape_viewer.py` 顶部的 `UNITY_PROJECT_DIRS`、`CONFIG_TABLE_DIRS`，按顺序查找，第一个存在的生效。

## 说明

- `.bytes` 文件是 .NET BinaryFormatter 序列化的数据，`nrbf.py` 负责解析，不需要 .NET 运行时。
- 部分旧阵型文件没有 `mark_id` 字段，显示为 0。
- 格子标签：左上角为类型，右上角为威力（大于 0 时显示），底部为延迟（大于 0 时显示）。没有元素的格子显示"空"。
