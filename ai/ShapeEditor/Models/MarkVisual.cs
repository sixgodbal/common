using System.Drawing;

namespace ShapeEditor.Models;

/// 预警的显示图片，已应用 SpriteRenderer 的颜色。
public sealed class MarkVisual
{
    public Bitmap Image { get; init; }
}
