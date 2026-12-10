import os
import tkinter as tk
from tkinter import messagebox, ttk

import openpyxl

from nrbf import load_shape_bytes

UNITY_PROJECT_DIRS = [
    r"D:\sixgod\gitproject\test\Code\Demo",
    r"D:\sixgod\Svn\test\Code\Demo",
]
CONFIG_TABLE_DIRS = [
    r"D:\sixgod\gitproject\test\Xls\xls",
    r"D:\sixgod\Svn\test\Xls\xls",
]

TYPE_NAMES = {0: "空", 1: "MapElem", 2: "Flame", 3: "Bomb", 4: "Define", 5: "Buff"}
FONT = ("Microsoft YaHei", 10)
CANVAS_BG = "#282c34"
CELL_COLOR = "#9a9c9f"
TYPE_COLOR = "#1a1f24"
POWER_COLOR = "#662903"
DELAY_COLOR = "#803329"


def find_first_dir(dirs):
    for directory in dirs:
        if os.path.isdir(directory):
            return directory
    return None


def to_int(value):
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


def show(value):
    return "无" if value in (None, "") else str(value)


def read_table(path):
    book = openpyxl.load_workbook(path, data_only=True, read_only=True)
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


def grid_size(info):
    rows = info["row"] or (info["center_x"] - 1) * 2 + 1
    cols = info["col"] or (info["center_y"] - 1) * 2 + 1
    return rows, cols


