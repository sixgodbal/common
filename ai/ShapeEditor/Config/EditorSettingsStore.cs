using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

namespace ShapeEditor.Config;

/// 读写 Config.txt，位于 ShapeEditor.exe 同目录。文件不存在时创建模板。
public static class EditorSettingsStore
{
    private const string FileName = "Config.txt";
    private const string UnityProjectSection = "UnityProjectDirs";
    private const string ConfigTableSection = "ConfigTableDirs";

    private const string Template =
        "# 阵型编辑器目录配置\r\n" +
        "# 每个段下列出候选目录，按从上到下的顺序查找，第一个存在的目录即为当前使用的目录。\r\n" +
        "# 以 # 或 ; 开头的行是注释。\r\n" +
        "# 用“浏览”选择的目录会自动排到最前面并保存（保存时会按本格式重写本文件）。\r\n" +
        "\r\n" +
        "[UnityProjectDirs]\r\n" +
        "\r\n" +
        "[ConfigTableDirs]\r\n";

    public static string FilePath => Path.Combine(AppContext.BaseDirectory, FileName);

    public static EditorSettings Load(out string warning)
    {
        warning = null;
        if (!File.Exists(FilePath))
        {
            return CreateTemplate(out warning);
        }

        try
        {
            return Parse(File.ReadAllLines(FilePath), out warning);
        }
        catch (Exception e) when (e is IOException || e is UnauthorizedAccessException)
        {
            warning = "读取 Config.txt 失败: " + e.Message;
            return new EditorSettings();
        }
    }

    public static void Save(EditorSettings settings)
    {
        StringBuilder text = new StringBuilder();
        text.Append(Template.Substring(0, Template.IndexOf("[UnityProjectDirs]", StringComparison.Ordinal)));
        text.Append("[" + UnityProjectSection + "]\r\n");
        AppendLines(text, settings.UnityProjectDirs);
        text.Append("\r\n[" + ConfigTableSection + "]\r\n");
        AppendLines(text, settings.ConfigTableDirs);
        File.WriteAllText(FilePath, text.ToString(), Encoding.UTF8);
    }

    private static EditorSettings CreateTemplate(out string warning)
    {
        try
        {
            File.WriteAllText(FilePath, Template, Encoding.UTF8);
            warning = "未找到 Config.txt，已在程序目录创建模板，请填写目录后重新读取";
        }
        catch (Exception e) when (e is IOException || e is UnauthorizedAccessException)
        {
            warning = "未找到 Config.txt，且创建模板失败: " + e.Message;
        }

        return new EditorSettings();
    }

    private static EditorSettings Parse(string[] lines, out string warning)
    {
        EditorSettings settings = new EditorSettings();
        List<string> current = null;
        List<string> unknownSections = new List<string>();

        foreach (string raw in lines)
        {
            string line = raw.Trim();
            if (line.Length == 0 || line[0] == '#' || line[0] == ';')
            {
                continue;
            }

            if (line[0] == '[' && line[^1] == ']')
            {
                string name = line.Substring(1, line.Length - 2).Trim();
                current = name switch
                {
                    UnityProjectSection => settings.UnityProjectDirs,
                    ConfigTableSection => settings.ConfigTableDirs,
                    _ => null,
                };
                if (current == null)
                {
                    unknownSections.Add(name);
                }

                continue;
            }

            current?.Add(line);
        }

        settings.Normalize();
        warning = unknownSections.Count > 0 ? "Config.txt 中有未识别的段: " + string.Join(", ", unknownSections) : null;
        return settings;
    }

    private static void AppendLines(StringBuilder text, List<string> dirs)
    {
        foreach (string dir in dirs)
        {
            text.Append(dir + "\r\n");
        }
    }
}
