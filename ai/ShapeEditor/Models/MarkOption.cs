namespace ShapeEditor.Models;

/// 预警选项，来自 Assets/Data/Prefabs/Mark 下的 prefab。
public sealed class MarkOption
{
    public string Name { get; init; }
    public string Path { get; init; }
    public int MarkId { get; init; }

    public override string ToString() => Name;
}