class ShapeViewerApp:
    def __init__(self, window):
        self.window = window
        self.unity_dir = None
        self.config_dir = None
        self.shape_dir = None
        self.shapes = []
        self.by_id = {}
        self.flies = {}
        self.current_info = None
        self.search_var = tk.StringVar()
        self.status_var = tk.StringVar()

        window.title("阵型查看器")
        window.geometry("1200x760")
        self.build_ui()
        self.reload()

    def build_ui(self):
        ttk.Style().configure("Treeview", font=FONT, rowheight=26)

        top = ttk.Frame(self.window, padding=8)
        top.pack(fill="x")
        ttk.Button(top, text="刷新", command=self.reload).pack(side="left")
        ttk.Label(top, text="搜索").pack(side="left", padx=(12, 4))
        search = ttk.Entry(top, textvariable=self.search_var, width=24)
        search.pack(side="left")
        search.bind("<KeyRelease>", lambda event: self.refresh_list())

        ttk.Label(self.window, textvariable=self.status_var, padding=(8, 4)).pack(side="bottom", fill="x")

        body = ttk.PanedWindow(self.window, orient="horizontal")
        body.pack(fill="both", expand=True, padx=8, pady=(0, 8))

        list_frame = ttk.Frame(body)
        columns = ("id", "des", "size", "res")
        headings = {"id": "ID", "des": "描述", "size": "形状", "res": "资源"}
        widths = {"id": 70, "des": 150, "size": 150, "res": 150}
        self.tree = ttk.Treeview(list_frame, columns=columns, show="headings", selectmode="browse")
        for column in columns:
            self.tree.heading(column, text=headings[column])
            self.tree.column(column, width=widths[column], anchor="w")
        scroll = ttk.Scrollbar(list_frame, orient="vertical", command=self.tree.yview)
        self.tree.configure(yscrollcommand=scroll.set)
        self.tree.pack(side="left", fill="both", expand=True)
        scroll.pack(side="right", fill="y")
        self.tree.bind("<<TreeviewSelect>>", lambda event: self.show_selected())

        detail = ttk.Frame(body)
        self.info = tk.Text(detail, height=7, wrap="word", font=FONT, padx=12, pady=6, state="disabled")
        self.info.pack(fill="x")
        self.canvas = tk.Canvas(detail, bg=CANVAS_BG, highlightthickness=0)
        self.canvas.pack(fill="both", expand=True, padx=8, pady=4)
        self.canvas.bind("<Configure>", lambda event: self.draw_grid())
        columns = ("pos", "type", "power", "delay", "item", "mark", "fly", "extra")
        headings = {
            "pos": "坐标", "type": "类型", "power": "威力", "delay": "延迟",
            "item": "道具ID", "mark": "标记ID", "fly": "飞行物", "extra": "额外参数",
        }
        self.items_tree = ttk.Treeview(detail, columns=columns, show="headings", height=8)
        for column in columns:
            self.items_tree.heading(column, text=headings[column])
            self.items_tree.column(column, width=110, anchor="w")
        self.items_tree.pack(fill="x", padx=8, pady=(0, 8))

        body.add(list_frame, weight=1)
        body.add(detail, weight=3)

    def reload(self):
        keep_id = self.selected_id()
        self.unity_dir = find_first_dir(UNITY_PROJECT_DIRS)
        self.config_dir = find_first_dir(CONFIG_TABLE_DIRS)
        if self.unity_dir is None or self.config_dir is None:
            self.status_var.set("未找到 Unity 工程或配置表目录，请修改脚本顶部的目录列表")
            return
        self.shape_dir = os.path.join(self.unity_dir, "Assets", "Data", "Shape")
        battle_dir = os.path.join(self.config_dir, "Battle")
        try:
            self.shapes = read_table(os.path.join(battle_dir, "Shape.xlsx"))
            self.flies = {to_int(r["ID"]): r["des"] for r in read_table(os.path.join(battle_dir, "FlyItem.xlsx"))}
        except Exception as error:
            messagebox.showerror("读取失败", str(error))
            return
        self.by_id = {str(to_int(row["ID"])): row for row in self.shapes}
        self.refresh_list(keep_id)

    def refresh_list(self, keep_id=None):
        keyword = self.search_var.get().strip().lower()
        self.tree.delete(*self.tree.get_children())
        shown = 0
        for row in self.shapes:
            shape_id = str(to_int(row["ID"]))
            search_text = f"{shape_id} {row['des']} {row['res']}".lower()
            if keyword and keyword not in search_text:
                continue
            self.tree.insert("", "end", iid=shape_id, values=(
                shape_id, show(row["des"]), show(row["col4"]), show(row["res"]),
            ))
            shown += 1

        self.status_var.set(f"共 {len(self.shapes)} 个阵型，显示 {shown} 个    Unity：{self.unity_dir}    配置表：{self.config_dir}")
        if keep_id and self.tree.exists(keep_id):
            self.tree.selection_set(keep_id)
            self.tree.see(keep_id)
        self.show_selected()

    def selected_id(self):
        selection = self.tree.selection()
        return selection[0] if selection else None

    def show_selected(self):
        row = self.by_id.get(self.selected_id())
        if row is None:
            self.current_info = None
            self.set_info("在左侧选择一个阵型查看详情")
            self.items_tree.delete(*self.items_tree.get_children())
            self.canvas.delete("all")
            return

        path = os.path.join(self.shape_dir, f"{row['res']}.bytes")
        if not os.path.isfile(path):
            self.current_info = None
            self.set_info(f"ID {to_int(row['ID'])}：未找到阵型文件\n{path}")
            self.items_tree.delete(*self.items_tree.get_children())
            self.canvas.delete("all")
            return

        try:
            self.current_info = load_shape_bytes(path)
        except Exception as error:
            self.current_info = None
            self.set_info(f"阵型文件解析失败：{error}\n{path}")
            return

        self.show_info(row, path)
        self.show_items()
        self.draw_grid()

    def show_info(self, row, path):
        info = self.current_info
        rows, cols = grid_size(info)
        items = info["list"]["_items"][:info["list"]["_size"]]
        type_counts = {}
        for item in items:
            name = TYPE_NAMES.get(item["shapeType"], str(item["shapeType"]))
            type_counts[name] = type_counts.get(name, 0) + 1
        counts_text = "，".join(f"{name} {count}" for name, count in type_counts.items()) or "无"
        lines = [
            f"ID {to_int(row['ID'])}    资源 {show(row['res'])}",
            f"描述：{show(row['des'])}    形状：{show(row['col4'])}",
            f"网格：{cols} 列 × {rows} 行    中心：({info['center_x']}, {info['center_y']})    元素：{len(items)} 个（{counts_text}）",
            f"文件：{path}",
        ]
        self.set_info("\n".join(lines))

    def set_info(self, text):
        self.info.config(state="normal")
        self.info.delete("1.0", "end")
        self.info.insert("1.0", text)
        self.info.config(state="disabled")

    def show_items(self):
        self.items_tree.delete(*self.items_tree.get_children())
        items = self.current_info["list"]["_items"][:self.current_info["list"]["_size"]]
        for item in items:
            fly_id = item["flyId"]
            fly_text = f"{fly_id} {self.flies[fly_id]}" if self.flies.get(fly_id) else str(fly_id)
            extra = item["extra"]
            self.items_tree.insert("", "end", values=(
                f"({item['x']}, {item['y']})",
                TYPE_NAMES.get(item["shapeType"], str(item["shapeType"])),
                item["power"],
                item["delay"],
                item["item_id"],
                item.get("mark_id", 0),
                fly_text,
                "无" if not extra else ", ".join(str(value) for value in extra),
            ))

    def draw_grid(self):
        self.canvas.delete("all")
        if self.current_info is None:
            return

        rows, cols = grid_size(self.current_info)
        canvas_width = self.canvas.winfo_width()
        canvas_height = self.canvas.winfo_height()
        margin = 16
        size = max(12, min((canvas_width - margin * 2) // cols, (canvas_height - margin * 2) // rows))
        gap = max(1, round(size * 0.12))
        stride = size + gap
        origin_x = (canvas_width - (cols * stride - gap)) // 2
        origin_y = (canvas_height - (rows * stride - gap)) // 2
        font = ("Segoe UI", -max(7, round(size * 0.16)), "bold")
        inset = max(2, round(size * 0.06))

        items = self.current_info["list"]["_items"][:self.current_info["list"]["_size"]]
        cells = {(item["x"], item["y"]): item for item in items}
        for y in range(rows):
            for x in range(cols):
                x0 = origin_x + x * stride
                y0 = origin_y + (rows - 1 - y) * stride
                self.canvas.create_rectangle(x0, y0, x0 + size, y0 + size, fill=CELL_COLOR, outline="")
                self.draw_cell(cells.get((x, y)), x0, y0, size, inset, font)

    def draw_cell(self, item, x0, y0, size, inset, font):
        type_id = item["shapeType"] if item else 0
        self.canvas.create_text(x0 + inset, y0 + inset, text=TYPE_NAMES.get(type_id, str(type_id)),
                                anchor="nw", fill=TYPE_COLOR, font=font)
        if item and item["power"] > 0:
            self.canvas.create_text(x0 + size - inset, y0 + inset, text=str(item["power"]),
                                    anchor="ne", fill=POWER_COLOR, font=font)
        if item and item["delay"] > 0:
            self.canvas.create_text(x0 + size / 2, y0 + size - inset, text=str(item["delay"]),
                                    anchor="s", fill=DELAY_COLOR, font=font)


if __name__ == "__main__":
    window = tk.Tk()
    ShapeViewerApp(window)
    window.mainloop()
