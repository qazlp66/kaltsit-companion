from __future__ import annotations

import math
from pathlib import Path

import cv2
from PIL import Image, ImageDraw, ImageFont

VIDEO = Path(r"D:\ai\kaltsit-companion\temp\live2d-tutorial\BV1vg4y1W7JC-360p.mp4")
OUT_DIR = VIDEO.parent / "p1-contact-sheets"
INTERVAL = 150
TILE_WIDTH = 480
COLS = 4
PER_SHEET = 24

OUT_DIR.mkdir(parents=True, exist_ok=True)
cap = cv2.VideoCapture(str(VIDEO))
fps = cap.get(cv2.CAP_PROP_FPS)
frames = cap.get(cv2.CAP_PROP_FRAME_COUNT)
duration = frames / fps
print(f"fps={fps:.3f} frames={frames:.0f} duration={duration:.3f}")

def stamp(sec: int) -> str:
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{h:02d}:{m:02d}:{s:02d}"

items: list[tuple[int, Image.Image]] = []
for sec in range(0, int(duration) + 1, INTERVAL):
    cap.set(cv2.CAP_PROP_POS_MSEC, sec * 1000)
    ok, frame = cap.read()
    if not ok:
        continue
    frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    image = Image.fromarray(frame)
    height = int(image.height * TILE_WIDTH / image.width)
    image = image.resize((TILE_WIDTH, height), Image.Resampling.LANCZOS)
    tile = Image.new("RGB", (TILE_WIDTH, height + 34), "white")
    tile.paste(image, (0, 34))
    ImageDraw.Draw(tile).text((8, 8), stamp(sec), fill="black")
    items.append((sec, tile))
cap.release()

for start in range(0, len(items), PER_SHEET):
    batch = items[start:start + PER_SHEET]
    rows = math.ceil(len(batch) / COLS)
    tw, th = batch[0][1].size
    sheet = Image.new("RGB", (COLS * tw, rows * th), (220, 220, 220))
    for i, (_, tile) in enumerate(batch):
        sheet.paste(tile, ((i % COLS) * tw, (i // COLS) * th))
    first, last = stamp(batch[0][0]), stamp(batch[-1][0])
    out = OUT_DIR / f"p1-{start // PER_SHEET + 1:02d}-{first.replace(':','')}-{last.replace(':','')}.jpg"
    sheet.save(out, quality=92)
    print(out)
print(f"DONE samples={len(items)} sheets={math.ceil(len(items)/PER_SHEET)}")
