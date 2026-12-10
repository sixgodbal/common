using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Windows.Forms;
using ShapeEditor.Config;
using ShapeEditor.Models;
using ShapeEditor.Services;

namespace ShapeEditor.UI;

/// 数值页签 - 探险成长：等级的经验、局数、基础伤害（读取 UserExplore 配置），
/// 非连击伤害，以及按倍率和连击数计算的连击伤害、总伤害。连击倍率规则可编辑并保存。
public sealed class ExploreGrowthPanel : UserControl
{
    private readonly NumericUpDown perGameBox = new NumericUpDown { Minimum = 1, Maximum = 100000, Width = 80 };
    private readonly NumericUpDown hitBox = new NumericUpDown { Minimum = 1, Maximum = 99, Value = 5, Width = 60 };
    private readonly NumericUpDown comboBox = new NumericUpDown { Minimum = 1, Maximum = 999, Value = 2, Width = 60 };
    private readonly DataGridView levelGrid = new DataGridView();
    private readonly DataGridView ruleGrid = new DataGridView();
    private readonly Label formulaLabel = new Label { AutoSize = true, Margin = new Padding(6, 6, 6, 4) };
    private readonly Label statusLabel = new Label();

    private List<Dictionary<string, string>> records = new List<Dictionary<string, string>>();
    private List<ExploreLevel> levels = new List<ExploreLevel>();

    public ExploreGrowthPanel()
    {
        BuildLayout();
    }

    /// 点击刷新按钮时触发，由主窗体重新读取配置后再调用 Bind。
    public event EventHandler RefreshRequested;

    /// 点击保存按钮时触发，主窗体通过 TryGetSettings 取得并保存。
    public event EventHandler SaveRequested;

    /// 读取 UserExplore 配置，并应用已保存的每局获得和连击规则。返回值为需要显示给用户的警告。
    public string Bind(AssetPaths paths, EditorSettings settings)
    {
        perGameBox.Value = Math.Clamp(settings.PerGameExp ?? ExploreGrowth.DefaultPerGameExp,
            (int)perGameBox.Minimum, (int)perGameBox.Maximum);
        LoadRules(settings.ComboRules ?? ExploreGrowth.DefaultComboRules());

        records = new List<Dictionary<string, string>>();
        string path = paths?.UserExploreXlsx;
        if (string.IsNullOrEmpty(path) || !File.Exists(path))
        {
            SetStatus("未找到 UserExplore.xlsx");
            RebuildLevels();
            return null;
        }

        try
        {
            records = ConfigTableReader.Read(path);
        }
        catch (Exception ex)
        {
            SetStatus("读取 UserExplore 失败: " + ex.Message);
            RebuildLevels();
            return "读取 UserExplore 失败: " + ex.Message;
        }

        SetStatus($"基础数据来自 {path}");
        RebuildLevels();
        return null;
    }

    /// 读取当前界面中的每局获得和连击规则。规则有无效行时返回 false 并给出错误信息。
    public bool TryGetSettings(out int perGameExp, out List<ComboRule> rules, out string error)
    {
        perGameExp = (int)perGameBox.Value;
        return TryReadRules(out rules, out error);
    }

    private void BuildLayout()
    {
        Button refreshButton = new Button { Text = "刷新", AutoSize = true };
        refreshButton.Click += (_, _) => RefreshRequested?.Invoke(this, EventArgs.Empty);
        Button saveButton = new Button { Text = "保存设置", AutoSize = true };
        saveButton.Click += (_, _) => SaveRequested?.Invoke(this, EventArgs.Empty);

        perGameBox.ValueChanged += (_, _) => RebuildLevels();
        hitBox.ValueChanged += (_, _) => RefreshLevelGrid();
        comboBox.ValueChanged += (_, _) => RefreshLevelGrid();

        FlowLayoutPanel toolbar = new FlowLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(6, 6, 6, 4),
        };
        toolbar.Controls.Add(refreshButton);
        toolbar.Controls.Add(NewLabel("每局获得"));
        toolbar.Controls.Add(perGameBox);
        toolbar.Controls.Add(NewLabel("计算：倍率"));
        toolbar.Controls.Add(hitBox);
        toolbar.Controls.Add(NewLabel("连击数"));
        toolbar.Controls.Add(comboBox);
        toolbar.Controls.Add(saveButton);

