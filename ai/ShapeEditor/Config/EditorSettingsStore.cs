using System;
using System.IO;
using System.Text.Json;

namespace ShapeEditor.Config;

/// 读写 settings.json，位于 ShapeEditor.exe 同目录。文件不存在时自动生成默认配置。
public static class EditorSettingsStore
{
    private const string FileName = "settings.json";

    private static readonly JsonSerializerOptions Options = new JsonSerializerOptions { WriteIndented = true };

    public static string FilePath => Path.Combine(AppContext.BaseDirectory, FileName);

    public static EditorSettings Load(out string warning)
    {
        warning = null;
        EditorSettings settings;
        try
        {
            if (!File.Exists(FilePath))
            {
                settings = new EditorSettings();
                Save(settings);
                return settings;
            }

            settings = JsonSerializer.Deserialize<EditorSettings>(File.ReadAllText(FilePath), Options) ?? new EditorSettings();
        }
        catch (JsonException e)
        {
            warning = "settings.json 格式错误，已使用默认配置: " + e.Message;
            return new EditorSettings();
        }
        catch (IOException e)
        {
            warning = "读取 settings.json 失败，已使用默认配置: " + e.Message;
            return new EditorSettings();
        }

        if (string.IsNullOrWhiteSpace(settings.UnityProjectDir))
        {
            settings.UnityProjectDir = EditorSettings.DefaultUnityProjectDir;
        }

        if (string.IsNullOrWhiteSpace(settings.ConfigTableDir))
        {
            settings.ConfigTableDir = EditorSettings.DefaultConfigTableDir;
        }

        return settings;
    }

    public static void Save(EditorSettings settings)
    {
        File.WriteAllText(FilePath, JsonSerializer.Serialize(settings, Options));
    }
}
