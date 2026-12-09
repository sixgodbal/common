using System;
using System.Collections.Generic;
using System.IO;
using ShapeEditor.Models;

namespace ShapeEditor.Services;

/// 读取预警列表：mark.prefab 为 ID 0，mark_N.prefab 为 ID N。
public static class MarkOptionLoader
{
    private const string Prefix = "mark_";

    public static List<MarkOption> Load(string markDir)
    {
        List<MarkOption> options = new List<MarkOption>();
        if (!Directory.Exists(markDir))
        {
            return options;
        }

        foreach (string path in Directory.EnumerateFiles(markDir, "*.prefab", SearchOption.AllDirectories))
        {
            string name = System.IO.Path.GetFileNameWithoutExtension(path);
            options.Add(new MarkOption { Name = name, Path = path, MarkId = NameToId(name) });
        }

        options.Sort((a, b) =>
        {
            int idCompare = a.MarkId.CompareTo(b.MarkId);
            return idCompare != 0 ? idCompare : string.Compare(a.Name, b.Name, StringComparison.OrdinalIgnoreCase);
        });
        return options;
    }

    private static int NameToId(string name)
    {
        if (string.Equals(name, "mark", StringComparison.OrdinalIgnoreCase))
        {
            return 0;
        }

        if (name.StartsWith(Prefix, StringComparison.OrdinalIgnoreCase) &&
            int.TryParse(name.Substring(Prefix.Length), out int id))
        {
            return id;
        }

        return 0;
    }
}
