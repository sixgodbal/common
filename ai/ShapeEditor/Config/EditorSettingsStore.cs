using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;
using ShapeEditor.Models;

namespace ShapeEditor.Config;

/// 读写 Config.txt，位于 ShapeEditor.exe 同目录。文件不存在时创建模板。
public static class EditorSettingsStore
{
    private const string FileName = "Config.txt";
    private const string UnityProjectSection = "UnityProjectDirs";
    private const string ConfigTableSection = "ConfigTableDirs";
    private const string AppearanceSection = "Appearance";
    private const string BackgroundKey = "BackgroundColor";
    private const string ShapeBackgroundKey = "ShapeBackgroundColor";
    private const string ExploreSection = "Explore";
    private const string PerGameExpKey = "PerGameExp";
    private const string ComboRulesSection = "ComboRules";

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

        if (!string.IsNullOrEmpty(settings.BackgroundColor) || !string.IsNullOrEmpty(settings.ShapeBackgroundColor))
        {
            text.Append("\r\n[" + AppearanceSection + "]\r\n");
            AppendValue(text, BackgroundKey, settings.BackgroundColor);
            AppendValue(text, ShapeBackgroundKey, settings.ShapeBackgroundColor);
        }

        if (settings.PerGameExp.HasValue)
        {
            text.Append("\r\n[" + ExploreSection + "]\r\n");
            AppendValue(text, PerGameExpKey, settings.PerGameExp.Value.ToString(CultureInfo.InvariantCulture));
        }

        if (settings.ComboRules != null)
        {
            text.Append("\r\n[" + ComboRulesSection + "]\r\n");
            foreach (ComboRule rule in settings.ComboRules)
            {
                text.Append(rule.MinCombo.ToString(CultureInfo.InvariantCulture) + "="
                    + rule.Multiplier.ToString(CultureInfo.InvariantCulture) + "\r\n");
            }
        }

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
        string section = null;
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
                section = line.Substring(1, line.Length - 2).Trim();
                current = section switch
                {
                    UnityProjectSection => settings.UnityProjectDirs,
                    ConfigTableSection => settings.ConfigTableDirs,
                    _ => null,
                };
                switch (section)
                {
                    case ComboRulesSection:
                        settings.ComboRules ??= new List<ComboRule>();
                        break;
                    case AppearanceSection:
                    case ExploreSection:
                        break;
                    default:
                        if (current == null)
                        {
                            unknownSections.Add(section);
                        }

                        break;
                }

                continue;
            }

            switch (section)
            {
                case AppearanceSection:
                    ParseAppearance(line, settings);
                    break;
                case ExploreSection:
                    ParseExplore(line, settings);
                    break;
                case ComboRulesSection:
                    ParseComboRule(line, settings);
                    break;
                default:
                    current?.Add(line);
                    break;
            }
        }

        settings.Normalize();
        warning = unknownSections.Count > 0 ? "Config.txt 中有未识别的段: " + string.Join(", ", unknownSections) : null;
        return settings;
    }

    private static bool TrySplitKeyValue(string line, out string key, out string value)
    {
        int index = line.IndexOf('=');
        key = index > 0 ? line.Substring(0, index).Trim() : null;
        value = index > 0 ? line.Substring(index + 1).Trim() : null;
        return index > 0;
    }

    private static void ParseAppearance(string line, EditorSettings settings)
    {
        if (!TrySplitKeyValue(line, out string key, out string value))
        {
            return;
        }

        switch (key)
        {
            case BackgroundKey:
                settings.BackgroundColor = value;
                break;
            case ShapeBackgroundKey:
                settings.ShapeBackgroundColor = value;
                break;
        }
    }

    private static void ParseExplore(string line, EditorSettings settings)
    {
        if (TrySplitKeyValue(line, out string key, out string value)
            && key == PerGameExpKey
            && int.TryParse(value, NumberStyles.Integer, CultureInfo.InvariantCulture, out int perGameExp))
        {
            settings.PerGameExp = perGameExp;
        }
    }

    private static void ParseComboRule(string line, EditorSettings settings)
    {
        if (TrySplitKeyValue(line, out string key, out string value)
            && int.TryParse(key, NumberStyles.Integer, CultureInfo.InvariantCulture, out int minCombo)
            && double.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture, out double multiplier))
        {
            settings.ComboRules.Add(new ComboRule(minCombo, multiplier));
        }
    }

    private static void AppendValue(StringBuilder text, string key, string value)
    {
        if (!string.IsNullOrEmpty(value))
        {
            text.Append(key + "=" + value + "\r\n");
        }
    }

    private static void AppendLines(StringBuilder text, List<string> dirs)
    {
        foreach (string dir in dirs)
        {
            text.Append(dir + "\r\n");
        }
    }
}
