using System.Collections.Generic;
using System.Windows.Forms;
using ShapeEditor.Config;
using ShapeEditor.Models;
using ShapeEditor.Services;

namespace ShapeEditor.UI;

/// 怪物详情和怪物技能使用的阵型。怪物页签和关卡页签共用，保证选中怪物时显示一致。
public sealed class MonsterDetailView : UserControl
{
    private readonly TextBox detailBox = new TextBox();
    private readonly ComboBox shapeBox = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList };
    private readonly ShapeDisplay shapeDisplay = new ShapeDisplay();
    private readonly Dictionary<string, int> shapeChoices = new Dictionary<string, int>();

    private MonsterData data;

    public MonsterDetailView()
    {
        BuildLayout();
    }

    public void Bind(AssetPaths assetPaths, SpriteLookup sprites, MonsterData monsterData)
    {
        data = monsterData;
        shapeDisplay.Bind(assetPaths, sprites, monsterData);
    }

    public void ShowMonster(Dictionary<string, string> monster)
    {
        ShowDetail(MonsterDescriber.Describe(monster, data), monster, "该怪物没有阵型技能");
    }

    public void ShowSnakeBody(Dictionary<string, string> snake)
    {
        ShowDetail(SnakeBodyDescriber.Describe(snake, data), snake, "该蛇身没有阵型技能");
    }

    public void ShowText(string text)
    {
        ShowDetail(text, null, string.Empty);
    }

    /// owner 是带 skills 字段的记录（怪物或蛇身），为 null 时不显示阵型。
    private void ShowDetail(string text, Dictionary<string, string> owner, string noShapeMessage)
    {
        detailBox.Text = text;
        detailBox.SelectionStart = 0;
        UpdateShapes(owner, noShapeMessage);
    }

    private void BuildLayout()
    {
        detailBox.Multiline = true;
        detailBox.ReadOnly = true;
        detailBox.ScrollBars = ScrollBars.Vertical;
        detailBox.Dock = DockStyle.Fill;

        shapeBox.SelectedIndexChanged += (_, _) => ShowSelectedShape();
        shapeDisplay.Dock = DockStyle.Fill;

        TableLayoutPanel shapeSelector = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, RowCount = 1 };
        shapeSelector.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        shapeSelector.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        shapeBox.Dock = DockStyle.Fill;
        shapeSelector.Controls.Add(NewLabel("阵型"), 0, 0);
        shapeSelector.Controls.Add(shapeBox, 1, 0);

        TableLayoutPanel shapePanel = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 2 };
        shapePanel.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        shapePanel.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        shapePanel.RowStyles.Add(new RowStyle(SizeType.Percent, 100F));
        shapePanel.Controls.Add(shapeSelector, 0, 0);
        shapePanel.Controls.Add(shapeDisplay, 0, 1);

        TableLayoutPanel layout = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 2 };
        layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        layout.RowStyles.Add(new RowStyle(SizeType.Percent, 40F));
        layout.RowStyles.Add(new RowStyle(SizeType.Percent, 60F));
        layout.Controls.Add(detailBox, 0, 0);
        layout.Controls.Add(shapePanel, 0, 1);

        Controls.Add(layout);
    }

    private void UpdateShapes(Dictionary<string, string> owner, string noShapeMessage)
    {
        shapeChoices.Clear();
        shapeBox.Items.Clear();
        if (owner != null)
        {
            foreach (int skillId in ConfigRecord.Ids(owner.Text("skills")))
            {
                if (!data.Skills.TryGetValue(skillId, out Dictionary<string, string> skill))
                {
                    continue;
                }

                if (!ConfigRecord.Params(skill.Text("param")).TryGetValue("shape", out string shapeText))
                {
                    continue;
                }

                foreach (int shapeId in ConfigRecord.Ids(shapeText, ','))
                {
                    string label = $"{skillId} {ConfigRecord.Show(skill.Text("name"))} → 阵型 {shapeId}";
                    shapeChoices[label] = shapeId;
                    shapeBox.Items.Add(label);
                }
            }
        }

        if (shapeBox.Items.Count > 0)
        {
            shapeBox.SelectedIndex = 0;
            ShowSelectedShape();
            return;
        }

        shapeDisplay.HideShape(owner == null ? string.Empty : noShapeMessage);
    }

    private void ShowSelectedShape()
    {
        if (shapeChoices.TryGetValue(shapeBox.Text, out int shapeId))
        {
            shapeDisplay.ShowShape(shapeId);
        }
        else
        {
            shapeDisplay.HideShape(string.Empty);
        }
    }

    private static Label NewLabel(string text)
    {
        return new Label { Text = text, AutoSize = true, Margin = new Padding(12, 6, 4, 0) };
    }
}
