using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using ShapeEditor.Config;
using ShapeEditor.Models;
using ShapeEditor.Services;

namespace ShapeEditor.UI;

/// 阵型查看器：上方选择阵型，多个阵型时可配置并开启自动循环展示，下方显示阵型格子图。
/// 怪物、关卡、蛇身、技能池页签共用。
public sealed class ShapeViewer : UserControl
{
    /// 每个阵型默认停留时间（秒）。
    public const decimal DefaultDwellSeconds = 0.3m;

    /// 最后一个阵型默认停留时间（秒）。
    public const decimal DefaultLastDwellSeconds = 0.7m;

    private const decimal MinSeconds = 0.1m;
    private const decimal MaxSeconds = 60m;
    private const decimal SecondsIncrement = 0.1m;

    private readonly ComboBox shapeBox = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Dock = DockStyle.Fill };
    private readonly CheckBox autoLoopBox = new CheckBox { Text = "自动循环展示", AutoSize = true, Checked = true };
    private readonly NumericUpDown dwellBox = new NumericUpDown();
    private readonly NumericUpDown lastDwellBox = new NumericUpDown();
    private readonly ShapeDisplay shapeDisplay = new ShapeDisplay { Dock = DockStyle.Fill };
    private readonly Timer loopTimer = new Timer();
    private readonly ToolTip toolTip = new ToolTip();
    private readonly List<ShapeOption> options = new List<ShapeOption>();
    private TableLayoutPanel selectorPanel;
    private TableLayoutPanel loopPanel;

    private bool updating;

    public ShapeViewer()
    {
        BuildLayout();
        WireEvents();
    }

    /// 一个可选择的阵型：Label 显示在下拉框中，ShapeId 对应阵型表 ID。
    public readonly record struct ShapeOption(string Label, int ShapeId);

    public void Bind(AssetPaths assetPaths, SpriteLookup sprites, MonsterData monsterData)
    {
        loopTimer.Stop();
        options.Clear();
        updating = true;
        shapeBox.Items.Clear();
        shapeBox.SelectedIndex = -1;
        updating = false;
        selectorPanel.Visible = false;
        loopPanel.Visible = false;
        shapeDisplay.Bind(assetPaths, sprites, monsterData);
    }

    /// 显示一组阵型。只有一个阵型时隐藏循环选项，多个阵型时显示循环开关与停留时间。
    public void ShowShapes(IReadOnlyList<ShapeOption> choices, string emptyMessage)
    {
        loopTimer.Stop();
        options.Clear();
        updating = true;
        shapeBox.BeginUpdate();
        shapeBox.Items.Clear();
        if (choices != null)
        {
            foreach (ShapeOption choice in choices)
            {
                options.Add(choice);
                shapeBox.Items.Add(choice.Label);
            }
        }

        shapeBox.EndUpdate();

        if (options.Count == 0)
        {
            shapeBox.SelectedIndex = -1;
            updating = false;
            selectorPanel.Visible = false;
            loopPanel.Visible = false;
            shapeDisplay.HideShape(emptyMessage);
            return;
        }

        shapeBox.SelectedIndex = 0;
        updating = false;
        selectorPanel.Visible = true;
        loopPanel.Visible = options.Count > 1;
        ShowSelectedShape();
        RestartTimer();
    }

    public void HideShape(string message)
    {
        loopTimer.Stop();
        options.Clear();
        updating = true;
        shapeBox.Items.Clear();
        shapeBox.SelectedIndex = -1;
        updating = false;
        selectorPanel.Visible = false;
        loopPanel.Visible = false;
        shapeDisplay.HideShape(message);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            loopTimer.Stop();
            loopTimer.Dispose();
            toolTip.Dispose();
        }

        base.Dispose(disposing);
    }

    private void BuildLayout()
    {
        ConfigureSeconds(dwellBox, DefaultDwellSeconds);
        ConfigureSeconds(lastDwellBox, DefaultLastDwellSeconds);

        toolTip.SetToolTip(autoLoopBox, "勾选后按设定的停留时间自动切换到下一个阵型，最后一个阵型后回到第一个");
        toolTip.SetToolTip(dwellBox, "每个阵型停留的时间（秒）");
        toolTip.SetToolTip(lastDwellBox, "最后一个阵型停留的时间（秒）");

        selectorPanel = new TableLayoutPanel
        {
            Dock = DockStyle.Fill,
            AutoSize = true,
            AutoSizeMode = AutoSizeMode.GrowAndShrink,
            ColumnCount = 2,
            RowCount = 1,
            Margin = Padding.Empty,
            Visible = false,
        };
        selectorPanel.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        selectorPanel.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        selectorPanel.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        selectorPanel.Controls.Add(new Label { Text = "阵型", AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(3, 6, 6, 3) }, 0, 0);
        selectorPanel.Controls.Add(shapeBox, 1, 0);

        loopPanel = new TableLayoutPanel
        {
            Dock = DockStyle.Fill,
            AutoSize = true,
            AutoSizeMode = AutoSizeMode.GrowAndShrink,
            ColumnCount = 6,
            RowCount = 1,
            Margin = Padding.Empty,
            Visible = false,
        };
        loopPanel.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        loopPanel.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        loopPanel.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 62F));
        loopPanel.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        loopPanel.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 62F));
        loopPanel.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        loopPanel.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        autoLoopBox.Margin = new Padding(3, 5, 10, 3);
        loopPanel.Controls.Add(autoLoopBox, 0, 0);
        loopPanel.Controls.Add(new Label { Text = "每个阵型(秒)", AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(0, 6, 2, 3) }, 1, 0);
        dwellBox.Margin = new Padding(2, 3, 10, 3);
        dwellBox.Dock = DockStyle.Fill;
        loopPanel.Controls.Add(dwellBox, 2, 0);
        loopPanel.Controls.Add(new Label { Text = "最后阵型(秒)", AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(0, 6, 2, 3) }, 3, 0);
        lastDwellBox.Margin = new Padding(2, 3, 3, 3);
        lastDwellBox.Dock = DockStyle.Fill;
        loopPanel.Controls.Add(lastDwellBox, 4, 0);

        TableLayoutPanel root = new TableLayoutPanel
        {
            Dock = DockStyle.Fill,
            ColumnCount = 1,
            RowCount = 3,
            Margin = Padding.Empty,
        };
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100F));
        root.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        root.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        root.RowStyles.Add(new RowStyle(SizeType.Percent, 100F));
        root.Controls.Add(selectorPanel, 0, 0);
        root.Controls.Add(loopPanel, 0, 1);
        root.Controls.Add(shapeDisplay, 0, 2);

        Dock = DockStyle.Fill;
        Controls.Add(root);
    }

    private static void ConfigureSeconds(NumericUpDown box, decimal value)
    {
        box.Minimum = MinSeconds;
        box.Maximum = MaxSeconds;
        box.DecimalPlaces = 1;
        box.Increment = SecondsIncrement;
        box.TextAlign = HorizontalAlignment.Right;
        box.Value = value;
    }

    private void WireEvents()
    {
        shapeBox.SelectedIndexChanged += (_, _) =>
        {
            if (updating)
            {
                return;
            }

            ShowSelectedShape();
            RestartTimer();
        };
        autoLoopBox.CheckedChanged += (_, _) => RestartTimer();
        dwellBox.ValueChanged += (_, _) => RestartTimer();
        lastDwellBox.ValueChanged += (_, _) => RestartTimer();
        loopTimer.Tick += (_, _) => ShowNextShape();
        VisibleChanged += (_, _) =>
        {
            if (Visible)
            {
                RestartTimer();
            }
            else
            {
                loopTimer.Stop();
            }
        };
    }

    private void ShowSelectedShape()
    {
        if (shapeBox.SelectedIndex >= 0 && shapeBox.SelectedIndex < options.Count)
        {
            shapeDisplay.ShowShape(options[shapeBox.SelectedIndex].ShapeId);
        }
        else
        {
            shapeDisplay.HideShape(string.Empty);
        }
    }

    private void ShowNextShape()
    {
        if (options.Count <= 1)
        {
            loopTimer.Stop();
            return;
        }

        int next = (shapeBox.SelectedIndex + 1) % options.Count;
        updating = true;
        shapeBox.SelectedIndex = next;
        updating = false;
        ShowSelectedShape();
        RestartTimer();
    }

    private void RestartTimer()
    {
        loopTimer.Stop();
        if (!autoLoopBox.Checked || options.Count <= 1 || !Visible)
        {
            return;
        }

        int index = Math.Clamp(shapeBox.SelectedIndex, 0, options.Count - 1);
        decimal seconds = index == options.Count - 1 ? lastDwellBox.Value : dwellBox.Value;
        loopTimer.Interval = Math.Max(1, (int)Math.Round(seconds * 1000m));
        loopTimer.Start();
    }
}