        statusLabel.Dock = DockStyle.Bottom;
        statusLabel.Height = 24;
        statusLabel.TextAlign = System.Drawing.ContentAlignment.MiddleLeft;
        statusLabel.Padding = new Padding(6, 0, 0, 0);

        BuildLevelGrid();
        BuildRuleGrid();

        Button resetRulesButton = new Button { Text = "恢复默认规则", Dock = DockStyle.Bottom, Height = 28 };
        resetRulesButton.Click += (_, _) =>
        {
            LoadRules(ExploreGrowth.DefaultComboRules());
            RefreshLevelGrid();
        };
        GroupBox ruleGroup = new GroupBox { Text = "连击倍率规则", Dock = DockStyle.Fill };
        ruleGroup.Controls.Add(ruleGrid);
        ruleGroup.Controls.Add(new Label
        {
            Text = "连击数 ≥ 起始连击数 时使用该倍率，直到下一条规则。\r\n连击数小于 2 没有连击伤害。",
            Dock = DockStyle.Top,
            Height = 40,
            Padding = new Padding(4, 2, 4, 0),
        });
        ruleGroup.Controls.Add(resetRulesButton);

        TableLayoutPanel center = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 2 };
        center.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        center.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        center.RowStyles.Add(new RowStyle(SizeType.Percent, 100F));
        center.Controls.Add(formulaLabel, 0, 0);
        center.Controls.Add(levelGrid, 0, 1);

        TableLayoutPanel root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, RowCount = 1 };
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 300F));
        root.RowStyles.Add(new RowStyle(SizeType.Percent, 100F));
        root.Controls.Add(center, 0, 0);
        root.Controls.Add(ruleGroup, 1, 0);

        Controls.Add(root);
        Controls.Add(statusLabel);
        Controls.Add(toolbar);
    }

    private void BuildLevelGrid()
    {
        levelGrid.ReadOnly = true;
        levelGrid.AllowUserToAddRows = false;
        levelGrid.AllowUserToDeleteRows = false;
        levelGrid.AllowUserToResizeRows = false;
        levelGrid.RowHeadersVisible = false;
        levelGrid.SelectionMode = DataGridViewSelectionMode.FullRowSelect;
        levelGrid.Dock = DockStyle.Fill;
        levelGrid.AllowUserToResizeColumns = true;
        levelGrid.AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.None;

        AddLevelColumn("level", "等级", 60);
        AddLevelColumn("exp", "经验", 90);
        AddLevelColumn("totalExp", "总经验", 100);
        AddLevelColumn("perGame", "每局获得", 90);
        AddLevelColumn("needGames", "需要局数", 90);
        AddLevelColumn("totalGames", "总局数", 90);
        AddLevelColumn("base", "基础伤害", 90);
        AddLevelColumn("combo", "连击伤害", 110);
        AddLevelColumn("total", "总伤害", 110);
    }

    private void AddLevelColumn(string name, string header, int width)
    {
        int index = levelGrid.Columns.Add(name, header);
        DataGridViewColumn column = levelGrid.Columns[index];
        column.Width = width;
        column.MinimumWidth = 40;
        column.Resizable = DataGridViewTriState.True;
    }

    private void BuildRuleGrid()
    {
        ruleGrid.Dock = DockStyle.Fill;
        ruleGrid.AllowUserToResizeRows = false;
        ruleGrid.RowHeadersVisible = false;
        ruleGrid.AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill;
        ruleGrid.SelectionMode = DataGridViewSelectionMode.FullRowSelect;
        ruleGrid.Columns.Add("minCombo", "起始连击数");
        ruleGrid.Columns.Add("multiplier", "倍率");
        ruleGrid.CellValueChanged += (_, _) => RefreshLevelGrid();
        ruleGrid.UserDeletedRow += (_, _) => RefreshLevelGrid();
    }

    private void RebuildLevels()
    {
        levels = ExploreGrowth.Build(records, perGameBox.Value > 0 ? (long)perGameBox.Value : ExploreGrowth.DefaultPerGameExp);
        RefreshLevelGrid();
    }

    private void RefreshLevelGrid()
    {
        ReadRules(out List<ComboRule> rules);
        int hits = (int)hitBox.Value;
        int combo = (int)comboBox.Value;

        levelGrid.Rows.Clear();
        foreach (ExploreLevel level in levels)
        {
            double comboDamage = ExploreGrowth.ComboDamage(level.BaseDamage, hits, combo, rules);
            List<object> values = new List<object>
            {
                level.Level,
                level.Exp,
                level.TotalExp,
                level.PerGameExp,
                level.NeedGames,
                level.TotalGames,
                level.BaseDamage,
                FormatNumber(comboDamage),
            };
            values.Add(FormatNumber(level.BaseDamage * hits + comboDamage));
            levelGrid.Rows.Add(values.ToArray());
        }

        formulaLabel.Text = FormulaText(hits, combo, rules);
    }

    private static string FormulaText(int hits, int combo, IEnumerable<ComboRule> rules)
    {
        string prefix = $"计算：连击伤害 = 基础伤害 × {hits}（倍率）× 连击系数；总伤害 = 基础伤害 × {hits} + 连击伤害    ";
        if (combo < ExploreGrowth.MinCombo)
        {
            return prefix + $"连击数 {combo}：没有连击伤害";
        }

        double multiplier = ExploreGrowth.ComboMultiplier(rules, combo);
        return prefix + $"连击数 {combo}：连击系数 {FormatNumber(multiplier)}";
    }

    private void LoadRules(IEnumerable<ComboRule> rules)
    {
        ruleGrid.Rows.Clear();
        foreach (ComboRule rule in rules)
        {
            ruleGrid.Rows.Add(rule.MinCombo, FormatNumber(rule.Multiplier));
        }
    }

    /// 返回界面中有效的规则，无效行会被忽略。
    private bool ReadRules(out List<ComboRule> rules)
    {
        return TryReadRules(out rules, out _);
    }

    private bool TryReadRules(out List<ComboRule> rules, out string error)
    {
        rules = new List<ComboRule>();
        error = null;
        bool valid = true;
        foreach (DataGridViewRow row in ruleGrid.Rows)
        {
            if (row.IsNewRow)
            {
                continue;
            }

            string minText = Convert.ToString(row.Cells[0].Value, CultureInfo.InvariantCulture);
            string multiplierText = Convert.ToString(row.Cells[1].Value, CultureInfo.InvariantCulture);
            if (!int.TryParse(minText, NumberStyles.Integer, CultureInfo.InvariantCulture, out int minCombo)
                || minCombo < 1
                || !double.TryParse(multiplierText, NumberStyles.Float, CultureInfo.InvariantCulture, out double multiplier)
                || multiplier < 0)
            {
                valid = false;
                error ??= $"连击规则第 {row.Index + 1} 行无效，起始连击数需为正整数，倍率需为非负数";
                continue;
            }

            rules.Add(new ComboRule(minCombo, multiplier));
        }

        return valid;
    }

    private static string FormatNumber(double value)
    {
        return value.ToString("0.##", CultureInfo.InvariantCulture);
    }

    private void SetStatus(string text)
    {
        statusLabel.Text = text;
    }

    private static Label NewLabel(string text)
    {
        return new Label { Text = text, AutoSize = true, Margin = new Padding(12, 10, 4, 0) };
    }
}
