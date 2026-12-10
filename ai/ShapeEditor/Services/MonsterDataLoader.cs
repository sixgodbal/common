using System.Collections.Generic;
using ShapeEditor.Config;
using ShapeEditor.Models;

namespace ShapeEditor.Services;

/// 从配置表目录读取怪物页签需要的数据。
public static class MonsterDataLoader
{
    public static MonsterData Load(AssetPaths paths)
    {
        return new MonsterData
        {
            Monsters = ConfigTableReader.Read(paths.BossXlsx),
            Skills = ById(ConfigTableReader.Read(paths.SkillXlsx)),
            Shapes = ById(ConfigTableReader.Read(paths.ShapeConfigXlsx)),
            BuffNames = Names(ConfigTableReader.Read(paths.BuffXlsx)),
            FlyNames = Names(ConfigTableReader.Read(paths.FlyItemXlsx)),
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

    private static Dictionary<int, string> Names(List<Dictionary<string, string>> records)
    {
        Dictionary<int, string> result = new Dictionary<int, string>();
        foreach (Dictionary<string, string> record in records)
        {
            result[record.Int("ID")] = record.Text("des");
        }

        return result;
    }
}
