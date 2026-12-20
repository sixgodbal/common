using System.Collections.Generic;
using ShapeEditor.Models;

namespace ShapeEditor.Services;

/// 解析 Spawner 的固定怪物（fixList）和随机怪物（randomList + randomWeight）。
/// 格式为 "怪物ID,数量|怪物ID,数量"，与游戏端 SpawnerSystem 的解析保持一致。
public static class SpawnerParser
{
    public static List<SpawnerEntry> Entries(Dictionary<string, string> spawner)
    {
        List<SpawnerEntry> result = Parse(spawner.Text("fixList"), string.Empty, false);
        result.AddRange(Parse(spawner.Text("randomList"), spawner.Text("randomWeight"), true));
        return result;
    }

    private static List<SpawnerEntry> Parse(string groupText, string weightText, bool random)
    {
        string[] groups = groupText.Split('|');
        string[] weights = weightText.Split('|');
        List<SpawnerEntry> result = new List<SpawnerEntry>();
        for (int i = 0; i < groups.Length; i++)
        {
            if (string.IsNullOrWhiteSpace(groups[i]))
            {
                continue;
            }

            string[] parts = groups[i].Split(',');
            result.Add(new SpawnerEntry
            {
                MonsterId = ConfigRecord.ParseInt(parts[0]),
                Count = parts.Length > 1 ? ConfigRecord.ParseInt(parts[1]) : 1,
                Random = random,
                Weight = random && i < weights.Length ? ConfigRecord.ParseInt(weights[i]) : 0,
            });
        }

        return result;
    }
}
