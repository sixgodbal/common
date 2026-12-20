using System;
using System.Collections.Generic;
using System.Windows.Forms;
using ShapeEditor.Config;
using ShapeEditor.Models;
using ShapeEditor.Services;

namespace ShapeEditor.UI;

/// 关卡页签：上方横向滚动选择关卡，左侧列出关卡的每个 Spawner 及其配置的怪物，选中怪物后的详情与怪物页签一致。
public sealed class LevelPanel : UserControl
{
    private readonly FlowLayoutPanel levelStrip = new FlowLayoutPanel
    {
        Dock = DockStyle.Top,
        Height = 56,
        AutoScroll = true,
        WrapContents = false,
        Padding = new Padding(6, 6, 6, 0),
    };
    private readonly TreeView spawnerTree = new TreeView { Dock = DockStyle.Fill, HideSelection = false };
    private readonly MonsterDetailView detailView = new MonsterDetailView { Dock = DockStyle.Fill };
    private readonly Label statusLabel = new Label();
    private readonly Dictionary<int, Dictionary<string, string>> monstersById = new Dictionary<int, Dictionary<string, string>>();

    private AssetPaths paths;
    private LevelData levelData;

    public LevelPanel()
    {
        BuildLayout();
    }

    /// 点击刷新按钮时触发，由主窗体重新读取配置后再调用 Bind。
    public event EventHandler RefreshRequested;

    public void Bind(AssetPaths assetPaths, SpriteLookup sprites, MonsterData monsterData, LevelData levels)
    {
        paths = assetPaths;
        levelData = levels;
        detailView.Bind(assetPaths, sprites, monsterData);

        monstersById.Clear();
        if (monsterData != null)
        {
            foreach (Dictionary<string, string> monster in monsterData.Monsters)
            {
                monstersById[monster.Int("ID")] = monster;
            }
        }

        FillLevels(SelectedLevelId());
    }

    private void BuildLayout()
    {
        Button reloadButton = new Button { Text = "刷新", AutoSize = true };
        reloadButton.Click += (_, _) => RefreshRequested?.Invoke(this, EventArgs.Empty);

        FlowLayoutPanel toolbar = new FlowLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(6, 6, 6, 4),
        };
        toolbar.Controls.Add(reloadButton);

        statusLabel.Dock = DockStyle.Bottom;
        statusLabel.Height = 24;
        statusLabel.TextAlign = System.Drawing.ContentAlignment.MiddleLeft;
        statusLabel.Padding = new Padding(6, 0, 0, 0);

        spawnerTree.AfterSelect += (_, e) => ShowNode(e.Node);

