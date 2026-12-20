using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Windows.Forms;
using ShapeEditor.Config;
using ShapeEditor.Models;
using ShapeEditor.Services;

namespace ShapeEditor.UI;

public partial class MainForm : Form
{
    private const int DefaultItemId = 200001;
    private const int DefaultMarkId = 1;
    private const int DefaultFlyId = 1001;
    private const int DefaultGridSize = 8;
    private const int DefaultCellSize = 64;
    private const int DefaultPower = 1;
    private const int MaxGridSize = 100;
    private const string DefaultFileName = "shape_";

    private AssetPaths paths;
    private SpriteLookup sprites;
    private Dictionary<string, string> shapeDescriptions = new Dictionary<string, string>();
    private EditorSettings settings;
    private string startupWarning;

    public MainForm()
    {
        InitializeComponent();
        WireEvents();
        settings = EditorSettingsStore.Load(out startupWarning);
        txtUnityDir.Text = settings.UnityProjectDirs.FirstOrDefault() ?? string.Empty;
        txtConfigDir.Text = settings.ConfigTableDirs.FirstOrDefault() ?? string.Empty;
        grid.BrushProvider = BuildBrush;
        ApplyDefaults();
        ApplyBackground();
        ReloadAssets();
    }

    protected override void OnLoad(EventArgs e)
    {
        base.OnLoad(e);
        CenterOnPrimaryScreen();
    }

    /// 居中到主屏工作区并保证窗口完整可见。
    /// 默认的 CenterScreen 以鼠标所在屏幕为准，鼠标位于远程软件的虚拟显示器等不可见或较窄的屏幕时，窗口会跑到屏幕外。
    private void CenterOnPrimaryScreen()
    {
        Rectangle area = Screen.PrimaryScreen.WorkingArea;
        int width = Math.Max(MinimumSize.Width, Math.Min(Width, area.Width));
        int height = Math.Max(MinimumSize.Height, Math.Min(Height, area.Height));
        int x = area.X + Math.Max(0, (area.Width - width) / 2);
        int y = area.Y + Math.Max(0, (area.Height - height) / 2);
        Bounds = new Rectangle(x, y, width, height);
    }

    private void WireEvents()
    {
        menuSettingsItem.Click += (_, _) => OpenSettings();
        btnBrowseUnity.Click += (_, _) => BrowseFolder(txtUnityDir);
        btnBrowseConfig.Click += (_, _) => BrowseFolder(txtConfigDir);
        btnReload.Click += (_, _) => ReloadAssets();
        monsterPanel.RefreshRequested += (_, _) => ReloadAssets();
        levelPanel.RefreshRequested += (_, _) => ReloadAssets();
        snakePanel.RefreshRequested += (_, _) => ReloadAssets();
        skillPanel.RefreshRequested += (_, _) => ReloadAssets();
        explorePanel.RefreshRequested += (_, _) => ReloadAssets();
        explorePanel.SaveRequested += (_, _) => SaveExploreSettings();
        lstFiles.SelectedIndexChanged += (_, _) => OnFileSelected();
        lstFiles.DoubleClick += (_, _) => ImportShape();
        btnImport.Click += (_, _) => ImportShape();
        btnExport.Click += (_, _) => ExportShape();
        btnClear.Click += (_, _) => ClearGrid();
        btnConfirm.Click += (_, _) => ApplyGridSize();
        trackDelay.Scroll += (_, _) => numDelay.Value = trackDelay.Value;
        numDelay.ValueChanged += (_, _) => trackDelay.Value = (int)numDelay.Value;
        trackPower.Scroll += (_, _) => numPower.Value = trackPower.Value;
        numPower.ValueChanged += (_, _) => trackPower.Value = (int)numPower.Value;
        trackScale.Scroll += (_, _) => SetCellSize(trackScale.Value);
        lstShapeType.SelectedIndexChanged += (_, _) => RefreshSelectionLabels();
        lstMark.SelectedIndexChanged += (_, _) =>
        {
            RefreshSelectionLabels();
            RefreshMarkPreviewIfVisible();
        };
        tabMain.SelectedIndexChanged += (_, _) => RefreshMarkPreviewIfVisible();
        lstFly.SelectedIndexChanged += (_, _) => RefreshSelectionLabels();
    }

    private void ApplyDefaults()
    {
        txtFileName.Text = DefaultFileName;
        txtItemId.Text = DefaultItemId.ToString();
        txtCenterX.Text = string.Empty;
        txtCenterY.Text = string.Empty;
        numRows.Value = DefaultGridSize;
        numCols.Value = DefaultGridSize;
        numDelay.Value = 0;
        numPower.Value = DefaultPower;
        SetCellSize(DefaultCellSize);
        ApplyGridSize();
    }

