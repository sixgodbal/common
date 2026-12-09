namespace ShapeEditor.Models;

/// 飞行物选项，来自 FlyItem.xlsx 的 ID 与 des 列。
public sealed class FlyOption
{
    public int Id { get; init; }
    public string Des { get; init; }

    public override string ToString() => string.IsNullOrWhiteSpace(Des) ? Id.ToString() : Des;
}
