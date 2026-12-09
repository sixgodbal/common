using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json.Serialization;

namespace ShapeEditor.Config;

/// settings.json 的内容。每项都是候选目录列表，按顺序查找，第一个存在的目录即为当前使用的目录。
public sealed class EditorSettings
{
    public static readonly string[] DefaultUnityProjectDirs =
    {
        @"D:\sixgod\gitproject\test\Code\Demo",
        @"D:\sixgod\Svn\test\Code\Demo",
    };

    public static readonly string[] DefaultConfigTableDirs =
    {
        @"D:\sixgod\gitproject\test\Xls\xls",
        @"D:\sixgod\Svn\test\Xls\xls",
    };

    public List<string> UnityProjectDirs { get; set; } = new List<string>(DefaultUnityProjectDirs);

    public List<string> ConfigTableDirs { get; set; } = new List<string>(DefaultConfigTableDirs);

    /// 旧版单路径配置，仅用于读取时迁移到列表，之后不再写入。
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string UnityProjectDir { get; set; }

    /// 旧版单路径配置，仅用于读取时迁移到列表，之后不再写入。
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string ConfigTableDir { get; set; }

    public void PreferUnityProjectDir(string dir)
    {
        MoveToFront(UnityProjectDirs, dir);
    }

    public void PreferConfigTableDir(string dir)
    {
        MoveToFront(ConfigTableDirs, dir);
    }

    public void Normalize()
    {
        UnityProjectDirs = Clean(UnityProjectDirs, DefaultUnityProjectDirs);
        ConfigTableDirs = Clean(ConfigTableDirs, DefaultConfigTableDirs);

        if (!string.IsNullOrWhiteSpace(UnityProjectDir))
        {
            PreferUnityProjectDir(UnityProjectDir);
        }

        if (!string.IsNullOrWhiteSpace(ConfigTableDir))
        {
            PreferConfigTableDir(ConfigTableDir);
        }

        UnityProjectDir = null;
        ConfigTableDir = null;
    }

    private static void MoveToFront(List<string> list, string dir)
    {
        string value = dir.Trim();
        list.RemoveAll(item => string.Equals(item, value, StringComparison.OrdinalIgnoreCase));
        list.Insert(0, value);
    }

    private static List<string> Clean(List<string> dirs, string[] defaults)
    {
        List<string> result = new List<string>();
        foreach (string dir in dirs ?? new List<string>())
        {
            string value = dir?.Trim();
            if (!string.IsNullOrEmpty(value) && !result.Any(item => string.Equals(item, value, StringComparison.OrdinalIgnoreCase)))
            {
                result.Add(value);
            }
        }

        if (result.Count == 0)
        {
            result.AddRange(defaults);
        }

        return result;
    }
}