    private void OpenSettings()
    {
        using SettingsForm dialog = new SettingsForm(settings.BackgroundColor, settings.ShapeBackgroundColor);
        if (dialog.ShowDialog(this) != DialogResult.OK)
        {
            return;
        }

        settings.BackgroundColor = dialog.BackgroundText;
        settings.ShapeBackgroundColor = dialog.ShapeBackgroundText;
        ApplyBackground();
        SetStatus(SaveSettings(settings) ?? "设置已保存");
    }

    private void SaveExploreSettings()
    {
        if (!explorePanel.TryGetSettings(out int perGameExp, out List<ComboRule> rules, out string error))
        {
            SetStatus(error);
            return;
        }

        settings.PerGameExp = perGameExp;
        settings.ComboRules = rules;
        SetStatus(SaveSettings(settings) ?? "数值设置已保存");
    }

    private void ApplyBackground()
    {
        BackgroundTheme.Apply(
            this,
            BackgroundTheme.Parse(settings.BackgroundColor) ?? BackgroundTheme.Default,
            BackgroundTheme.Parse(settings.ShapeBackgroundColor) ?? BackgroundTheme.DefaultShape);
    }

    private void BrowseFolder(TextBox target)
    {
        using FolderBrowserDialog dialog = new FolderBrowserDialog
        {
            SelectedPath = target.Text,
        };
        if (dialog.ShowDialog(this) != DialogResult.OK)
        {
            return;
        }

        target.Text = dialog.SelectedPath;
        ReloadAssets();
    }

    private void ReloadAssets()
    {
        bool changed = PreferInputDirs();
        List<string> warnings = new List<string>();
        if (startupWarning != null)
        {
            warnings.Add(startupWarning);
            startupWarning = null;
        }

        string unityDir = DirectoryFinder.FindFirstExisting(settings.UnityProjectDirs);
        if (unityDir == null)
        {
            warnings.Add("未找到 Unity 工程目录，已尝试: " + Describe(settings.UnityProjectDirs));
            unityDir = settings.UnityProjectDirs.FirstOrDefault() ?? string.Empty;
        }

        string configDir = DirectoryFinder.FindFirstExisting(settings.ConfigTableDirs);
        if (configDir == null)
        {
            warnings.Add("未找到配置表目录，已尝试: " + Describe(settings.ConfigTableDirs));
            configDir = settings.ConfigTableDirs.FirstOrDefault() ?? string.Empty;
        }

        txtUnityDir.Text = unityDir;
        txtConfigDir.Text = configDir;
        if (changed)
        {
            AddWarning(warnings, SaveSettings(settings));
        }

        paths = new AssetPaths(unityDir, configDir);
        sprites = new SpriteLookup(paths);
        grid.Sprites = sprites;
        MonsterData monsterData = LoadMonsterData(paths, warnings);
        LevelData levelData = LoadLevelData(paths, warnings);
        monsterPanel.Bind(paths, sprites, monsterData);
        levelPanel.Bind(paths, sprites, monsterData, levelData);
        snakePanel.Bind(paths, sprites, monsterData, LoadSnakeBodies(paths, warnings));
        skillPanel.Bind(paths, sprites, monsterData);
        AddWarning(warnings, explorePanel.Bind(paths, settings));

        FillShapeTypes();
        FillMarks();
        string flyWarning = FillFlies();
        shapeDescriptions = ShapeDescriptionLoader.Load(paths.ShapeConfigXlsx, out string descriptionWarning);
        RefreshFileList(null);
        RefreshSelectionLabels();
        RefreshMarkPreviewIfVisible();

        if (Directory.Exists(unityDir) && !Directory.Exists(paths.AssetRoot))
        {
            warnings.Add("Unity 工程目录下没有 Assets 文件夹: " + unityDir);
        }

        AddWarning(warnings, flyWarning);
        AddWarning(warnings, descriptionWarning);
        SetStatus(warnings.Count == 0 ? "已读取 Unity 工程: " + paths.UnityProjectDir : string.Join("； ", warnings));
    }

    /// 输入框中已存在的目录优先使用，并移到配置列表的最前面；返回列表是否有变化。
    private bool PreferInputDirs()
    {
        bool changed = false;
        string unityInput = txtUnityDir.Text.Trim();
        if (Directory.Exists(unityInput) && settings.UnityProjectDirs.FirstOrDefault() != unityInput)
        {
            settings.PreferUnityProjectDir(unityInput);
            changed = true;
        }

        string configInput = txtConfigDir.Text.Trim();
        if (Directory.Exists(configInput) && settings.ConfigTableDirs.FirstOrDefault() != configInput)
        {
            settings.PreferConfigTableDir(configInput);
            changed = true;
        }

        return changed;
    }

