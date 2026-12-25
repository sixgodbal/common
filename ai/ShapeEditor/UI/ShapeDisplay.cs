using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using ShapeEditor.Config;
using ShapeEditor.Models;
using ShapeEditor.Services;

namespace ShapeEditor.UI;

/// 只读阵型显示：阵型信息、格子图，以及悬停格子的详情。由 ShapeViewer 在怪物、关卡、蛇身、技能池页签共用。
public sealed class ShapeDisplay : UserControl
{
    private readonly Label shapeLabel = new Label { AutoSize = true };
    private readonly Label cellLabel = new Label { AutoSize = true };
    private readonly ShapeGridControl grid = new ShapeGridControl();
    private readonly Dictionary<int, LoadedShape> shapeCache = new Dictionary<int, LoadedShape>();

    private AssetPaths paths;
    private MonsterData data;

    public ShapeDisplay()
    {
        BuildLayout();
    }

    public void Bind(AssetPaths assetPaths, SpriteLookup sprites, MonsterData monsterData)
    {
        paths = assetPaths;
        data = monsterData;
        grid.Sprites = sprites;
        shapeCache.Clear();
        HideShape(string.Empty);
    }

    public void ShowShape(int shapeId)
    {
        cellLabel.Text = string.Empty;
        if (data == null || paths == null)
        {
            HideShape("未加载配置");
            return;
        }

        LoadedShape loaded = LoadShape(shapeId);
        shapeLabel.Text = loaded.Message;
        if (loaded.Info == null)
        {
            HideGrid();
            return;
        }

        (int cols, int rows) = ShapeInfoMapper.GetGridSize(loaded.Info);
        grid.SetGridSize(Math.Clamp(cols, 1, 100), Math.Clamp(rows, 1, 100));
        grid.ClearCells();
        ShapeInfoMapper.ApplyShapeInfo(loaded.Info, grid.Cells);
        grid.Visible = true;
        FitGrid();
        grid.Invalidate();
    }

    public void HideShape(string message)
    {
        shapeLabel.Text = message;
        cellLabel.Text = string.Empty;
        HideGrid();
    }

    private void BuildLayout()
    {
        grid.ReadOnly = true;
        grid.Dock = DockStyle.Fill;
        grid.Visible = false;
        grid.SizeChanged += (_, _) =>
        {
            if (grid.Visible)
            {
                FitGrid();
            }
        };
        grid.CellHovered += (x, y) => cellLabel.Text = x < 0 ? string.Empty : DescribeCell(x, y);

        TableLayoutPanel layout = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 3 };
        layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        layout.RowStyles.Add(new RowStyle(SizeType.Percent, 100F));
        layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        layout.Controls.Add(shapeLabel, 0, 0);
        layout.Controls.Add(grid, 0, 1);
        layout.Controls.Add(cellLabel, 0, 2);

        Dock = DockStyle.Fill;
        Controls.Add(layout);
    }

    private void HideGrid()
    {
        grid.Visible = false;
        grid.SetGridSize(1, 1);
        grid.ClearCells();
    }

    private LoadedShape LoadShape(int shapeId)
    {
        if (!shapeCache.TryGetValue(shapeId, out LoadedShape loaded))
        {
            loaded = ReadShape(shapeId);
            shapeCache[shapeId] = loaded;
        }

        return loaded;
    }

    private LoadedShape ReadShape(int shapeId)
    {
        if (!data.Shapes.TryGetValue(shapeId, out Dictionary<string, string> row))
        {
            return new LoadedShape { Message = $"阵型 {shapeId}：阵型表中不存在" };
        }

        string head = $"阵型 {shapeId}  {ConfigRecord.Show(row.Text("des"))}  形状：{ConfigRecord.Show(row.Text("col4"))}";
        string res = row.Text("res");
        if (string.IsNullOrWhiteSpace(paths.ShapeDir) || string.IsNullOrWhiteSpace(res))
        {
            return new LoadedShape { Message = head + "（未找到 Unity 工程目录）" };
        }

        if (!File.Exists(ShapeFileService.GetFilePath(paths.ShapeDir, res)))
        {
            return new LoadedShape { Message = head + "（阵型文件不存在）" };
        }

        try
        {
            ShapeInfo info = ShapeFileService.Load(paths.ShapeDir, res);
            (int cols, int rows) = ShapeInfoMapper.GetGridSize(info);
            return new LoadedShape
            {
                Info = info,
                Message = $"{head}    网格 {cols}x{rows}    元素 {info.list.Count} 个",
            };
        }
        catch (Exception ex)
        {
            return new LoadedShape { Message = head + $"（解析失败：{ex.Message}）" };
        }
    }

    private void FitGrid()
    {
        const float spacing = 1.12f;
        const int padding = 40;
        float width = (grid.ClientSize.Width - padding) / (grid.Cols * spacing);
        float height = (grid.ClientSize.Height - padding) / (grid.Rows * spacing);
        grid.CellSize = (int)Math.Clamp(Math.Min(width, height), 12f, 120f);
        grid.PerformLayout();
    }

    private string DescribeCell(int x, int y)
    {
        string head = $"格子 ({x}, {y})";
        ShapeCell cell = grid.Cells[x, y];
        if (cell.ShapeType == ShapeType.None)
        {
            return head + "    空";
        }

        string fly = cell.FlyId.ToString();
        if (data != null && data.FlyNames.TryGetValue(cell.FlyId, out string flyName) && !string.IsNullOrWhiteSpace(flyName))
        {
            fly = $"{cell.FlyId} {flyName}";
        }

        return $"{head}    类型 {cell.ShapeType}    威力 {cell.Power}    延迟 {cell.Delay}    "
            + $"道具 {cell.ItemId}    标记 {cell.MarkId}    飞行物 {fly}";
    }

    private sealed class LoadedShape
    {
        public ShapeInfo Info { get; init; }

        public string Message { get; init; }
    }
}
