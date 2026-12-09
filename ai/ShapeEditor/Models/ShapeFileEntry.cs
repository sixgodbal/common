namespace ShapeEditor.Models;

/// 阵型文件列表项。显示为“文件名(描述)”，没有描述时只显示文件名。
public sealed class ShapeFileEntry
{
    public string Name { get; init; }
    public string Description { get; init; }

    public override string ToString() => string.IsNullOrWhiteSpace(Description) ? Name : $"{Name}({Description})";
}
