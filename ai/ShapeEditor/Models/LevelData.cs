using System.Collections.Generic;

namespace ShapeEditor.Models;

/// 关卡页签用到的配置表：关卡、Spawner。怪物信息从 MonsterData 中取。
public sealed class LevelData
{
    public List<Dictionary<string, string>> Levels { get; init; } = new List<Dictionary<string, string>>();

    public Dictionary<int, Dictionary<string, string>> Spawners { get; init; } = new Dictionary<int, Dictionary<string, string>>();
}
