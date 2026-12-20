using System;
using System.Collections.Generic;
using System.Windows.Forms;
using ShapeEditor.Config;
using ShapeEditor.Models;
using ShapeEditor.Services;

namespace ShapeEditor.UI;

/// 怪物页签：查看 Boss 配置中每个怪物的信息、技能，以及技能使用的阵型格子图。
public sealed class MonsterPanel : UserControl
{
    private const string AllKinds = "全部";
    private const string BossKind = "Boss";
    private const string MinionKind = "小怪";

    private readonly ComboBox kindBox = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList };
    private readonly TextBox searchBox = new TextBox();
    private readonly ListView list = new ListView();
    private readonly MonsterDetailView detailView = new MonsterDetailView { Dock = DockStyle.Fill };
    private readonly Label statusLabel = new Label();

    private AssetPaths paths;
    private MonsterData data;

    public MonsterPanel()
    {
        BuildLayout();
    }

    /// 点击刷新按钮时触发，由主窗体重新读取配置后再调用 Bind。
    public event EventHandler RefreshRequested;

    public void Bind(AssetPaths assetPaths, SpriteLookup sprites, MonsterData monsterData)
    {
        paths = assetPaths;
        data = monsterData;
        detailView.Bind(assetPaths, sprites, monsterData);
        if (data == null)
        {
            SetStatus("未加载怪物配置");
        }

        FillList(SelectedMonsterId());
    }

    private void BuildLayout()
    {
        Button reloadButton = new Button { Text = "刷新", AutoSize = true };
        reloadButton.Click += (_, _) => RefreshRequested?.Invoke(this, EventArgs.Empty);

        kindBox.Items.AddRange(new object[] { AllKinds, BossKind, MinionKind });
        kindBox.SelectedIndex = 0;
        kindBox.Width = 90;
        kindBox.SelectedIndexChanged += (_, _) => FillList(SelectedMonsterId());

        searchBox.Width = 220;
        searchBox.TextChanged += (_, _) => FillList(SelectedMonsterId());

        FlowLayoutPanel toolbar = new FlowLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(6, 6, 6, 4),
        };
        toolbar.Controls.Add(reloadButton);
        toolbar.Controls.Add(NewLabel("类别"));
        toolbar.Controls.Add(kindBox);
        toolbar.Controls.Add(NewLabel("搜索"));
        toolbar.Controls.Add(searchBox);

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
        list.Columns.Add("名称", 170);
        list.Columns.Add("类别", 60);
        list.Columns.Add("血量", 60);
        list.Columns.Add("行为树", 190);
        list.Columns.Add("技能数", 60);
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
        int shown = 0;
        string keyword = searchBox.Text.Trim().ToLowerInvariant();
        string kind = kindBox.SelectedItem as string ?? AllKinds;
        int total = data?.Monsters.Count ?? 0;

        if (data != null)
        {
            foreach (Dictionary<string, string> monster in data.Monsters)
            {
                bool isBoss = monster.Int("isBoss") != 0;
                if ((kind == BossKind && !isBoss) || (kind == MinionKind && isBoss))
                {
                    continue;
                }

                string searchText = $"{monster.Int("ID")} {monster.Text("name")} {monster.Text("behaviorTree")}".ToLowerInvariant();
                if (keyword.Length > 0 && !searchText.Contains(keyword))
                {
                    continue;
                }

                ListViewItem item = new ListViewItem(monster.Int("ID").ToString()) { Tag = monster };
                item.SubItems.Add(ConfigRecord.Show(monster.Text("name")));
                item.SubItems.Add(isBoss ? BossKind : MinionKind);
                item.SubItems.Add(ConfigRecord.Show(monster.Text("blood")));
                item.SubItems.Add(ConfigRecord.Show(monster.Text("behaviorTree")));
                item.SubItems.Add(ConfigRecord.Ids(monster.Text("skills")).Count.ToString());
                list.Items.Add(item);
                shown++;
            }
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
        if (data != null)
        {
            SetStatus($"共 {total} 条，显示 {shown} 条    配置表：{paths.ConfigTableDir}");
        }

        if (list.SelectedItems.Count == 0)
        {
            ShowSelected();
        }
    }

    private int SelectedMonsterId()
    {
        return list.SelectedItems.Count == 0 ? 0 : ((Dictionary<string, string>)list.SelectedItems[0].Tag).Int("ID");
    }

    private void ShowSelected()
    {
        if (data == null || list.SelectedItems.Count == 0)
        {
            detailView.ShowText("在左侧选择一个怪物查看详情");
            return;
        }

        detailView.ShowMonster((Dictionary<string, string>)list.SelectedItems[0].Tag);
    }

    private void SetStatus(string text)
    {
        statusLabel.Text = text;
    }

    private static Label NewLabel(string text)
    {
        return new Label { Text = text, AutoSize = true, Margin = new Padding(12, 6, 4, 0) };
    }
}
