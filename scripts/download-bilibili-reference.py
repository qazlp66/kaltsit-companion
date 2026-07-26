from __future__ import annotations

import json
import urllib.request
from pathlib import Path

BVID = "BV1vg4y1W7JC"
CID = "1067441078"
REFERER = f"https://www.bilibili.com/video/{BVID}/"
OUT = Path(r"D:\ai\kaltsit-companion\temp\live2d-tutorial\BV1vg4y1W7JC-360p.mp4")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36"

api = f"https://api.bilibili.com/x/player/playurl?bvid={BVID}&cid={CID}&qn=16&fnval=0"
req = urllib.request.Request(api, headers={"User-Agent": UA, "Referer": REFERER})
with urllib.request.urlopen(req, timeout=30) as response:
    payload = json.load(response)
url = payload["data"]["durl"][0]["url"]
expected = int(payload["data"]["durl"][0].get("size") or 0)

OUT.parent.mkdir(parents=True, exist_ok=True)
request = urllib.request.Request(url, headers={"User-Agent": UA, "Referer": REFERER})
with urllib.request.urlopen(request, timeout=60) as response, OUT.open("wb") as target:
    downloaded = 0
    while True:
        chunk = response.read(1024 * 1024)
        if not chunk:
            break
        target.write(chunk)
        downloaded += len(chunk)
        if downloaded % (25 * 1024 * 1024) < len(chunk):
            print(f"downloaded={downloaded}/{expected}", flush=True)

print(f"DONE path={OUT} bytes={OUT.stat().st_size} expected={expected}", flush=True)
