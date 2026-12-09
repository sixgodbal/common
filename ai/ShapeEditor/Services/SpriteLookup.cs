using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using ShapeEditor.Config;
using ShapeEditor.Models;

namespace ShapeEditor.Services;

/// 查找道具图标与预警图片。图标按文件名匹配；预警读取 prefab 中 Alpha 最大的 SpriteRenderer，再通过 .meta 的 guid 找到贴图。
public sealed class SpriteLookup
{
    private static readonly Regex GuidRegex = new Regex(@"(?m)^guid: ([0-9a-f]{32})");
    private static readonly Regex RendererSpriteRegex = new Regex(@"m_Sprite: \{fileID: (-?\d+), guid: ([0-9a-f]{32})");
    private static readonly Regex RendererColorRegex = new Regex(@"m_Color: \{r: ([^,]+), g: ([^,]+), b: ([^,]+), a: ([^}]+)\}");
    private static readonly Regex SpriteModeRegex = new Regex(@"(?m)^\s*spriteMode: (\d+)");
    private static readonly Regex SpriteRectRegex = new Regex(@"rect:\s*\r?\n\s*serializedVersion: \d+\s*\r?\n\s*x: ([-\d.]+)\s*\r?\n\s*y: ([-\d.]+)\s*\r?\n\s*width: ([-\d.]+)\s*\r?\n\s*height: ([-\d.]+)[\s\S]*?internalID: (-?\d+)");

    private readonly AssetPaths paths;
    private readonly Dictionary<string, Bitmap> bitmaps = new Dictionary<string, Bitmap>();
    private readonly Dictionary<string, MarkVisual> marks = new Dictionary<string, MarkVisual>();
    private Dictionary<string, string> iconPathsByName;
    private Dictionary<string, string> texturePathsByGuid;

    public SpriteLookup(AssetPaths paths)
    {
        this.paths = paths;
    }

    public Bitmap GetIcon(int itemId)
    {
        string name = itemId.ToString();
        string path = FindIconPath(name) ?? FindIconPath(name + "_0");
        return path == null ? null : LoadBitmap(path);
    }

    public MarkVisual GetMark(int markId)
    {
        string prefabPath = paths.MarkPrefabPath(markId);
        if (!marks.TryGetValue(prefabPath, out MarkVisual visual))
        {
            visual = BuildMark(prefabPath);
            marks[prefabPath] = visual;
        }

        return visual;
    }

    private string FindIconPath(string name)
    {
        EnsureIconIndex();
        return iconPathsByName.TryGetValue(name, out string path) ? path : null;
    }

    private void EnsureIconIndex()
    {
        if (iconPathsByName != null)
        {
            return;
        }

        iconPathsByName = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (!Directory.Exists(paths.SpriteDir))
        {
            return;
        }

        foreach (string path in Directory.EnumerateFiles(paths.SpriteDir, "*.png", SearchOption.AllDirectories).OrderBy(p => p, StringComparer.Ordinal))
        {
            iconPathsByName.TryAdd(System.IO.Path.GetFileNameWithoutExtension(path), path);
        }
    }

    private void EnsureTextureIndex()
    {
        if (texturePathsByGuid != null)
        {
            return;
        }

        texturePathsByGuid = new Dictionary<string, string>();
        if (!Directory.Exists(paths.AssetRoot))
        {
            return;
        }

        foreach (string metaPath in Directory.EnumerateFiles(paths.AssetRoot, "*.png.meta", SearchOption.AllDirectories))
        {
            Match match = GuidRegex.Match(File.ReadAllText(metaPath));
            if (match.Success)
            {
                texturePathsByGuid.TryAdd(match.Groups[1].Value, metaPath[..^".meta".Length]);
            }
        }
    }

