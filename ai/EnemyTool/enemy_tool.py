import os
import tkinter as tk
from tkinter import messagebox, ttk

import openpyxl

from nrbf import load_shape_bytes

XLS_ROOTS = [
    r"D:\sixgod\gitproject\test\Xls",
    r"D:\sixgod\Svn\test\Xls",
]
UNITY_PROJECT_DIRS = [
    r"D:\sixgod\gitproject\test\Code\Demo",
    r"D:\sixgod\Svn\test\Code\Demo",
]

TYPE_NAMES = {3: "泡泡阵", 4: "Buff效果", 5: "碰撞效果"}
EFFECT_SKILL_TYPES = (4, 5)
CELL_TYPE_NAMES = {0: "空", 1: "MapElem", 2: "Flame", 3: "Bomb", 4: "Define", 5: "Buff"}
FONT = ("Microsoft YaHei", 10)
CANVAS_BG = "#282c34"
CELL_COLOR = "#9a9c9f"
TYPE_COLOR = "#1a1f24"
POWER_COLOR = "#662903"
DELAY_COLOR = "#803329"


def find_xls_root():
    for root in XLS_ROOTS:
        if os.path.isdir(os.path.join(root, "xls")):
            return os.path.join(root, "xls")
    return None


def find_shape_dir():
    for root in UNITY_PROJECT_DIRS:
        if os.path.isdir(os.path.join(root, "Assets")):
            return os.path.join(root, "Assets", "Data", "Shape")
    return None


def to_int(value):
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


def split_ids(value):
    if value in (None, ""):
        return []
    ids = [to_int(part) for part in str(value).split("|") if part.strip()]
    return [i for i in ids if i is not None]


def parse_params(text):
    if not text:
        return {}
    return dict(item.split("=", 1) for item in str(text).split(";") if "=" in item)


def show(value):
    return "无" if value in (None, "") else str(value)


def range_text(low, high):
    return str(low) if low == high else f"{low}~{high}"


def read_table(root, relative_path):
    book = openpyxl.load_workbook(os.path.join(root, relative_path), data_only=True, read_only=True)
    try:
        rows = list(book.worksheets[1].iter_rows(values_only=True))
    finally:
        book.close()
    header = [str(name) if name else f"col{index}" for index, name in enumerate(rows[1])]
    records = []
    for row in rows[2:]:
        if not row or row[0] in (None, ""):
            continue
        records.append(dict(zip(header, row)))
    return records


def load_data(root):
    monsters = read_table(root, "Boss.xlsx")
    skills = {to_int(r["ID"]): r for r in read_table(root, "Skill.xlsx")}
    shapes = {to_int(r["ID"]): r for r in read_table(root, os.path.join("Battle", "Shape.xlsx"))}
    buffs = {to_int(r["ID"]): r for r in read_table(root, "Buff.xlsx")}
    flies = {to_int(r["ID"]): r["des"] for r in read_table(root, os.path.join("Battle", "FlyItem.xlsx"))}
    return monsters, skills, shapes, buffs, flies


def describe_shape(shape_id, shapes):
    shape = shapes.get(shape_id)
    if shape is None:
        return f"      阵型：{shape_id}（阵型表中不存在）"
    return f"      阵型：{shape_id} {show(shape['des'])}，形状：{show(shape['col4'])}（{show(shape['res'])}）"


def describe_skill(skill_id, skills, shapes, buffs):
    skill = skills.get(skill_id)
    if skill is None:
        return [f"  [{skill_id}] 技能表中不存在"]

    type_id = to_int(skill["type"])
    type_name = TYPE_NAMES.get(type_id, f"类型 {type_id}")
    auto_text = "是" if skill["autoUse"] else "否"
    lines = [
        f"  [{skill_id}] {show(skill['name'])}",
        f"      类型：{type_name}    冷却：{show(skill['cd'])} ms    自动释放：{auto_text}",
    ]
    if skill["des"]:
        lines.append(f"      备注：{skill['des']}")
    if skill["args"]:
        lines.append(f"      类型参数：{skill['args']}")
    if type_id in EFFECT_SKILL_TYPES and skill["args"]:
        effect_id = to_int(str(skill["args"]).split(",")[0])
        buff = buffs.get(effect_id)
        effect_name = buff["des"] if buff else "Buff表中无此ID"
        lines.append(f"      效果：{effect_id} {effect_name}")
    if skill["param"]:
        lines.append(f"      通用参数：{skill['param']}")
    shape_id = to_int(parse_params(skill["param"]).get("shape"))
    if shape_id is not None:
        lines.append(describe_shape(shape_id, shapes))
    return lines


