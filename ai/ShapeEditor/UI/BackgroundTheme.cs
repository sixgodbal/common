using System;
using System.Drawing;
using System.Windows.Forms;

namespace ShapeEditor.UI;

/// 背景颜色：文本与颜色的互转，以及把背景色应用到窗体、容器和阵型格子画布上。
/// 文本框、列表保持原色，只改变容器的背景和阵型格子画布的背景。
public static class BackgroundTheme
{
    public static Color Default => SystemColors.Control;

    public static Color DefaultShape => Color.FromArgb(40, 44, 52);

    public static Color? Parse(string text)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return null;
        }

        try
        {
            return ColorTranslator.FromHtml(text.Trim());
        }
        catch (Exception e) when (e is ArgumentException || e is FormatException)
        {
            return null;
        }
    }

    public static string Format(Color color)
    {
        return ColorTranslator.ToHtml(color);
    }

    public static void Apply(Control root, Color background, Color shapeBackground)
    {
        if (root is Form || root is Panel || root is GroupBox || root is UserControl)
        {
            root.BackColor = background;
        }
        else if (root is ShapeGridControl)
        {
            root.BackColor = shapeBackground;
        }

        foreach (Control child in root.Controls)
        {
            Apply(child, background, shapeBackground);
        }
    }
}
