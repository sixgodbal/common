using System.IO;

namespace ShapeEditor.Config;

/// 所有资源路径都由 settings.json 中的两个目录推导：Unity 工程目录下的 Assets，以及配置表目录下的 Battle 表。
public sealed class AssetPaths
{
    public AssetPaths(string unityProjectDir, string configTableDir)
    {
        UnityProjectDir = Path.GetFullPath(unityProjectDir);
        ConfigTableDir = Path.GetFullPath(configTableDir);
    }

    public string UnityProjectDir { get; }

    public string ConfigTableDir { get; }

    public string AssetRoot => Path.Combine(UnityProjectDir, "Assets");

    public string ShapeDir => Path.Combine(AssetRoot, "Data", "Shape");

    public string MarkDir => Path.Combine(AssetRoot, "Data", "Prefabs", "Mark");

    public string SpriteDir => Path.Combine(AssetRoot, "Data", "Sprites");

    public string FlyItemXlsx => Path.Combine(ConfigTableDir, "Battle", "FlyItem.xlsx");

    public string ShapeConfigXlsx => Path.Combine(ConfigTableDir, "Battle", "Shape.xlsx");

    public string MarkPrefabPath(int markId)
    {
        string name = markId == 0 ? "mark" : "mark_" + markId;
        return Path.Combine(MarkDir, name + ".prefab");
    }
}