def build_detail(monster, skills, shapes, buffs):
    kind = "Boss" if monster["isBoss"] else "小怪"
    lines = [
        f"{monster['ID']}  {show(monster['name'])}",
        "",
        f"类别：{kind}    类型：{show(monster['type'])}",
        f"血量：{show(monster['blood'])}（每条 {show(monster['pieceBlood'])} 块血）",
        f"行为树：{show(monster['behaviorTree'])}",
        f"泡泡数：{range_text(monster['bombCountMin'], monster['bombCountMax'])}    "
        f"威力：{range_text(monster['bombPowerMin'], monster['bombPowerMax'])}    "
        f"速度：{range_text(monster['moveSpeedIndexMin'], monster['moveSpeedIndexMax'])}",
        f"局内掉落：{show(monster['drop'])}    探险经验：{show(monster['explore'])}",
        f"额外参数：{show(monster['args'])}",
        f"描述：{show(monster['des'])}",
        "",
    ]

    skill_ids = split_ids(monster["skills"])
    lines.append(f"技能（{len(skill_ids)}）")
    if not skill_ids:
        lines.append("  无")
    for skill_id in skill_ids:
        lines.extend(describe_skill(skill_id, skills, shapes, buffs))
        lines.append("")
    return "\n".join(lines)


def grid_size(info):
    rows = info["row"] or (info["center_x"] - 1) * 2 + 1
    cols = info["col"] or (info["center_y"] - 1) * 2 + 1
    return rows, cols