    private static MonsterData LoadMonsterData(AssetPaths paths, List<string> warnings)
    {
        if (!Directory.Exists(paths.ConfigTableDir))
        {
            return null;
        }

        try
        {
            return MonsterDataLoader.Load(paths);
        }
        catch (Exception ex)
        {
            warnings.Add("读取配置表失败: " + ex.Message);
            return null;
        }
    }

    private static List<Dictionary<string, string>> LoadSnakeBodies(AssetPaths paths, List<string> warnings)
    {
        if (!Directory.Exists(paths.ConfigTableDir))
        {
            return null;
        }

        try
        {
            return ConfigTableReader.Read(paths.SnakeBodyXlsx);
        }
        catch (Exception ex)
        {
            warnings.Add("读取蛇身配置失败: " + ex.Message);
            return null;
        }
    }

    private static LevelData LoadLevelData(AssetPaths paths, List<string> warnings)
    {
        if (!Directory.Exists(paths.ConfigTableDir))
        {
            return null;
        }

        try
        {
            return LevelDataLoader.Load(paths);
        }
        catch (Exception ex)
        {
            warnings.Add("读取关卡配置失败: " + ex.Message);
            return null;
        }
    }

    private static string Describe(List<string> dirs)
    {
        return dirs.Count == 0 ? "（Config.txt 中未配置）" : string.Join(", ", dirs);
    }

    private static void AddWarning(List<string> warnings, string warning)
    {
        if (warning != null)
        {
            warnings.Add(warning);
        }
    }

    private static string SaveSettings(EditorSettings settings)
    {
        try
        {
            EditorSettingsStore.Save(settings);
            return null;
        }
        catch (Exception e) when (e is IOException || e is UnauthorizedAccessException)
        {
            return "保存 Config.txt 失败: " + e.Message;
        }
    }

    private void FillShapeTypes()
    {
        lstShapeType.BeginUpdate();
        lstShapeType.Items.Clear();
        lstShapeType.Items.AddRange(Enum.GetValues<ShapeType>().Cast<object>().ToArray());
        lstShapeType.EndUpdate();
        SelectItem<ShapeType>(lstShapeType, value => value == ShapeType.None);
    }

    private void FillMarks()
    {
        List<MarkOption> marks = MarkOptionLoader.Load(paths.MarkDir);
        lstMark.BeginUpdate();
        lstMark.Items.Clear();
        lstMark.Items.AddRange(marks.Cast<object>().ToArray());
        lstMark.EndUpdate();
        SelectItem<MarkOption>(lstMark, mark => mark.MarkId == DefaultMarkId);
    }

    private string FillFlies()
    {
        List<FlyOption> flies = FlyOptionLoader.Load(paths.FlyItemXlsx, out string warning);
        lstFly.BeginUpdate();
        lstFly.Items.Clear();
        lstFly.Items.AddRange(flies.Cast<object>().ToArray());
        lstFly.EndUpdate();
        SelectItem<FlyOption>(lstFly, fly => fly.Id == DefaultFlyId);
        return warning;
    }

    private static void SelectItem<T>(ListBox list, Func<T, bool> match)
    {
        for (int i = 0; i < list.Items.Count; i++)
        {
            if (list.Items[i] is T item && match(item))
            {
                list.SelectedIndex = i;
                return;
            }
        }

        if (list.Items.Count > 0)
        {
            list.SelectedIndex = 0;
        }
    }

    private void RefreshFileList(string select)
    {
        List<ShapeFileEntry> entries = ShapeFileService.ListNames(paths.ShapeDir)
            .Select(name => new ShapeFileEntry
            {
                Name = name,
                Description = shapeDescriptions.TryGetValue(name, out string description) ? description : null,
            })
            .ToList();

        lstFiles.BeginUpdate();
        lstFiles.Items.Clear();
        lstFiles.Items.AddRange(entries.Cast<object>().ToArray());
        lstFiles.HorizontalExtent = entries.Count == 0 ? 0 : entries.Max(entry => TextRenderer.MeasureText(entry.ToString(), lstFiles.Font).Width);
        lstFiles.EndUpdate();
        lstFiles.ClearSelected();

        ShapeFileEntry selected = select == null ? null : entries.FirstOrDefault(entry => entry.Name == select);
        if (selected != null)
        {
            lstFiles.SelectedItem = selected;
        }
    }

    private void OnFileSelected()
    {
        if (lstFiles.SelectedItem is ShapeFileEntry entry)
        {
            txtFileName.Text = entry.Name;
        }
    }

