using System.Collections.Generic;
using ShapeEditor.Models;

namespace ShapeEditor.Services;

/// 格子与 ShapeInfo 之间的转换，导出规则与 Unity 端 UISkillShapeEditorWindowV2.OnClick_Export 一致。
public static class ShapeInfoMapper
{
    public static (int cols, int rows) GetGridSize(ShapeInfo info)
    {
        int rows = info.row != 0 ? info.row : (info.center_x - 1) * 2 + 1;
        int cols = info.col != 0 ? info.col : (info.center_y - 1) * 2 + 1;
        return (cols, rows);
    }

    public static ShapeInfo ToShapeInfo(ShapeCell[,] cells, int centerX, int centerY)
    {
        int cols = cells.GetLength(0);
        int rows = cells.GetLength(1);
        ShapeInfo info = new ShapeInfo { row = rows, col = cols, center_x = centerX, center_y = centerY };

        for (int y = rows - 1; y >= 0; y--)
        {
            for (int x = 0; x < cols; x++)
            {
                if (TryCreateItem(x, y, cells[x, y], out ShapeItem item))
                {
                    info.list.Add(item);
                }
            }
        }

        return info;
    }

    public static void ApplyShapeInfo(ShapeInfo info, ShapeCell[,] cells)
    {
        Dictionary<(int, int), ShapeItem> itemsByPos = new Dictionary<(int, int), ShapeItem>();
        foreach (ShapeItem item in info.list)
        {
            itemsByPos.TryAdd((item.x, item.y), item);
        }

        for (int x = 0; x < cells.GetLength(0); x++)
        {
            for (int y = 0; y < cells.GetLength(1); y++)
            {
                cells[x, y] = itemsByPos.TryGetValue((x, y), out ShapeItem item) ? ToCell(item) : default;
            }
        }
    }

    private static bool TryCreateItem(int x, int y, ShapeCell cell, out ShapeItem item)
    {
        item = new ShapeItem { x = x, y = y, delay = cell.Delay, shapeType = (int)cell.ShapeType };
        switch (cell.ShapeType)
        {
            case ShapeType.Bomb:
            case ShapeType.MapElem:
                item.item_id = cell.ItemId;
                item.mark_id = cell.MarkId;
                item.flyId = cell.FlyId;
                item.power = cell.Power;
                return cell.ItemId > 0;
            case ShapeType.Flame:
                item.flyId = cell.FlyId;
                return true;
            case ShapeType.Define:
                item.mark_id = cell.MarkId;
                item.flyId = cell.FlyId;
                return true;
            default:
                return false;
        }
    }

    private static ShapeCell ToCell(ShapeItem item)
    {
        return new ShapeCell
        {
            Delay = item.delay,
            ShapeType = (ShapeType)item.shapeType,
            MarkId = item.mark_id,
            ItemId = item.item_id,
            FlyId = item.flyId,
            Power = item.power,
        };
    }
}