class EnemyToolApp:
    def __init__(self, window):
        self.window = window
        self.xls_root = None
        self.shape_dir = None
        self.monsters = []
        self.by_id = {}
        self.skills = {}
        self.shapes = {}
        self.buffs = {}
        self.flies = {}
        self.shape_cache = {}
        self.shape_choices = {}
        self.current_shape = None
        self.grid_layout = None
        self.kind_var = tk.StringVar(value="全部")
        self.search_var = tk.StringVar()
        self.status_var = tk.StringVar()

        window.title("Boss 配置怪物查看器")
        window.geometry("1250x820")
        self.build_ui()
        self.reload()

    def build_ui(self):
        ttk.Style().configure("Treeview", font=FONT, rowheight=26)

        top = ttk.Frame(self.window, padding=8)
        top.pack(fill="x")
        ttk.Button(top, text="刷新", command=self.reload).pack(side="left")
        ttk.Label(top, text="类别").pack(side="left", padx=(12, 4))
        kind = ttk.Combobox(top, textvariable=self.kind_var, values=["全部", "Boss", "小怪"], state="readonly", width=8)
        kind.pack(side="left")
        kind.bind("<<ComboboxSelected>>", lambda event: self.refresh_list())
        ttk.Label(top, text="搜索").pack(side="left", padx=(12, 4))
        search = ttk.Entry(top, textvariable=self.search_var, width=24)
        search.pack(side="left")
        search.bind("<KeyRelease>", lambda event: self.refresh_list())

        ttk.Label(self.window, textvariable=self.status_var, padding=(8, 4)).pack(side="bottom", fill="x")

        body = ttk.PanedWindow(self.window, orient="horizontal")
        body.pack(fill="both", expand=True, padx=8, pady=(0, 8))

        list_frame = ttk.Frame(body)
        columns = ("id", "name", "kind", "blood", "behavior", "skills")
        headings = {"id": "ID", "name": "名称", "kind": "类别", "blood": "血量", "behavior": "行为树", "skills": "技能数"}
        widths = {"id": 70, "name": 170, "kind": 60, "blood": 60, "behavior": 190, "skills": 60}
        self.tree = ttk.Treeview(list_frame, columns=columns, show="headings", selectmode="browse")
        for column in columns:
            self.tree.heading(column, text=headings[column])
            self.tree.column(column, width=widths[column], anchor="w")
        scroll = ttk.Scrollbar(list_frame, orient="vertical", command=self.tree.yview)
        self.tree.configure(yscrollcommand=scroll.set)
        self.tree.pack(side="left", fill="both", expand=True)
        scroll.pack(side="right", fill="y")
        self.tree.bind("<<TreeviewSelect>>", lambda event: self.show_detail())

        detail_frame = ttk.Frame(body)
        self.build_shape_panel(detail_frame)
        self.detail = tk.Text(detail_frame, wrap="word", font=FONT, padx=12, pady=8, state="disabled")
        self.detail.pack(fill="both", expand=True)

        body.add(list_frame, weight=1)
        body.add(detail_frame, weight=2)

    def build_shape_panel(self, parent):
        panel = ttk.Frame(parent, padding=(8, 0))
        panel.pack(side="bottom", fill="x")

        top = ttk.Frame(panel)
        top.pack(fill="x", pady=(0, 4))
        ttk.Label(top, text="阵型").pack(side="left")
        self.shape_box = ttk.Combobox(top, state="readonly")
        self.shape_box.pack(side="left", fill="x", expand=True, padx=(6, 0))
        self.shape_box.bind("<<ComboboxSelected>>", lambda event: self.show_shape())

        self.shape_label = ttk.Label(panel, anchor="w")
        self.shape_label.pack(fill="x")
        self.canvas = tk.Canvas(panel, height=320, bg=CANVAS_BG, highlightthickness=0)
        self.canvas.pack(fill="x", pady=4)
        self.canvas.bind("<Configure>", lambda event: self.draw_shape())
        self.canvas.bind("<Motion>", self.on_canvas_motion)
        self.canvas.bind("<Leave>", lambda event: self.cell_label.config(text=""))
        self.cell_label = ttk.Label(panel, anchor="w")
        self.cell_label.pack(fill="x")

    def reload(self):
        keep_id = self.selected_id()
        self.xls_root = find_xls_root()
        self.shape_dir = find_shape_dir()
        self.shape_cache = {}
        if self.xls_root is None:
            self.status_var.set("未找到配置表目录，请修改 XLS_ROOTS")
            return
        try:
            self.monsters, self.skills, self.shapes, self.buffs, self.flies = load_data(self.xls_root)
        except Exception as error:
            messagebox.showerror("读取失败", str(error))
            return
        self.by_id = {str(monster["ID"]): monster for monster in self.monsters}
        self.refresh_list(keep_id)

    def refresh_list(self, keep_id=None):
        keyword = self.search_var.get().strip().lower()
        kind = self.kind_var.get()
        self.tree.delete(*self.tree.get_children())
        shown = 0
        for monster in self.monsters:
            is_boss = bool(monster["isBoss"])
            if (kind == "Boss" and not is_boss) or (kind == "小怪" and is_boss):
                continue
            search_text = f"{monster['ID']} {monster['name']} {monster['behaviorTree']}".lower()
            if keyword and keyword not in search_text:
                continue
            values = (
                monster["ID"],
                show(monster["name"]),
                "Boss" if is_boss else "小怪",
                show(monster["blood"]),
                show(monster["behaviorTree"]),
                len(split_ids(monster["skills"])),
            )
            self.tree.insert("", "end", iid=str(monster["ID"]), values=values)
            shown += 1

        self.status_var.set(f"共 {len(self.monsters)} 条，显示 {shown} 条    配置表：{self.xls_root}    阵型：{self.shape_dir}")
        if keep_id and self.tree.exists(keep_id):
            self.tree.selection_set(keep_id)
            self.tree.see(keep_id)
        self.show_detail()

    def selected_id(self):
        selection = self.tree.selection()
        return selection[0] if selection else None

    def show_detail(self):
        monster = self.by_id.get(self.selected_id())
        if monster is None:
            text = "在左侧选择一个怪物查看详情"
        else:
            text = build_detail(monster, self.skills, self.shapes, self.buffs)
        self.detail.config(state="normal")
        self.detail.delete("1.0", "end")
        self.detail.insert("1.0", text)
        self.detail.config(state="disabled")
        self.update_shape_panel(monster)

    def update_shape_panel(self, monster):
        self.shape_choices = {}
        if monster is not None:
            for skill_id in split_ids(monster["skills"]):
                skill = self.skills.get(skill_id)
                if skill is None:
                    continue
                shape_id = to_int(parse_params(skill["param"]).get("shape"))
                if shape_id is not None:
                    self.shape_choices[f"{skill_id} {show(skill['name'])} → 阵型 {shape_id}"] = shape_id

        labels = list(self.shape_choices)
        self.shape_box.config(values=labels)
        self.shape_box.set(labels[0] if labels else "")
        self.cell_label.config(text="")
        if labels:
            self.show_shape()
            return
        self.current_shape = None
        self.canvas.delete("all")
        self.shape_label.config(text="该怪物没有阵型技能" if monster is not None else "")

    def show_shape(self):
        shape_id = self.shape_choices.get(self.shape_box.get())
        self.cell_label.config(text="")
        if shape_id is None:
            return
        self.current_shape, message = self.load_shape(shape_id)
        self.shape_label.config(text=message)
        self.draw_shape()

    def load_shape(self, shape_id):
        if shape_id not in self.shape_cache:
            self.shape_cache[shape_id] = self.read_shape(shape_id)
        return self.shape_cache[shape_id]

    def read_shape(self, shape_id):
        row = self.shapes.get(shape_id)
        if row is None:
            return None, f"阵型 {shape_id}：阵型表中不存在"
        head = f"阵型 {shape_id}  {show(row['des'])}  形状：{show(row['col4'])}"
        if self.shape_dir is None:
            return None, head + "（未找到 Unity 工程目录）"
        path = os.path.join(self.shape_dir, f"{row['res']}.bytes")
        if not os.path.isfile(path):
            return None, head + "（阵型文件不存在）"
        try:
            info = load_shape_bytes(path)
        except Exception as error:
            return None, head + f"（解析失败：{error}）"

        rows, cols = grid_size(info)
        items = info["list"]["_items"][:info["list"]["_size"]]
        shape = {"rows": rows, "cols": cols, "cells": {(item["x"], item["y"]): item for item in items}}
        return shape, f"{head}    网格 {cols}x{rows}    元素 {len(items)} 个"

    def draw_shape(self):
        self.canvas.delete("all")
        self.grid_layout = None
        shape = self.current_shape
        if shape is None:
            return

        rows, cols = shape["rows"], shape["cols"]
        width = self.canvas.winfo_width()
        height = self.canvas.winfo_height()
        margin = 16
        size = max(12, min((width - margin * 2) // cols, (height - margin * 2) // rows))
        gap = max(1, round(size * 0.12))
        stride = size + gap
        origin_x = (width - (cols * stride - gap)) // 2
        origin_y = (height - (rows * stride - gap)) // 2
        self.grid_layout = (origin_x, origin_y, stride, size, rows, cols)
        font = ("Segoe UI", -max(7, round(size * 0.16)), "bold")
        inset = max(2, round(size * 0.06))

        for y in range(rows):
            for x in range(cols):
                x0 = origin_x + x * stride
                y0 = origin_y + (rows - 1 - y) * stride
                self.canvas.create_rectangle(x0, y0, x0 + size, y0 + size, fill=CELL_COLOR, outline="")
                self.draw_cell(shape["cells"].get((x, y)), x0, y0, size, inset, font)

    def draw_cell(self, item, x0, y0, size, inset, font):
        type_id = item["shapeType"] if item else 0
        self.canvas.create_text(x0 + inset, y0 + inset, text=CELL_TYPE_NAMES.get(type_id, str(type_id)),
                                anchor="nw", fill=TYPE_COLOR, font=font)
        if item and item["power"] > 0:
            self.canvas.create_text(x0 + size - inset, y0 + inset, text=str(item["power"]),
                                    anchor="ne", fill=POWER_COLOR, font=font)
        if item and item["delay"] > 0:
            self.canvas.create_text(x0 + size / 2, y0 + size - inset, text=str(item["delay"]),
                                    anchor="s", fill=DELAY_COLOR, font=font)

    def on_canvas_motion(self, event):
        if self.grid_layout is None:
            return
        origin_x, origin_y, stride, size, rows, cols = self.grid_layout
        local_x = event.x - origin_x
        local_y = event.y - origin_y
        if local_x < 0 or local_y < 0 or local_x % stride >= size or local_y % stride >= size:
            self.cell_label.config(text="")
            return
        x = local_x // stride
        row = local_y // stride
        if x >= cols or row >= rows:
            self.cell_label.config(text="")
            return
        self.cell_label.config(text=self.describe_cell(x, rows - 1 - row))

    def describe_cell(self, x, y):
        head = f"格子 ({x}, {y})"
        item = self.current_shape["cells"].get((x, y))
        if item is None:
            return f"{head}    空"
        fly_id = item["flyId"]
        fly_text = f"{fly_id} {self.flies[fly_id]}" if self.flies.get(fly_id) else str(fly_id)
        type_name = CELL_TYPE_NAMES.get(item["shapeType"], str(item["shapeType"]))
        return (f"{head}    类型 {type_name}    威力 {item['power']}    延迟 {item['delay']}    "
                f"道具 {item['item_id']}    标记 {item.get('mark_id', 0)}    飞行物 {fly_text}")


if __name__ == "__main__":
    window = tk.Tk()
    EnemyToolApp(window)
    window.mainloop()