    private void ImportShape()
    {
        string name = GetFileName();
        if (name == null)
        {
            return;
        }

        if (!File.Exists(ShapeFileService.GetFilePath(paths.ShapeDir, name)))
        {
            SetStatus("文件不存在: " + name + ".bytes");
            return;
        }

        try
        {
            ShapeInfo info = ShapeFileService.Load(paths.ShapeDir, name);
            (int cols, int rows) = ShapeInfoMapper.GetGridSize(info);
            cols = ClampGridSize(cols);
            rows = ClampGridSize(rows);
            numCols.Value = cols;
            numRows.Value = rows;
            txtCenterX.Text = info.center_x.ToString();
            txtCenterY.Text = info.center_y.ToString();

            grid.SetGridSize(cols, rows);
            grid.ClearCells();
            ShapeInfoMapper.ApplyShapeInfo(info, grid.Cells);
            grid.Invalidate();
            SetStatus($"已导入 {name}.bytes，共 {info.list.Count} 个元素");
        }
        catch (Exception ex)
        {
            ShowError("导入失败", ex);
        }
    }

    private void ExportShape()
    {
        string name = GetFileName();
        if (name == null)
        {
            return;
        }

        try
        {
            ShapeInfo info = ShapeInfoMapper.ToShapeInfo(grid.Cells, ParseInt(txtCenterX.Text, 0), ParseInt(txtCenterY.Text, 0));
            ShapeFileService.Save(paths.ShapeDir, name, info);
            RefreshFileList(name);
            SetStatus($"已导出 {name}.bytes，共 {info.list.Count} 个元素");
        }
        catch (Exception ex)
        {
            ShowError("导出失败", ex);
        }
    }

    private void ClearGrid()
    {
        grid.ClearCells();
        SetStatus("已清空格子");
    }

    private void ApplyGridSize()
    {
        int cols = ClampGridSize((int)numCols.Value);
        int rows = ClampGridSize((int)numRows.Value);
        grid.SetGridSize(cols, rows);
        SetStatus($"格子大小: {cols} 列 x {rows} 行");
    }

    private void SetCellSize(int size)
    {
        int value = Math.Clamp(size, trackScale.Minimum, trackScale.Maximum);
        trackScale.Value = value;
        lblScaleValue.Text = value.ToString();
        grid.CellSize = value;
    }

    private ShapeCell BuildBrush()
    {
        return new ShapeCell
        {
            Delay = (int)numDelay.Value,
            ShapeType = lstShapeType.SelectedItem is ShapeType shapeType ? shapeType : ShapeType.None,
            MarkId = lstMark.SelectedItem is MarkOption mark ? mark.MarkId : DefaultMarkId,
            ItemId = ParseInt(txtItemId.Text, DefaultItemId),
            FlyId = lstFly.SelectedItem is FlyOption fly ? fly.Id : DefaultFlyId,
            Power = (int)numPower.Value,
        };
    }

    private void RefreshSelectionLabels()
    {
        lblShapeCurrent.Text = "当前: " + (lstShapeType.SelectedItem is ShapeType shapeType ? shapeType.ToString() : ShapeType.None.ToString());
        lblMarkCurrent.Text = "当前: " + (lstMark.SelectedItem is MarkOption mark ? mark.Name : DefaultMarkId.ToString());
        lblFlyCurrent.Text = "当前: " + (lstFly.SelectedItem is FlyOption fly ? fly.ToString() : DefaultFlyId.ToString());
    }

    /// 预警贴图需要扫描整个 Assets 的 .meta 文件，较慢，所以只在阵型页签可见时才加载，避免拖慢启动。
    private void RefreshMarkPreviewIfVisible()
    {
        if (tabMain.SelectedTab == tabShape)
        {
            RefreshMarkPreview();
        }
    }

    private void RefreshMarkPreview()
    {
        MarkOption mark = lstMark.SelectedItem as MarkOption;
        lblMarkTitle.Text = mark == null ? "预警预览" : "预警预览: " + mark.Name;
        picMarkPreview.Image = mark == null ? null : sprites?.GetMark(mark.MarkId)?.Image;
    }

    private string GetFileName()
    {
        string name = txtFileName.Text.Trim();
        if (name.Length == 0 || name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)
        {
            SetStatus("文件名无效");
            return null;
        }

        return name;
    }

    private static int ClampGridSize(int value)
    {
        return Math.Clamp(value, 1, MaxGridSize);
    }

    private static int ParseInt(string text, int fallback)
    {
        return int.TryParse(text, out int value) ? value : fallback;
    }

    private void SetStatus(string text)
    {
        lblStatus.Text = text;
    }

    private void ShowError(string title, Exception ex)
    {
        SetStatus(title + ": " + ex.Message);
        MessageBox.Show(this, ex.Message, title, MessageBoxButtons.OK, MessageBoxIcon.Error);
    }
}
