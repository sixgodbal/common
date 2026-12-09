using System;
using System.Collections.Generic;
using System.Linq;

namespace ShapeEditor.Config;

/// Config.txt 的内容。每项都是候选目录列表，按顺序查找，第一个存在的目录即为当前使用的目录。
public sealed class EditorSettings
{
    public List<string> UnityProjectDirs { get; set; } = new List<string>();

    public List<string> ConfigTableDirs { get; set; } = new List<string>();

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
        UnityProjectDirs = Clean(UnityProjectDirs);
        ConfigTableDirs = Clean(ConfigTableDirs);
    }

    private static void MoveToFront(List<string> list, string dir)
    {
        string value = dir.Trim();
        list.RemoveAll(item => string.Equals(item, value, StringComparison.OrdinalIgnoreCase));
        list.Insert(0, value);
    }

    private static List<string> Clean(List<string> dirs)
    {
        List<string> result = new List<string>();
        foreach (string dir in dirs)
        {
            string value = dir.Trim();
            if (value.Length > 0 && !result.Any(item => string.Equals(item, value, StringComparison.OrdinalIgnoreCase)))
            {
                result.Add(value);
            }
        }

        return result;
    }
}
