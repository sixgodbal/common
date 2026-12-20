using System;
using System.Collections.Generic;
using System.Windows.Forms;
using ShapeEditor.Config;
using ShapeEditor.Models;
using ShapeEditor.Services;

namespace ShapeEditor.UI;

/// 蛇身页签：列出 SnakeBody 配置中的所有蛇身，选中后显示蛇身信息、技能和阵型，技能与阵型的显示和怪物页签一致。
public sealed class SnakeBodyPanel : UserControl
{
    private readonly ListView list = new ListView();
    private readonly MonsterDetailView detailView = new MonsterDetailView { Dock = DockStyle.Fill };
    private readonly Label statusLabel = new Label();

    private AssetPaths paths;
    private MonsterData data;
    private List<Dictionary<string, string>> snakes = new List<Dictionary<string, string>>();

    public SnakeBodyPanel()
    {
        BuildLayout();
    }

    /// 点击刷新按钮时触发，由主窗体重新读取配置后再调用 Bind。
    public event EventHandler RefreshRequested;

    public void Bind(AssetPaths assetPaths, SpriteLookup sprites, MonsterData monsterData, List<Dictionary<string, string>> snakeBodies)
    {
        paths = assetPaths;
        data = monsterData;
        snakes = snakeBodies ?? new List<Dictionary<string, string>>();
        detailView.Bind(assetPaths, sprites, monsterData);
        FillList(SelectedSnakeId());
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

        list.View = View.Details;
        list.FullRowSelect = true;
        list.HideSelection = false;
        list.MultiSelect = false;
        list.Dock = DockStyle.Fill;
        list.Columns.Add("ID", 70);
        list.Columns.Add("是否障碍", 80);
        list.Columns.Add("图片", 200);
        list.Columns.Add("技能", 120);
        list.Columns.Add("受击次数", 80);
        list.SelectedIndexChanged += (_, _) => ShowSelected();

        TableLayoutPanel root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, RowCount = 1 };
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 480F));
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        root.RowStyles.Add(new RowStyle(SizeType.Percent, 100F));
        root.Controls.Add(list, 0, 0);
        root.Controls.Add(detailView, 1, 0);

        Controls.Add(root);
        Controls.Add(statusLabel);
        Controls.Add(toolbar);
    }

    private void FillList(int keepId)
    {
        list.BeginUpdate();
        list.Items.Clear();
        foreach (Dictionary<string, string> snake in snakes)
        {
            ListViewItem item = new ListViewItem(snake.Int("ID").ToString()) { Tag = snake };
            item.SubItems.Add(snake.Int("isObstacle") != 0 ? "是" : "否");
            item.SubItems.Add(ConfigRecord.Show(snake.Text("icon")));
            item.SubItems.Add(ConfigRecord.Show(string.Join(", ", ConfigRecord.Ids(snake.Text("skills")))));
            item.SubItems.Add(ConfigRecord.Show(snake.Text("hitCount")));
            list.Items.Add(item);
        }

        foreach (ListViewItem item in list.Items)
        {
            if (keepId != 0 && ((Dictionary<string, string>)item.Tag).Int("ID") == keepId)
            {
                item.Selected = true;
                item.EnsureVisible();
                break;
            }
        }

        list.EndUpdate();
        SetStatus($"共 {snakes.Count} 个蛇身    配置表：{paths?.ConfigTableDir}");

        if (list.SelectedItems.Count == 0)
        {
            ShowSelected();
        }
    }

    private int SelectedSnakeId()
    {
        return list.SelectedItems.Count == 0 ? 0 : ((Dictionary<string, string>)list.SelectedItems[0].Tag).Int("ID");
    }

    private void ShowSelected()
    {
        if (list.SelectedItems.Count == 0)
        {
            detailView.ShowText("在左侧选择一个蛇身查看详情");
            return;
        }

        if (data == null)
        {
            detailView.ShowText("未加载怪物配置，无法显示蛇身技能");
            return;
        }

        detailView.ShowSnakeBody((Dictionary<string, string>)list.SelectedItems[0].Tag);
    }

    private void SetStatus(string text)
    {
        statusLabel.Text = text;
    }
}
