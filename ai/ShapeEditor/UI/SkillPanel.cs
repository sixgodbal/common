using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows.Forms;
using ShapeEditor.Config;
using ShapeEditor.Models;
using ShapeEditor.Services;

namespace ShapeEditor.UI;

/// 技能池页签：直接查看 Skill 配置表中的所有技能，以及技能使用的阵型格子图。
public sealed class SkillPanel : UserControl
{
    private const string AllTypes = "全部";

    private readonly ComboBox typeBox = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList };
    private readonly TextBox searchBox = new TextBox();
    private readonly ListView list = new ListView();
    private readonly TextBox detailBox = new TextBox();
    private readonly ShapeViewer shapeViewer = new ShapeViewer();
    private readonly Label statusLabel = new Label();

    private AssetPaths paths;
    private MonsterData data;

    public SkillPanel()
    {
        BuildLayout();
    }

    /// 点击刷新按钮时触发，由主窗体重新读取配置后再调用 Bind。
    public event EventHandler RefreshRequested;

    public void Bind(AssetPaths assetPaths, SpriteLookup sprites, MonsterData monsterData)
    {
        paths = assetPaths;
        data = monsterData;
        shapeViewer.Bind(assetPaths, sprites, monsterData);
        FillTypes();
        if (data == null)
        {
            SetStatus("未加载技能配置");
        }

        FillList(SelectedSkillId());
    }

    private void BuildLayout()
    {
        Button reloadButton = new Button { Text = "刷新", AutoSize = true };
        reloadButton.Click += (_, _) => RefreshRequested?.Invoke(this, EventArgs.Empty);

        typeBox.Items.Add(AllTypes);
        typeBox.SelectedIndex = 0;
        typeBox.Width = 120;
        typeBox.SelectedIndexChanged += (_, _) => FillList(SelectedSkillId());

        searchBox.Width = 220;
        searchBox.TextChanged += (_, _) => FillList(SelectedSkillId());

        FlowLayoutPanel toolbar = new FlowLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(6, 6, 6, 4),
        };
        toolbar.Controls.Add(reloadButton);
        toolbar.Controls.Add(NewLabel("类型"));
        toolbar.Controls.Add(typeBox);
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
        list.Columns.Add("ID", 90);
        list.Columns.Add("名称", 200);
        list.Columns.Add("类型", 100);
        list.Columns.Add("冷却(ms)", 80);
        list.Columns.Add("阵型", 80);
        list.Columns.Add("自动释放", 70);
        list.SelectedIndexChanged += (_, _) => ShowSelected();

        detailBox.Multiline = true;
        detailBox.ReadOnly = true;
        detailBox.ScrollBars = ScrollBars.Vertical;
        detailBox.Dock = DockStyle.Fill;

        shapeViewer.Dock = DockStyle.Fill;

        TableLayoutPanel rightPanel = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 2 };
        rightPanel.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        rightPanel.RowStyles.Add(new RowStyle(SizeType.Percent, 40F));
        rightPanel.RowStyles.Add(new RowStyle(SizeType.Percent, 60F));
        rightPanel.Controls.Add(detailBox, 0, 0);
        rightPanel.Controls.Add(shapeViewer, 0, 1);

        TableLayoutPanel root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, RowCount = 1 };
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 560F));
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        root.RowStyles.Add(new RowStyle(SizeType.Percent, 100F));
        root.Controls.Add(list, 0, 0);
        root.Controls.Add(rightPanel, 1, 0);

        Controls.Add(root);
        Controls.Add(statusLabel);
        Controls.Add(toolbar);
    }

    private void FillTypes()
    {
        string previous = typeBox.SelectedItem as string ?? AllTypes;
        typeBox.Items.Clear();
        typeBox.Items.Add(AllTypes);
        if (data != null)
        {
            foreach (string typeName in SkillTypeNames())
            {
                typeBox.Items.Add(typeName);
            }
        }

        int index = typeBox.Items.IndexOf(previous);
        typeBox.SelectedIndex = index >= 0 ? index : 0;
    }

    private IEnumerable<string> SkillTypeNames()
    {
        return data.Skills.Values
            .Select(skill => skill.Int("type"))
            .Distinct()
            .OrderBy(typeId => typeId)
            .Select(MonsterDescriber.SkillTypeName);
    }

    private void FillList(int keepId)
    {
        list.BeginUpdate();
        list.Items.Clear();
        int shown = 0;
        string keyword = searchBox.Text.Trim().ToLowerInvariant();
        string type = typeBox.SelectedItem as string ?? AllTypes;
        int total = data?.Skills.Count ?? 0;

        if (data != null)
        {
            foreach (Dictionary<string, string> skill in data.Skills.Values.OrderBy(s => s.Int("ID")))
            {
                string typeName = MonsterDescriber.SkillTypeName(skill.Int("type"));
                if (type != AllTypes && typeName != type)
                {
                    continue;
                }

                string searchText = $"{skill.Int("ID")} {skill.Text("name")} {skill.Text("des")}".ToLowerInvariant();
                if (keyword.Length > 0 && !searchText.Contains(keyword))
                {
                    continue;
                }

                List<int> shapeIds = ShapeIdsOf(skill);
                ListViewItem item = new ListViewItem(skill.Int("ID").ToString()) { Tag = skill };
                item.SubItems.Add(ConfigRecord.Show(skill.Text("name")));
                item.SubItems.Add(typeName);
                item.SubItems.Add(ConfigRecord.Show(skill.Text("cd")));
                item.SubItems.Add(shapeIds.Count == 0 ? "无" : string.Join(",", shapeIds));
                item.SubItems.Add(skill.Int("autoUse") != 0 ? "是" : "否");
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
            SetStatus($"共 {total} 个技能，显示 {shown} 个    配置表：{paths.ConfigTableDir}");
        }

        if (list.SelectedItems.Count == 0)
        {
            ShowSelected();
        }
    }

    private int SelectedSkillId()
    {
        return list.SelectedItems.Count == 0 ? 0 : ((Dictionary<string, string>)list.SelectedItems[0].Tag).Int("ID");
    }

    private void ShowSelected()
    {
        if (data == null || list.SelectedItems.Count == 0)
        {
            detailBox.Text = "在左侧选择一个技能查看详情";
            shapeViewer.HideShape(string.Empty);
            return;
        }

        Dictionary<string, string> skill = (Dictionary<string, string>)list.SelectedItems[0].Tag;
        detailBox.Text = string.Join(Environment.NewLine, MonsterDescriber.DescribeSkill(skill.Int("ID"), data));
        detailBox.SelectionStart = 0;

        List<int> shapeIds = ShapeIdsOf(skill);
        List<ShapeViewer.ShapeOption> choices = new List<ShapeViewer.ShapeOption>();
        for (int i = 0; i < shapeIds.Count; i++)
        {
            string label = shapeIds.Count > 1
                ? $"阵型 {shapeIds[i]}（{i + 1}/{shapeIds.Count}）"
                : $"阵型 {shapeIds[i]}";
            choices.Add(new ShapeViewer.ShapeOption(label, shapeIds[i]));
        }

        shapeViewer.ShowShapes(choices, "该技能没有阵型");
    }

    private static List<int> ShapeIdsOf(Dictionary<string, string> skill)
    {
        return ConfigRecord.Params(skill.Text("param")).TryGetValue("shape", out string shapeText)
            ? ConfigRecord.Ids(shapeText, ',')
            : new List<int>();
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
