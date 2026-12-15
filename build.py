#!/usr/bin/env python3
"""
記不註 (JiBuZhu) — 雙格式打包工具
一次產出兩種零相依可執行檔：
  1. dist/記不註.html — 單一獨立網頁執行檔（Windows / Mac / 手機瀏覽器雙擊即開）
  2. dist/記不註.exe  — Windows 獨立桌面執行檔（內嵌網頁與專屬資料夾，無黑框、紀錄永久留存）
"""
import re
import struct
import subprocess
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
INDEX_PATH = ROOT / "index.html"
DIST_DIR = ROOT / "dist"
HTML_OUTPUT = DIST_DIR / "記不註.html"
EXE_OUTPUT = DIST_DIR / "記不註.exe"
LAUNCHER_CS = ROOT / "desktop" / "Launcher.cs"
ICON_PATH = ROOT / "desktop" / "app.ico"
CSC_PATH = Path(r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe")


def generate_minimal_ico(path: Path):
    """使用純標準函式庫產生 64x64 奶茶圓角極簡 PNG-in-ICO 圖示。"""
    w, h = 64, 64
    raw = bytearray()
    bg_r, bg_g, bg_b = 140, 109, 86  # 奶茶拿鐵主色 #8c6d56
    fg_r, fg_g, fg_b = 250, 247, 243  # 柔霧米白

    for y in range(h):
        raw.append(0)  # PNG filter type 0
        for x in range(w):
            # 圓角矩形遮罩 (r=16)
            dx = max(0, 16 - x, x - (w - 1 - 16))
            dy = max(0, 16 - y, y - (h - 1 - 16))
            dist2 = dx * dx + dy * dy
            if dist2 > 16 * 16:
                raw.extend((0, 0, 0, 0))
                continue

            # 繪製極簡紙筆/筆記本幾何線條符號
            in_border = (
                (17 <= x <= 46 and (16 <= y <= 19 or 44 <= y <= 47))
                or (16 <= y <= 47 and (17 <= x <= 20 or 43 <= x <= 46))
            )
            in_lines = (
                (24 <= x <= 39 and 25 <= y <= 27)
                or (24 <= x <= 39 and 31 <= y <= 33)
                or (24 <= x <= 34 and 37 <= y <= 39)
            )
            if in_border or in_lines:
                raw.extend((fg_r, fg_g, fg_b, 255))
            else:
                raw.extend((bg_r, bg_g, bg_b, 255))

    def png_chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", ihdr)
        + png_chunk(b"IDAT", zlib.compress(bytes(raw), 9))
        + png_chunk(b"IEND", b"")
    )

    # ICO header + single PNG image entry
    ico_header = struct.pack("<HHH", 0, 1, 1)
    ico_entry = struct.pack("<BBBBHHII", w, h, 0, 0, 1, 32, len(png_bytes), 6 + 16)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(ico_header + ico_entry + png_bytes)


def build_html():
    html = INDEX_PATH.read_text(encoding="utf-8")

    def replace_css(match):
        href = match.group(1)
        css_path = (ROOT / href).resolve()
        if not css_path.exists():
            raise FileNotFoundError(f"找不到樣式檔：{css_path}")
        css_text = css_path.read_text(encoding="utf-8")
        return f"<style>\n/* === {href} === */\n{css_text}\n</style>"

    html = re.sub(r'<link\s+rel="stylesheet"\s+href="([^"]+)"\s*/?>', replace_css, html)

    def replace_js(match):
        src = match.group(1)
        js_path = (ROOT / src).resolve()
        if not js_path.exists():
            raise FileNotFoundError(f"找不到腳本檔：{js_path}")
        js_text = js_path.read_text(encoding="utf-8")
        js_text = js_text.replace("</script>", "<\\/script>")
        return f"<script>\n/* === {src} === */\n{js_text}\n</script>"

    html = re.sub(r'<script\s+src="([^"]+)"\s*></script>', replace_js, html)

    DIST_DIR.mkdir(parents=True, exist_ok=True)
    HTML_OUTPUT.write_text(html, encoding="utf-8")

    leftovers = re.findall(r'(?:href|src)="src/[^"]+"', html)
    if leftovers:
        raise RuntimeError(f"仍有未內嵌的檔案：{leftovers}")

    size_kb = HTML_OUTPUT.stat().st_size / 1024
    print(f"[OK] 成功打包單一獨立網頁檔：{HTML_OUTPUT} ({size_kb:.1f} KB)")


def build_exe():
    if not CSC_PATH.exists():
        print("[SKIP] 找不到 Windows .NET csc.exe，略過 .exe 編譯")
        return
    if not LAUNCHER_CS.exists():
        print("[SKIP] 找不到 desktop/Launcher.cs，略過 .exe 編譯")
        return

    generate_minimal_ico(ICON_PATH)

    cmd = [
        str(CSC_PATH),
        "/nologo",
        "/optimize+",
        "/target:winexe",
        f"/out:{EXE_OUTPUT}",
        f"/win32icon:{ICON_PATH}",
        f"/resource:{HTML_OUTPUT},jibuzhu.html",
        "/reference:System.Windows.Forms.dll",
        str(LAUNCHER_CS),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode != 0:
        raise RuntimeError(f"編譯記不註.exe 失敗：\n{res.stdout}\n{res.stderr}")

    size_kb = EXE_OUTPUT.stat().st_size / 1024
    print(f"[OK] 成功打包 Windows 桌面執行檔：{EXE_OUTPUT} ({size_kb:.1f} KB)")


def build():
    build_html()
    build_exe()


if __name__ == "__main__":
    build()
