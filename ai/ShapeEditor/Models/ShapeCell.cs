namespace ShapeEditor.Models;

/// 编辑器中单个格子的数据，对应 Unity 端 UISkillShapeEditorWindowV2.BombInfo。
public struct ShapeCell
{
    public int Delay;
    public ShapeType ShapeType;
    public int MarkId;
    public int ItemId;
    public int FlyId;
    public int Power;
}
