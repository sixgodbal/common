using System.Collections.Generic;
using System.Windows.Forms;
using ShapeEditor.Config;
using ShapeEditor.Models;
using ShapeEditor.Services;

namespace ShapeEditor.UI;

/// 怪物详情和怪物技能使用的阵型。怪物页签、关卡页签和蛇身页签共用，保证选中怪物时显示一致。
public sealed class MonsterDetailView : UserControl
{
    private readonly TextBox detailBox = new TextBox();
    private readonly ShapeViewer shapeViewer = new ShapeViewer { Dock = DockStyle.Fill };

    private MonsterData data;

    public MonsterDetailView()
    {
        BuildLayout();
    }

    public void Bind(AssetPaths assetPaths, SpriteLookup sprites, MonsterData monsterData)
    {
        data = monsterData;
        shapeViewer.Bind(assetPaths, sprites, monsterData);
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

        TableLayoutPanel layout = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 2 };
        layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        layout.RowStyles.Add(new RowStyle(SizeType.Percent, 40F));
        layout.RowStyles.Add(new RowStyle(SizeType.Percent, 60F));
        layout.Controls.Add(detailBox, 0, 0);
        layout.Controls.Add(shapeViewer, 0, 1);

        Controls.Add(layout);
    }

    private void UpdateShapes(Dictionary<string, string> owner, string noShapeMessage)
    {
        List<ShapeViewer.ShapeOption> choices = new List<ShapeViewer.ShapeOption>();
        if (owner != null && data != null)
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
                    choices.Add(new ShapeViewer.ShapeOption(label, shapeId));
                }
            }
        }

        shapeViewer.ShowShapes(choices, owner == null ? string.Empty : noShapeMessage);
    }
}
