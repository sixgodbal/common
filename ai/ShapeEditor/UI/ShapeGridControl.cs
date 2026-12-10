using System;
using System.ComponentModel;
using System.Drawing;
using System.Windows.Forms;
using ShapeEditor.Models;
using ShapeEditor.Services;

namespace ShapeEditor.UI;

/// 阵型格子画布。绘制与交互对齐 Unity 端 UISkillShapeEditorWindowV2 的格子：左键点击或拖动绘制，悬停显示笔刷预览。
/// 坐标 (x, y) 与 Unity 一致：x 向右递增，y 从底部开始递增。
public sealed class ShapeGridControl : ScrollableControl
{
    private const float SpacingRatio = 0.12f;
    private const int GridMargin = 10;
    private const float MarkRatio = 0.92f;
    private const float IconRatio = 0.84f;
    private const float LabelRatio = 0.16f;

    private static readonly Color CellColor = Color.FromArgb(135, 255, 255, 255);
    private static readonly Color TypeLabelColor = Color.FromArgb(26, 31, 36);
    private static readonly Color PowerLabelColor = Color.FromArgb(102, 41, 3);
    private static readonly Color DelayLabelColor = Color.FromArgb(128, 51, 41);
    private static readonly Color HoverColor = Color.FromArgb(80, 160, 255);

    private int cellSize = 80;
    private int hoverX = -1;
    private int hoverY = -1;
    private int lastPaintX = -1;
    private int lastPaintY = -1;
    private bool painting;

    public ShapeGridControl()
    {
        DoubleBuffered = true;
        AutoScroll = true;
        ResizeRedraw = true;
        BackColor = Color.FromArgb(40, 44, 52);
        Cells = new ShapeCell[8, 8];
        UpdateScrollSize();
    }

