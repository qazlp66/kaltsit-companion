"""Read-only descriptors for all running Kaltsit Companion profiles."""
from __future__ import annotations

import json
import os
from pathlib import Path

from fastapi import APIRouter

router = APIRouter()


def _descriptor_dir() -> Path:
    base = os.environ.get("LOCALAPPDATA")
    if not base:
        return Path.home() / "AppData" / "Local" / "KaltsitCompanion"
    return Path(base) / "KaltsitCompanion"


def _validated(path: Path):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if data.get("protocol") != 1 or data.get("host") != "127.0.0.1":
            return None
        port = int(data.get("port", 0))
        token = str(data.get("token", ""))
        if not 1 <= port <= 65535 or len(token) < 32:
            return None
        return {
            "id": path.stem,
            "protocol": 1,
            "host": "127.0.0.1",
            "port": port,
            "token": token,
        }
    except (OSError, ValueError, TypeError, json.JSONDecodeError):
        return None


@router.get("/bridge-info")
async def bridge_info():
    directory = _descriptor_dir()
    descriptors = []
    try:
        for path in sorted(directory.glob("bridge*.json"))[:16]:
            descriptor = _validated(path)
            if descriptor:
                descriptors.append(descriptor)
    except OSError:
        pass
    return {"running": bool(descriptors), "protocol": 1, "descriptors": descriptors}
