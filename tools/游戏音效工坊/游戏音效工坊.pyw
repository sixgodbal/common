# -*- coding: utf-8 -*-
"""声匠 · 游戏音效工坊 —— 启动器

双击同目录的「启动.bat」即可。
不启服务器、不依赖第三方库：直接让 Edge / Chrome 以独立应用窗口打开本目录的 index.html。
如果电脑上没有 Edge / Chrome，则退回系统默认浏览器。

config.json（可选）：
    browser         指定浏览器 exe 完整路径或命令名（留空 = 自动寻找）
    window_width    独立窗口宽度（默认 1500）
    window_height   独立窗口高度（默认 940）

命令行参数：
    --print-command    只打印将要执行的启动命令，方便排查问题
    --no-launch        只做初始化检查，不真正打开窗口
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import webbrowser
from pathlib import Path

APP_NAME = "声匠 · 游戏音效工坊"
BASE_DIR = Path(__file__).resolve().parent
INDEX = BASE_DIR / "index.html"
CONFIG_PATH = BASE_DIR / "config.json"

DEFAULT_CONFIG = {
    "browser": "",
    "window_width": 1500,
    "window_height": 940,
}


def load_config() -> dict:
    """读取同目录 config.json；缺失或字段非法时回退默认值，不影响启动。"""
    cfg = dict(DEFAULT_CONFIG)
    try:
        raw = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            if isinstance(raw.get("browser"), str):
                cfg["browser"] = raw["browser"].strip().strip('"')
            for key, lo, hi in (("window_width", 900, 3840), ("window_height", 600, 2160)):
                value = raw.get(key)
                if isinstance(value, (int, float)) and not isinstance(value, bool):
                    cfg[key] = max(lo, min(hi, int(value)))
    except Exception:
        pass
    return cfg


def find_browser(preferred: str = "") -> str | None:
    """按 参数指定 → 环境变量 → PATH → 常见安装位置 的顺序寻找 Chromium 内核浏览器。"""
    candidates: list[str] = []
    env_browser = os.environ.get("SFXFORGE_BROWSER", "").strip().strip('"')
    for item in (env_browser, preferred):
        if not item:
            continue
        candidates.append(item)
        if os.sep not in item and "/" not in item:
            found = shutil.which(item)
            if found:
                candidates.append(found)
    for name in ("msedge", "chrome", "chromium"):
        found = shutil.which(name)
        if found:
            candidates.append(found)
    local = os.environ.get("LOCALAPPDATA", "")
    prog = os.environ.get("ProgramFiles", r"C:\Program Files")
    prog86 = os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")
    candidates.extend([
        os.path.join(prog86, "Microsoft", "Edge", "Application", "msedge.exe"),
        os.path.join(prog, "Microsoft", "Edge", "Application", "msedge.exe"),
        os.path.join(prog, "Google", "Chrome", "Application", "chrome.exe"),
        os.path.join(prog86, "Google", "Chrome", "Application", "chrome.exe"),
        os.path.join(local, "Google", "Chrome", "Application", "chrome.exe"),
        os.path.join(local, "Microsoft", "Edge", "Application", "msedge.exe"),
    ])
    for path in candidates:
        if path and Path(path).is_file():
            return path
    return None


def build_command(browser: str, url: str, width: int = 1500, height: int = 940) -> list[str]:
    return [
        browser,
        f"--app={url}",
        f"--window-size={int(width)},{int(height)}",
        "--no-first-run",
        "--no-default-browser-check",
        "--allow-file-access-from-files",
    ]


def main() -> None:
    if not INDEX.is_file():
        raise FileNotFoundError(f"找不到界面文件：{INDEX}")
    (BASE_DIR / "用户音效").mkdir(exist_ok=True)

    url = INDEX.as_uri()
    cfg = load_config()
    browser = find_browser(cfg["browser"])
    args = sys.argv[1:]
    command = build_command(browser, url, cfg["window_width"], cfg["window_height"]) if browser else ["<默认浏览器>", url]

    if "--print-command" in args:
        print(" ".join(command))
        return
    if "--no-launch" in args:
        return

    if browser:
        subprocess.Popen(
            command,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            close_fds=True,
        )
    else:
        webbrowser.open(url)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # 启动失败时尽量给出可见提示，并退回默认浏览器
        try:
            webbrowser.open(INDEX.as_uri())
        except Exception:
            try:
                import ctypes
                ctypes.windll.user32.MessageBoxW(None, f"{APP_NAME} 启动失败：\n{exc}", APP_NAME, 0x10)
            except Exception:
                pass
