using System.Collections.Generic;

namespace ShapeEditor.Models;

/// 怪物页签用到的配置表：怪物、技能、阵型、Buff 名称、飞行物名称。
public sealed class MonsterData
{
    public List<Dictionary<string, string>> Monsters { get; init; } = new List<Dictionary<string, string>>();

    public Dictionary<int, Dictionary<string, string>> Skills { get; init; } = new Dictionary<int, Dictionary<string, string>>();

    public Dictionary<int, Dictionary<string, string>> Shapes { get; init; } = new Dictionary<int, Dictionary<string, string>>();

    public Dictionary<int, string> BuffNames { get; init; } = new Dictionary<int, string>();

    public Dictionary<int, string> FlyNames { get; init; } = new Dictionary<int, string>();
}
