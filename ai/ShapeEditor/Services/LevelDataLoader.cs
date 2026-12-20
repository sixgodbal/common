using System.Collections.Generic;
using ShapeEditor.Config;
using ShapeEditor.Models;

namespace ShapeEditor.Services;

/// 从配置表目录读取关卡页签需要的数据。
public static class LevelDataLoader
{
    public static LevelData Load(AssetPaths paths)
    {
        return new LevelData
        {
            Levels = ConfigTableReader.Read(paths.LevelXlsx),
            Spawners = ById(ConfigTableReader.Read(paths.SpawnerXlsx)),
        };
    }

    private static Dictionary<int, Dictionary<string, string>> ById(List<Dictionary<string, string>> records)
    {
        Dictionary<int, Dictionary<string, string>> result = new Dictionary<int, Dictionary<string, string>>();
        foreach (Dictionary<string, string> record in records)
        {
            result[record.Int("ID")] = record;
        }

        return result;
    }
}