    private MarkVisual BuildMark(string prefabPath)
    {
        if (!File.Exists(prefabPath))
        {
            return null;
        }

        SpriteRenderRef renderer = FindMainRenderer(prefabPath);
        if (renderer == null)
        {
            return null;
        }

        EnsureTextureIndex();
        if (!texturePathsByGuid.TryGetValue(renderer.Guid, out string texturePath))
        {
            return null;
        }

        Bitmap sprite = CropSprite(LoadBitmap(texturePath), texturePath + ".meta", renderer.FileId);
        return new MarkVisual { Image = Tint(sprite, renderer) };
    }

    private static SpriteRenderRef FindMainRenderer(string prefabPath)
    {
        SpriteRenderRef best = null;
        foreach (string block in Regex.Split(File.ReadAllText(prefabPath), "^--- ", RegexOptions.Multiline))
        {
            if (!block.StartsWith("!u!212 "))
            {
                continue;
            }

            Match sprite = RendererSpriteRegex.Match(block);
            Match color = RendererColorRegex.Match(block);
            if (!sprite.Success || !color.Success)
            {
                continue;
            }

            SpriteRenderRef candidate = new SpriteRenderRef
            {
                Guid = sprite.Groups[2].Value,
                FileId = sprite.Groups[1].Value,
                R = ParseFloat(color.Groups[1].Value),
                G = ParseFloat(color.Groups[2].Value),
                B = ParseFloat(color.Groups[3].Value),
                A = ParseFloat(color.Groups[4].Value),
            };
            if (best == null || candidate.A > best.A)
            {
                best = candidate;
            }
        }

        return best;
    }

    private static Bitmap CropSprite(Bitmap texture, string metaPath, string fileId)
    {
        if (!File.Exists(metaPath))
        {
            return texture;
        }

        string meta = File.ReadAllText(metaPath);
        Match mode = SpriteModeRegex.Match(meta);
        if (!mode.Success || mode.Groups[1].Value != "2")
        {
            return texture;
        }

        foreach (Match sprite in SpriteRectRegex.Matches(meta))
        {
            if (sprite.Groups[5].Value != fileId)
            {
                continue;
            }

            int x = ParseInt(sprite.Groups[1].Value);
            int y = ParseInt(sprite.Groups[2].Value);
            int width = ParseInt(sprite.Groups[3].Value);
            int height = ParseInt(sprite.Groups[4].Value);
            return texture.Clone(new Rectangle(x, texture.Height - y - height, width, height), PixelFormat.Format32bppArgb);
        }

        return texture;
    }

    private static Bitmap Tint(Bitmap source, SpriteRenderRef renderer)
    {
        int width = source.Width;
        int height = source.Height;
        Bitmap result = new Bitmap(width, height, PixelFormat.Format32bppArgb);
        float[][] matrix =
        {
            new[] { renderer.R, 0f, 0f, 0f, 0f },
            new[] { 0f, renderer.G, 0f, 0f, 0f },
            new[] { 0f, 0f, renderer.B, 0f, 0f },
            new[] { 0f, 0f, 0f, renderer.A, 0f },
            new[] { 0f, 0f, 0f, 0f, 1f },
        };

        using (Graphics g = Graphics.FromImage(result))
        using (ImageAttributes attributes = new ImageAttributes())
        {
            attributes.SetColorMatrix(new ColorMatrix(matrix));
            g.DrawImage(source, new Rectangle(0, 0, width, height), 0, 0, width, height, GraphicsUnit.Pixel, attributes);
        }

        return result;
    }

    private Bitmap LoadBitmap(string path)
    {
        if (!bitmaps.TryGetValue(path, out Bitmap bitmap))
        {
            using FileStream stream = File.OpenRead(path);
            using Image image = Image.FromStream(stream);
            bitmap = new Bitmap(image);
            bitmaps[path] = bitmap;
        }

        return bitmap;
    }

    private static float ParseFloat(string value)
    {
        return float.Parse(value.Trim(), NumberStyles.Float, CultureInfo.InvariantCulture);
    }

    private static int ParseInt(string value)
    {
        return (int)Math.Round(ParseFloat(value));
    }

    private sealed class SpriteRenderRef
    {
        public string Guid;
        public string FileId;
        public float R;
        public float G;
        public float B;
        public float A;
    }
}
