using System.Drawing;
using System.Windows.Forms;

namespace ShapeEditor.UI;

public partial class MainForm
{
    private TextBox txtUnityDir;
    private TextBox txtConfigDir;
    private ListBox lstFiles;
    private TextBox txtFileName;
    private Button btnImport;
    private Button btnExport;
    private Button btnClear;
    private Button btnBrowseUnity;
    private Button btnBrowseConfig;
    private Button btnReload;
    private NumericUpDown numRows;
    private NumericUpDown numCols;
    private Button btnConfirm;
    private TextBox txtCenterX;
    private TextBox txtCenterY;
    private TextBox txtItemId;
    private TrackBar trackDelay;
    private NumericUpDown numDelay;
    private TrackBar trackPower;
    private NumericUpDown numPower;
    private TrackBar trackScale;
    private Label lblScaleValue;
    private ListBox lstShapeType;
    private Label lblShapeCurrent;
    private ListBox lstMark;
    private Label lblMarkCurrent;
    private Label lblMarkTitle;
    private PictureBox picMarkPreview;
    private ListBox lstFly;
    private Label lblFlyCurrent;
    private ShapeGridControl grid;
    private ToolStripStatusLabel lblStatus;
    private TabControl tabMain;
    private TabPage tabMonster;
    private TabPage tabLevel;
    private TabPage tabSnake;
    private TabPage tabShape;
    private TabPage tabSkill;
    private MonsterPanel monsterPanel;
    private LevelPanel levelPanel;
    private SnakeBodyPanel snakePanel;
    private SkillPanel skillPanel;
    private MenuStrip menuStrip;
    private ToolStripMenuItem menuSettings;
    private ToolStripMenuItem menuSettingsItem;
    private TabPage tabNumeric;
    private TabControl numericTabs;
    private TabPage tabExplore;
    private TabPage tabMapDrop;
    private ExploreGrowthPanel explorePanel;
    private Label lblMapDrop;

