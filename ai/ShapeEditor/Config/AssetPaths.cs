using System.IO;
using System.Linq;

namespace ShapeEditor.Config;

/// 所有资源路径都由 Config.txt 中的两个目录推导：Unity 工程目录下的 Assets，以及配置表目录下的 Battle 表。
/// 目录为空时路径也为空，读取方会直接视为不存在。
public sealed class AssetPaths
{
    public AssetPaths(string unityProjectDir, string configTableDir)
    {
        UnityProjectDir = unityProjectDir;
        ConfigTableDir = configTableDir;
    }

    public string UnityProjectDir { get; }

    public string ConfigTableDir { get; }

    public string AssetRoot => Under(UnityProjectDir, "Assets");

    public string ShapeDir => Under(AssetRoot, "Data", "Shape");

    public string MarkDir => Under(AssetRoot, "Data", "Prefabs", "Mark");

    public string SpriteDir => Under(AssetRoot, "Data", "Sprites");

    public string FlyItemXlsx => Under(ConfigTableDir, "Battle", "FlyItem.xlsx");

    public string ShapeConfigXlsx => Under(ConfigTableDir, "Battle", "Shape.xlsx");

    public string LevelXlsx => Under(ConfigTableDir, "Battle", "Level.xlsx");

    public string SpawnerXlsx => Under(ConfigTableDir, "Battle", "Spawner.xlsx");

    public string SnakeBodyXlsx => Under(ConfigTableDir, "Battle", "SnakeBody.xlsx");

    public string BossXlsx => Under(ConfigTableDir, "Boss.xlsx");

    public string SkillXlsx => Under(ConfigTableDir, "Skill.xlsx");

    public string BuffXlsx => Under(ConfigTableDir, "Buff.xlsx");

    public string UserExploreXlsx => Under(ConfigTableDir, "UserExplore.xlsx");

    public string MarkPrefabPath(int markId)
    {
        string name = markId == 0 ? "mark" : "mark_" + markId;
        return Under(MarkDir, name + ".prefab");
    }

    private static string Under(string root, params string[] parts)
    {
        if (string.IsNullOrEmpty(root))
        {
            return string.Empty;
        }

        return Path.Combine(new[] { root }.Concat(parts).ToArray());
    }
}
