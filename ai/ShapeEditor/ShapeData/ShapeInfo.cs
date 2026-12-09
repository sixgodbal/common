using System;
using System.Collections.Generic;

// 无命名空间：BinaryFormatter 写入的类型名必须是 ShapeInfo，与 Unity 端全局命名空间的类型一致。
/// 阵型文件的根对象。字段名参与序列化，必须与 Unity 端 ShapeInfo 保持一致，不要改名。
[Serializable]
public class ShapeInfo
{
    public int center_x;
    public int center_y;
    public int row;
    public int col;
    public List<ShapeItem> list = new List<ShapeItem>();
}
