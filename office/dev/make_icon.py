"""Builds office/media/icon.png (128x128) from the pixel-art goldfish of icon.svg. No dependency.

python office/dev/make_icon.py
"""
from pathlib import Path
import re
import struct
import zlib

MEDIA = Path(__file__).resolve().parents[1] / "media"
GRID = 64          # pixel-art grid
SCALE = 2          # 64 x 2 = 128 px, the size VS Code expects for extension icons
ART = 3            # icon.svg pixels are drawn 3x3 (48 px), centred with an 8 px margin
OFFSET = 8
BACKGROUND = (0x3D, 0x4A, 0x6B)
OUTLINE = (0x2B, 0x22, 0x33)


def hex_color(value):
    value = value.lstrip("#")
    if len(value) == 3:
        value = "".join(c * 2 for c in value)
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def sprite():
    """Pixels of icon.svg (16x16 viewBox) scaled and centred on the grid."""
    svg = (MEDIA / "icon.svg").read_text(encoding="utf-8")
    pixels = {}
    for x, y, w, h, fill in re.findall(
        r'<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(#[0-9a-fA-F]+)"', svg
    ):
        for px in range(OFFSET + int(x) * ART, OFFSET + (int(x) + int(w)) * ART):
            for py in range(OFFSET + int(y) * ART, OFFSET + (int(y) + int(h)) * ART):
                pixels[(px, py)] = hex_color(fill)
    return pixels


def image():
    art = sprite()
    rows = []
    for y in range(GRID):
        row = []
        for x in range(GRID):
            corner = min(x, GRID - 1 - x) + min(y, GRID - 1 - y) < 6
            color = None if corner else BACKGROUND
            if (x, y) in art:
                color = art[(x, y)]
            elif color and any((x + dx, y + dy) in art for dx in (-2, -1, 0, 1, 2) for dy in (-2, -1, 0, 1, 2)):
                color = OUTLINE
            row.append(color)
        rows.append(row)
    return rows


def png(rows):
    raw = bytearray()
    for row in rows:
        line = bytearray([0])
        for color in row:
            line += bytes((*color, 255)) * SCALE if color else bytes((0, 0, 0, 0)) * SCALE
        raw += bytes(line) * SCALE
    size = GRID * SCALE

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b""))


if __name__ == "__main__":
    target = MEDIA / "icon.png"
    target.write_bytes(png(image()))
    print(f"{target} ({target.stat().st_size} bytes)")
