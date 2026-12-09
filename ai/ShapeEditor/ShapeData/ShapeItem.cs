using System;

// 无命名空间：BinaryFormatter 写入的类型名必须是 ShapeItem，与 Unity 端全局命名空间的类型一致。
/// 阵型中的单个元素。字段名参与序列化，必须与 Unity 端 ShapeItem 保持一致，不要改名。
[Serializable]
public struct ShapeItem
{
    public int x;
    public int y;
    public int shapeType;
    public int flyId;
    public int item_id;
    public int mark_id;
    public int delay;
    public int[] extra;
    public int power;
}
