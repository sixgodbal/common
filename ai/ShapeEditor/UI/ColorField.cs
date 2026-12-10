using System.Drawing;
using System.Windows.Forms;

namespace ShapeEditor.UI;

/// 设置弹窗中的一行颜色选择：颜色预览、选择颜色、恢复默认。
public sealed class ColorField
{
    private readonly Panel swatch = new Panel { BorderStyle = BorderStyle.FixedSingle, Size = new Size(80, 24) };
    private readonly Label colorText = new Label { AutoSize = true };
    private readonly Control owner;
    private readonly Color defaultColor;
    private Color color;
    private bool useDefault;

    public ColorField(Control parent, int top, string title, Color fallback, string current)
    {
        owner = parent;
        defaultColor = fallback;
        Color? saved = BackgroundTheme.Parse(current);
        useDefault = saved == null;

        Button pickButton = new Button { Text = "选择颜色...", Location = new Point(14, top + 30), Size = new Size(110, 26) };
        Button resetButton = new Button { Text = "恢复默认", Location = new Point(134, top + 30), Size = new Size(90, 26) };
        swatch.Location = new Point(96, top + 2);
        colorText.Location = new Point(186, top + 6);
        pickButton.Click += (_, _) => PickColor();
        resetButton.Click += (_, _) => ResetColor();

        parent.Controls.Add(new Label { Text = title, Location = new Point(14, top + 6), AutoSize = true });
        parent.Controls.Add(swatch);
        parent.Controls.Add(colorText);
        parent.Controls.Add(pickButton);
        parent.Controls.Add(resetButton);

        SetColor(saved ?? defaultColor);
    }

    /// 颜色文本（#RRGGBB），使用默认颜色时为 null。
    public string Text => useDefault ? null : BackgroundTheme.Format(color);

    private void PickColor()
    {
        using ColorDialog dialog = new ColorDialog
        {
            AllowFullOpen = true,
            AnyColor = true,
            FullOpen = true,
            Color = color,
        };
        if (dialog.ShowDialog(owner.FindForm()) == DialogResult.OK)
        {
            useDefault = false;
            SetColor(dialog.Color);
        }
    }

    private void ResetColor()
    {
        useDefault = true;
        SetColor(defaultColor);
    }

    private void SetColor(Color value)
    {
        color = value;
        swatch.BackColor = value;
        colorText.Text = useDefault ? $"默认 ({BackgroundTheme.Format(value)})" : BackgroundTheme.Format(value);
    }
}
