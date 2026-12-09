namespace ShapeEditor.Config;

/// settings.json 的内容。UnityProjectDir 为 Unity 工程目录（包含 Assets），ConfigTableDir 为配置表目录（包含 Battle 文件夹）。
public sealed class EditorSettings
{
    public const string DefaultUnityProjectDir = @"D:\sixgod\gitproject\test\Code\Demo";
    public const string DefaultConfigTableDir = @"D:\sixgod\gitproject\test\Xls\xls";

    public string UnityProjectDir { get; set; } = DefaultUnityProjectDir;

    public string ConfigTableDir { get; set; } = DefaultConfigTableDir;
}