    private void InitializeComponent()
    {
        this.txtUnityDir = new TextBox();
        this.txtConfigDir = new TextBox();
        this.lstFiles = new ListBox();
        this.txtFileName = new TextBox();
        this.btnImport = new Button();
        this.btnExport = new Button();
        this.btnClear = new Button();
        this.btnBrowseUnity = new Button();
        this.btnBrowseConfig = new Button();
        this.btnReload = new Button();
        this.numRows = new NumericUpDown();
        this.numCols = new NumericUpDown();
        this.btnConfirm = new Button();
        this.txtCenterX = new TextBox();
        this.txtCenterY = new TextBox();
        this.txtItemId = new TextBox();
        this.trackDelay = new TrackBar();
        this.numDelay = new NumericUpDown();
        this.trackPower = new TrackBar();
        this.numPower = new NumericUpDown();
        this.trackScale = new TrackBar();
        this.lblScaleValue = new Label();
        this.lstShapeType = new ListBox();
        this.lblShapeCurrent = new Label();
        this.lstMark = new ListBox();
        this.lblMarkCurrent = new Label();
        this.lblMarkTitle = new Label();
        this.picMarkPreview = new PictureBox();
        this.lstFly = new ListBox();
        this.lblFlyCurrent = new Label();
        this.grid = new ShapeGridControl();
        this.lblStatus = new ToolStripStatusLabel();
        this.tabMain = new TabControl();
        this.tabMonster = new TabPage("怪物");
        this.tabLevel = new TabPage("关卡");
        this.tabSnake = new TabPage("蛇身");
        this.tabSkill = new TabPage("技能池");
        this.tabShape = new TabPage("阵型");
        this.monsterPanel = new MonsterPanel();
        this.levelPanel = new LevelPanel();
        this.snakePanel = new SnakeBodyPanel();
        this.skillPanel = new SkillPanel();
        this.menuStrip = new MenuStrip();
        this.menuSettings = new ToolStripMenuItem("设置");
        this.menuSettingsItem = new ToolStripMenuItem("设置...");
        this.tabNumeric = new TabPage("数值");
        this.numericTabs = new TabControl();
        this.tabExplore = new TabPage("探险成长");
        this.tabMapDrop = new TabPage("地图掉落");
        this.explorePanel = new ExploreGrowthPanel();
        this.lblMapDrop = new Label { Text = "地图掉落（暂无内容）", Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter };
        StatusStrip statusStrip = new StatusStrip();
        Panel panelLeft = new Panel();
        Panel panelRight = new Panel();

        GroupBox gbRoot = NewGroup("目录配置 (Config.txt)", 6, 6, 286, 152);
        gbRoot.Controls.Add(NewLabel("Unity 工程目录:", 10, 22));
        this.txtUnityDir.SetBounds(10, 42, 200, 23);
        this.btnBrowseUnity.SetBounds(214, 41, 60, 25);
        this.btnBrowseUnity.Text = "浏览";
        gbRoot.Controls.Add(NewLabel("配置表目录:", 10, 72));
        this.txtConfigDir.SetBounds(10, 92, 200, 23);
        this.btnBrowseConfig.SetBounds(214, 91, 60, 25);
        this.btnBrowseConfig.Text = "浏览";
        this.btnReload.SetBounds(10, 120, 264, 25);
        this.btnReload.Text = "应用并重新读取";
        gbRoot.Controls.AddRange(new Control[] { this.txtUnityDir, this.btnBrowseUnity, this.txtConfigDir, this.btnBrowseConfig, this.btnReload });

        GroupBox gbFile = NewGroup("阵型文件 (Data/Shape)", 6, 164, 286, 272);
        this.lstFiles.SetBounds(10, 22, 264, 150);
        this.lstFiles.IntegralHeight = false;
        this.lstFiles.HorizontalScrollbar = true;
        gbFile.Controls.Add(NewLabel("文件名:", 10, 182));
        this.txtFileName.SetBounds(60, 179, 214, 23);
        this.btnImport.SetBounds(10, 212, 84, 28);
        this.btnImport.Text = "导入";
        this.btnExport.SetBounds(101, 212, 84, 28);
        this.btnExport.Text = "导出";
        this.btnClear.SetBounds(192, 212, 84, 28);
        this.btnClear.Text = "清空";
        gbFile.Controls.Add(NewLabel("双击文件名可直接导入", 10, 248));
        gbFile.Controls.AddRange(new Control[] { this.lstFiles, this.txtFileName, this.btnImport, this.btnExport, this.btnClear });

        GroupBox gbGrid = NewGroup("格子", 6, 442, 286, 140);
        gbGrid.Controls.Add(NewLabel("行:", 10, 24));
        this.numRows.SetBounds(40, 22, 60, 23);
        this.numRows.Minimum = 1;
        this.numRows.Maximum = 100;
        gbGrid.Controls.Add(NewLabel("列:", 110, 24));
        this.numCols.SetBounds(140, 22, 60, 23);
        this.numCols.Minimum = 1;
        this.numCols.Maximum = 100;
        this.btnConfirm.SetBounds(214, 21, 60, 25);
        this.btnConfirm.Text = "确认";
        gbGrid.Controls.Add(NewLabel("中心X", 10, 56));
        this.txtCenterX.SetBounds(60, 53, 70, 23);
        gbGrid.Controls.Add(NewLabel("中心Y", 150, 56));
        this.txtCenterY.SetBounds(200, 53, 70, 23);
        gbGrid.Controls.Add(NewLabel("道具ID", 10, 92));
        this.txtItemId.SetBounds(60, 89, 210, 23);
        gbGrid.Controls.AddRange(new Control[] { this.numRows, this.numCols, this.btnConfirm, this.txtCenterX, this.txtCenterY, this.txtItemId });

        GroupBox gbParam = NewGroup("参数", 6, 588, 286, 150);
        gbParam.Controls.Add(NewLabel("延迟", 10, 24));
        ConfigureTrack(this.trackDelay, 0, 1000, 100);
        this.trackDelay.SetBounds(50, 18, 170, 45);
        this.numDelay.SetBounds(225, 22, 55, 23);
        ConfigureNumeric(this.numDelay, 0, 1000);
        gbParam.Controls.Add(NewLabel("威力", 10, 70));
        ConfigureTrack(this.trackPower, 0, 10, 1);
        this.trackPower.SetBounds(50, 64, 170, 45);
        this.numPower.SetBounds(225, 68, 55, 23);
        ConfigureNumeric(this.numPower, 0, 10);
        gbParam.Controls.Add(NewLabel("格子大小", 10, 116));
        ConfigureTrack(this.trackScale, 50, 140, 10);
        this.trackScale.SetBounds(74, 110, 140, 45);
        this.lblScaleValue.SetBounds(220, 116, 50, 20);
        gbParam.Controls.AddRange(new Control[] { this.trackDelay, this.numDelay, this.trackPower, this.numPower, this.trackScale, this.lblScaleValue });

        panelLeft.Dock = DockStyle.Left;
        panelLeft.Width = 300;
        panelLeft.AutoScroll = true;
        panelLeft.Controls.AddRange(new Control[] { gbRoot, gbFile, gbGrid, gbParam });

        GroupBox gbShape = NewGroup("类型", 6, 6, 286, 190);
        this.lstShapeType.SetBounds(10, 22, 264, 136);
        this.lstShapeType.IntegralHeight = false;
        this.lblShapeCurrent.SetBounds(10, 166, 264, 18);
        gbShape.Controls.AddRange(new Control[] { this.lstShapeType, this.lblShapeCurrent });

        GroupBox gbMark = NewGroup("预警", 6, 202, 286, 330);
        this.lstMark.SetBounds(10, 22, 264, 110);
        this.lstMark.IntegralHeight = false;
        this.lblMarkCurrent.SetBounds(10, 136, 264, 18);
        this.lblMarkTitle.SetBounds(10, 160, 264, 18);
        this.picMarkPreview.SetBounds(10, 180, 264, 140);
        this.picMarkPreview.BorderStyle = BorderStyle.FixedSingle;
        this.picMarkPreview.BackColor = Color.FromArgb(15, 20, 26);
        this.picMarkPreview.SizeMode = PictureBoxSizeMode.Zoom;
        gbMark.Controls.AddRange(new Control[] { this.lstMark, this.lblMarkCurrent, this.lblMarkTitle, this.picMarkPreview });

        GroupBox gbFly = NewGroup("飞行物", 6, 538, 286, 170);
        this.lstFly.SetBounds(10, 22, 264, 120);
        this.lstFly.IntegralHeight = false;
        this.lblFlyCurrent.SetBounds(10, 146, 264, 18);
        gbFly.Controls.AddRange(new Control[] { this.lstFly, this.lblFlyCurrent });

        panelRight.Dock = DockStyle.Right;
        panelRight.Width = 300;
        panelRight.AutoScroll = true;
        panelRight.Controls.AddRange(new Control[] { gbShape, gbMark, gbFly });

        this.grid.Dock = DockStyle.Fill;

        statusStrip.Items.Add(this.lblStatus);
        this.lblStatus.Spring = true;
        this.lblStatus.TextAlign = ContentAlignment.MiddleLeft;

        this.Text = "阵型编辑器";
        this.Font = new Font("Microsoft YaHei UI", 9F);
        this.StartPosition = FormStartPosition.Manual;
        this.ClientSize = new Size(1280, 820);
        this.MinimumSize = new Size(1000, 640);
        this.tabMain.Dock = DockStyle.Fill;
        this.numericTabs.Dock = DockStyle.Fill;
        this.numericTabs.TabPages.Add(this.tabExplore);
        this.numericTabs.TabPages.Add(this.tabMapDrop);
        this.explorePanel.Dock = DockStyle.Fill;
        this.tabExplore.Controls.Add(this.explorePanel);
        this.tabMapDrop.Controls.Add(this.lblMapDrop);
        this.tabNumeric.Controls.Add(this.numericTabs);
        this.tabMain.TabPages.Add(this.tabMonster);
        this.tabMain.TabPages.Add(this.tabLevel);
        this.tabMain.TabPages.Add(this.tabSnake);
        this.tabMain.TabPages.Add(this.tabSkill);
        this.tabMain.TabPages.Add(this.tabNumeric);
        this.tabMain.TabPages.Add(this.tabShape);
        this.monsterPanel.Dock = DockStyle.Fill;
        this.tabMonster.Controls.Add(this.monsterPanel);
        this.levelPanel.Dock = DockStyle.Fill;
        this.tabLevel.Controls.Add(this.levelPanel);
        this.snakePanel.Dock = DockStyle.Fill;
        this.tabSnake.Controls.Add(this.snakePanel);
        this.skillPanel.Dock = DockStyle.Fill;
        this.tabSkill.Controls.Add(this.skillPanel);
        this.tabShape.Controls.Add(this.grid);
        this.tabShape.Controls.Add(panelRight);
        this.tabShape.Controls.Add(panelLeft);
        this.menuSettings.DropDownItems.Add(this.menuSettingsItem);
        this.menuStrip.Items.Add(this.menuSettings);
        this.menuStrip.Dock = DockStyle.Top;
        this.MainMenuStrip = this.menuStrip;
        this.Controls.Add(this.tabMain);
        this.Controls.Add(this.menuStrip);
        this.Controls.Add(statusStrip);
    }

    private static GroupBox NewGroup(string text, int x, int y, int width, int height)
    {
        return new GroupBox { Text = text, Location = new Point(x, y), Size = new Size(width, height) };
    }

    private static Label NewLabel(string text, int x, int y)
    {
        return new Label { Text = text, Location = new Point(x, y), AutoSize = true };
    }

    private static void ConfigureTrack(TrackBar track, int min, int max, int tickFrequency)
    {
        track.Minimum = min;
        track.Maximum = max;
        track.TickStyle = TickStyle.None;
        track.TickFrequency = tickFrequency;
    }

    private static void ConfigureNumeric(NumericUpDown numeric, int min, int max)
    {
        numeric.Minimum = min;
        numeric.Maximum = max;
    }
}
