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
        try
        {
            if (!File.Exists(FilePath))
            {
                EditorSettings created = new EditorSettings();
                Save(created);
                return created;
            }

            EditorSettings settings = JsonSerializer.Deserialize<EditorSettings>(File.ReadAllText(FilePath), Options) ?? new EditorSettings();
            settings.Normalize();
            return settings;
        }
        catch (JsonException e)
        {
            warning = "settings.json 格式错误，已使用默认配置: " + e.Message;
        }
        catch (Exception e) when (e is IOException || e is UnauthorizedAccessException)
        {
            warning = "读取或创建 settings.json 失败，已使用默认配置: " + e.Message;
        }

        EditorSettings fallback = new EditorSettings();
        fallback.Normalize();
        return fallback;
    }

    public static void Save(EditorSettings settings)
    {
        File.WriteAllText(FilePath, JsonSerializer.Serialize(settings, Options));
    }
}
