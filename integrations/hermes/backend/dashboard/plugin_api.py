"""Read-only bridge descriptor endpoint for the Kaltsit desktop adapter."""

from __future__ import annotations

import json
import os
from pathlib import Path

from fastapi import APIRouter

router = APIRouter()


def _descriptor_path() -> Path:
    base = os.environ.get("LOCALAPPDATA")
    if not base:
        return Path.home() / "AppData" / "Local" / "KaltsitCompanion" / "bridge.json"
    return Path(base) / "KaltsitCompanion" / "bridge.json"


@router.get("/bridge-info")
async def bridge_info():
    path = _descriptor_path()
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if data.get("protocol") != 1 or data.get("host") != "127.0.0.1":
            return {"running": False}
        port = int(data.get("port", 0))
        token = str(data.get("token", ""))
        if not 1 <= port <= 65535 or len(token) < 32:
            return {"running": False}
        return {"running": True, "protocol": 1, "host": "127.0.0.1", "port": port, "token": token}
    except (OSError, ValueError, TypeError, json.JSONDecodeError):
        return {"running": False}
