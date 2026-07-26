#!/usr/bin/env python
"""Persistent Faster-Whisper JSON-lines worker for low-latency desktop voice turns."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


def emit(payload: dict) -> None:
    # Keep the JSON-lines transport ASCII-only. Windows pipes may split a UTF-8
    # multibyte character across Node data events; escaped Unicode avoids mojibake.
    print(json.dumps(payload, ensure_ascii=True), flush=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model-dir", default="models/faster-whisper")
    parser.add_argument("--model", default="base")
    args = parser.parse_args()

    try:
        from faster_whisper import WhisperModel
        model_dir = Path(args.model_dir)
        model_dir.mkdir(parents=True, exist_ok=True)
        local_model = model_dir / args.model
        model_path = str(local_model.resolve()) if (local_model / "config.json").is_file() else args.model
        model = WhisperModel(model_path, device="cpu", compute_type="int8", download_root=str(model_dir))
        emit({"type": "ready", "ok": True, "model": args.model})
    except Exception as exc:
        emit({"type": "ready", "ok": False, "error": str(exc)})
        return

    for raw in sys.stdin:
        try:
            request = json.loads(raw)
            request_id = str(request.get("id", ""))
            audio = Path(str(request.get("audio", "")))
            if not request_id or not audio.is_file() or audio.stat().st_size == 0:
                raise ValueError("audio file is empty or missing")
            segments, info = model.transcribe(
                str(audio),
                language=request.get("language") or "zh",
                beam_size=5,
                vad_filter=False,
                condition_on_previous_text=False,
                initial_prompt=request.get("initial_prompt") or None,
                temperature=0,
                no_speech_threshold=0.6,
                log_prob_threshold=-1.0,
            )
            text = "".join(segment.text for segment in segments).strip()
            emit({
                "id": request_id,
                "ok": True,
                "text": text,
                "language": getattr(info, "language", request.get("language") or "zh"),
                "duration": getattr(info, "duration", 0),
            })
        except Exception as exc:
            emit({"id": str(locals().get("request_id", "")), "ok": False, "error": str(exc)})


if __name__ == "__main__":
    main()