        TableLayoutPanel root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, RowCount = 1 };
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 420F));
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        root.RowStyles.Add(new RowStyle(SizeType.Percent, 100F));
        root.Controls.Add(spawnerTree, 0, 0);
        root.Controls.Add(detailView, 1, 0);

        Controls.Add(root);
        Controls.Add(statusLabel);
        Controls.Add(levelStrip);
        Controls.Add(toolbar);
    }

    private int SelectedLevelId()
    {
        foreach (Control control in levelStrip.Controls)
        {
            if (control is RadioButton { Checked: true } button && button.Tag is Dictionary<string, string> level)
            {
                return level.Int("ID");
            }
        }

        return 0;
    }

    private void FillLevels(int keepId)
    {
        levelStrip.SuspendLayout();
        foreach (Control control in levelStrip.Controls)
        {
            control.Dispose();
        }

        levelStrip.Controls.Clear();
        List<Dictionary<string, string>> levels = levelData?.Levels ?? new List<Dictionary<string, string>>();
        RadioButton first = null;
        RadioButton keep = null;
        foreach (Dictionary<string, string> level in levels)
        {
            RadioButton button = NewLevelButton(level);
            levelStrip.Controls.Add(button);
            first ??= button;
            if (level.Int("ID") == keepId)
            {
                keep = button;
            }
        }

        levelStrip.ResumeLayout();

        RadioButton target = keep ?? first;
        if (target != null)
        {
            target.Checked = true;
        }
        else
        {
            ShowLevel(null);
        }

        SetStatus(levelData == null
            ? "未加载关卡配置"
            : $"共 {levels.Count} 个关卡    配置表：{paths.ConfigTableDir}");
    }

    private RadioButton NewLevelButton(Dictionary<string, string> level)
    {
        RadioButton button = new RadioButton
        {
            Text = $"{level.Int("ID")}  {ConfigRecord.Show(level.Text("name"))}",
            Appearance = Appearance.Button,
            AutoSize = true,
            Margin = new Padding(0, 0, 6, 0),
            Tag = level,
        };
        button.CheckedChanged += (_, _) =>
        {
            if (button.Checked)
            {
                ShowLevel(level);
            }
        };
        return button;
    }

    private void ShowLevel(Dictionary<string, string> level)
    {
        spawnerTree.BeginUpdate();
        spawnerTree.Nodes.Clear();
        if (level == null)
        {
            spawnerTree.EndUpdate();
            detailView.ShowText("没有可显示的关卡");
            return;
        }

        foreach (int spawnerId in ConfigRecord.Ids(level.Text("spawners")))
        {
            spawnerTree.Nodes.Add(BuildSpawnerNode(spawnerId));
        }

        spawnerTree.EndUpdate();
        detailView.ShowText(DescribeLevel(level));
    }

    private TreeNode BuildSpawnerNode(int spawnerId)
    {
        if (levelData == null || !levelData.Spawners.TryGetValue(spawnerId, out Dictionary<string, string> spawner))
        {
            return new TreeNode($"{spawnerId}  Spawner 表中不存在");
        }

        TreeNode node = new TreeNode($"{spawnerId}  {ConfigRecord.Show(spawner.Text("des"))}") { Tag = spawner };
        foreach (SpawnerEntry entry in SpawnerParser.Entries(spawner))
        {
            monstersById.TryGetValue(entry.MonsterId, out Dictionary<string, string> monster);
            string kind = entry.Random ? $"[随机 权重{entry.Weight}]" : "[固定]";
            string name = monster == null ? "怪物表中不存在" : ConfigRecord.Show(monster.Text("name"));
            node.Nodes.Add(new TreeNode($"{kind}  {entry.MonsterId}  {name}  ×{entry.Count}") { Tag = monster });
        }

        node.Expand();
        return node;
    }

    private void ShowNode(TreeNode node)
    {
        if (node.Tag is Dictionary<string, string> record)
        {
            if (node.Parent == null)
            {
                detailView.ShowText(DescribeSpawner(record));
            }
            else
            {
                detailView.ShowMonster(record);
            }

            return;
        }

        detailView.ShowText(node.Text);
    }

    private static string DescribeLevel(Dictionary<string, string> level)
    {
        List<string> lines = new List<string>
        {
            $"关卡 {level.Int("ID")}  {ConfigRecord.Show(level.Text("name"))}",
            string.Empty,
            $"难度：{ConfigRecord.Show(level.Text("difficulty"))}    最多玩家数：{ConfigRecord.Show(level.Text("playerCount"))}    最大存在数量：{ConfigRecord.Show(level.Text("maxAlive"))}",
            $"生成类型：{ConfigRecord.Show(level.Text("spawnerType"))}    结束类型：{ConfigRecord.Show(level.Text("finishType"))}    结束参数：{ConfigRecord.Show(level.Text("finishArg"))}",
            $"Spawner：{ConfigRecord.Show(level.Text("spawners"))}",
        };
        return string.Join(Environment.NewLine, lines);
    }

    private static string DescribeSpawner(Dictionary<string, string> spawner)
    {
        List<string> lines = new List<string>
        {
            $"Spawner {spawner.Int("ID")}  {ConfigRecord.Show(spawner.Text("des"))}",
            string.Empty,
            $"难度：{ConfigRecord.Show(spawner.Text("difficulty"))}    区域ID：{ConfigRecord.Show(spawner.Text("regionId"))}",
            $"固定：{ConfigRecord.Show(spawner.Text("fixList"))}",
            $"随机列表：{ConfigRecord.Show(spawner.Text("randomList"))}",
            $"随机权重：{ConfigRecord.Show(spawner.Text("randomWeight"))}    随机个数：{ConfigRecord.Show(spawner.Text("randomCount"))}",
        };
        return string.Join(Environment.NewLine, lines);
    }

    private void SetStatus(string text)
    {
        statusLabel.Text = text;
    }
}