    [DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public ShapeCell[,] Cells { get; private set; }

    public int Cols => Cells.GetLength(0);

    public int Rows => Cells.GetLength(1);

    [DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public SpriteLookup Sprites { get; set; }

    [DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public Func<ShapeCell> BrushProvider { get; set; }

    /// 只读时不能绘制，悬停的格子只显示边框，并通过 CellHovered 通知外部（x、y 为 -1 表示不在格子上）。
    [DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public bool ReadOnly { get; set; }

    public event Action<int, int> CellHovered;

    [DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public int CellSize
    {
        get => cellSize;
        set
        {
            cellSize = Math.Max(1, value);
            UpdateScrollSize();
            Invalidate();
        }
    }

    private int Spacing => (int)Math.Round(cellSize * SpacingRatio);

    private int Stride => cellSize + Spacing;

    /// 调整网格尺寸，保留仍在范围内的格子数据。
    public void SetGridSize(int cols, int rows)
    {
        ShapeCell[,] next = new ShapeCell[cols, rows];
        for (int x = 0; x < Math.Min(cols, Cols); x++)
        {
            for (int y = 0; y < Math.Min(rows, Rows); y++)
            {
                next[x, y] = Cells[x, y];
            }
        }

        Cells = next;
        hoverX = -1;
        hoverY = -1;
        UpdateScrollSize();
        Invalidate();
    }

    public void ClearCells()
    {
        Array.Clear(Cells, 0, Cells.Length);
        Invalidate();
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        Graphics g = e.Graphics;
        Point origin = ContentOrigin;
        g.TranslateTransform(AutoScrollPosition.X + origin.X, AutoScrollPosition.Y + origin.Y);

        using Font font = CreateLabelFont();
        for (int x = 0; x < Cols; x++)
        {
            for (int y = 0; y < Rows; y++)
            {
                DrawCell(g, CellRect(x, y), Cells[x, y], font);
            }
        }

        if (hoverX >= 0 && (BrushProvider != null || ReadOnly))
        {
            Rectangle rect = CellRect(hoverX, hoverY);
            if (!ReadOnly)
            {
                DrawCell(g, rect, BrushProvider(), font);
            }

            using Pen pen = new Pen(HoverColor, 2f);
            g.DrawRectangle(pen, rect);
        }
    }

    protected override void OnMouseDown(MouseEventArgs e)
    {
        base.OnMouseDown(e);
        if (ReadOnly || e.Button != MouseButtons.Left || !TryGetCell(e.Location, out int x, out int y))
        {
            return;
        }

        painting = true;
        PaintCell(x, y);
    }

    protected override void OnMouseMove(MouseEventArgs e)
    {
        base.OnMouseMove(e);
        bool hit = TryGetCell(e.Location, out int x, out int y);
        if (!hit)
        {
            x = -1;
            y = -1;
        }

        if (x != hoverX || y != hoverY)
        {
            hoverX = x;
            hoverY = y;
            Invalidate();
            CellHovered?.Invoke(x, y);
        }

        if (painting && hit && (x != lastPaintX || y != lastPaintY))
        {
            PaintCell(x, y);
        }
    }

    protected override void OnMouseUp(MouseEventArgs e)
    {
        base.OnMouseUp(e);
        if (e.Button == MouseButtons.Left)
        {
            painting = false;
        }
    }

    protected override void OnMouseLeave(EventArgs e)
    {
        base.OnMouseLeave(e);
        hoverX = -1;
        hoverY = -1;
        painting = false;
        Invalidate();
        CellHovered?.Invoke(-1, -1);
    }

    private void PaintCell(int x, int y)
    {
        Cells[x, y] = BrushProvider != null ? BrushProvider() : default;
        lastPaintX = x;
        lastPaintY = y;
        Invalidate();
    }

    private Size ContentSize => new Size(GridMargin * 2 + Cols * Stride, GridMargin * 2 + Rows * Stride);

    /// 内容小于画布时居中显示；内容超出画布时为 0，由滚动位置控制。
    private Point ContentOrigin
    {
        get
        {
            Size content = ContentSize;
            return new Point(Math.Max(0, (ClientSize.Width - content.Width) / 2), Math.Max(0, (ClientSize.Height - content.Height) / 2));
        }
    }

    private void UpdateScrollSize()
    {
        AutoScrollMinSize = ContentSize;
    }

    private Rectangle CellRect(int x, int y)
    {
        int row = Rows - 1 - y;
        return new Rectangle(GridMargin + x * Stride, GridMargin + row * Stride, cellSize, cellSize);
    }

    private bool TryGetCell(Point location, out int x, out int y)
    {
        x = -1;
        y = -1;
        Point origin = ContentOrigin;
        int localX = location.X - AutoScrollPosition.X - origin.X - GridMargin;
        int localY = location.Y - AutoScrollPosition.Y - origin.Y - GridMargin;
        if (localX < 0 || localY < 0 || localX % Stride >= cellSize || localY % Stride >= cellSize)
        {
            return false;
        }

        int col = localX / Stride;
        int row = localY / Stride;
        if (col >= Cols || row >= Rows)
        {
            return false;
        }

        x = col;
        y = Rows - 1 - row;
        return true;
    }

    private Font CreateLabelFont()
    {
        return new Font(Font.FontFamily, Math.Max(7f, cellSize * LabelRatio), FontStyle.Bold, GraphicsUnit.Pixel);
    }

    private void DrawCell(Graphics g, Rectangle rect, ShapeCell cell, Font font)
    {
        using (SolidBrush background = new SolidBrush(CellColor))
        {
            g.FillRectangle(background, rect);
        }

        if (cell.ShapeType != ShapeType.None)
        {
            MarkVisual mark = Sprites?.GetMark(cell.MarkId);
            if (mark != null)
            {
                DrawFitted(g, rect, mark.Image, MarkRatio);
            }
        }

        if (ShowsIcon(cell))
        {
            Bitmap icon = Sprites?.GetIcon(cell.ItemId);
            if (icon != null)
            {
                DrawFitted(g, rect, icon, IconRatio);
            }
        }

        DrawLabels(g, rect, cell, font);
    }

    private static bool ShowsIcon(ShapeCell cell)
    {
        return (cell.ShapeType == ShapeType.Bomb || cell.ShapeType == ShapeType.MapElem) && cell.ItemId > 0;
    }

    private static void DrawFitted(Graphics g, Rectangle cell, Image image, float ratio)
    {
        float scale = cell.Width * ratio / Math.Max(image.Width, image.Height);
        float width = image.Width * scale;
        float height = image.Height * scale;
        g.DrawImage(image, cell.X + (cell.Width - width) / 2f, cell.Y + (cell.Height - height) / 2f, width, height);
    }

    private void DrawLabels(Graphics g, Rectangle rect, ShapeCell cell, Font font)
    {
        float inset = cellSize * 0.06f;
        RectangleF area = new RectangleF(rect.X + inset, rect.Y + inset, rect.Width - inset * 2, rect.Height - inset * 2);
        string typeText = cell.ShapeType == ShapeType.None ? "空" : cell.ShapeType.ToString();
        DrawText(g, typeText, font, TypeLabelColor, area, StringAlignment.Near, StringAlignment.Near);

        if (cell.Power > 0)
        {
            DrawText(g, cell.Power.ToString(), font, PowerLabelColor, area, StringAlignment.Far, StringAlignment.Near);
        }

        if (cell.Delay > 0)
        {
            DrawText(g, cell.Delay.ToString(), font, DelayLabelColor, area, StringAlignment.Center, StringAlignment.Far);
        }
    }

    private static void DrawText(Graphics g, string text, Font font, Color color, RectangleF area, StringAlignment horizontal, StringAlignment vertical)
    {
        using StringFormat format = new StringFormat
        {
            Alignment = horizontal,
            LineAlignment = vertical,
            FormatFlags = StringFormatFlags.NoWrap,
        };
        using SolidBrush brush = new SolidBrush(color);
        g.DrawString(text, font, brush, area, format);
    }
}
