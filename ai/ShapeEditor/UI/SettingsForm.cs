using System.ComponentModel;
using System.Drawing;
using System.Windows.Forms;

namespace ShapeEditor.UI;

/// 设置弹窗。确定后通过 BackgroundText、ShapeBackgroundText 返回颜色文本（#RRGGBB），为 null 表示使用默认颜色。
public sealed class SettingsForm : Form
{
    private readonly ColorField background;
    private readonly ColorField shapeBackground;

    public SettingsForm(string currentBackground, string currentShapeBackground)
    {
        Text = "设置";
        Font = new Font("Microsoft YaHei UI", 9F);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = false;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.CenterParent;
        ClientSize = new Size(380, 270);

        GroupBox windowGroup = new GroupBox { Text = "窗口背景", Location = new Point(12, 12), Size = new Size(356, 100) };
        background = new ColorField(windowGroup, 22, "背景颜色", BackgroundTheme.Default, currentBackground);

        GroupBox shapeGroup = new GroupBox { Text = "阵型背景", Location = new Point(12, 120), Size = new Size(356, 100) };
        shapeBackground = new ColorField(shapeGroup, 22, "背景颜色", BackgroundTheme.DefaultShape, currentShapeBackground);

        Button okButton = new Button { Text = "确定", Location = new Point(200, 230), Size = new Size(75, 26) };
        Button cancelButton = new Button { Text = "取消", Location = new Point(285, 230), Size = new Size(75, 26) };
        okButton.Click += (_, _) =>
        {
            BackgroundText = background.Text;
            ShapeBackgroundText = shapeBackground.Text;
            DialogResult = DialogResult.OK;
        };
        cancelButton.Click += (_, _) => DialogResult = DialogResult.Cancel;

        Controls.Add(windowGroup);
        Controls.Add(shapeGroup);
        Controls.Add(okButton);
        Controls.Add(cancelButton);
        AcceptButton = okButton;
        CancelButton = cancelButton;
    }

    [DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public string BackgroundText { get; private set; }

    [DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public string ShapeBackgroundText { get; private set; }
}
