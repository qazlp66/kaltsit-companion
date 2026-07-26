#!/usr/bin/env python
"""Decode browser microphone audio and transcribe it with Faster-Whisper."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


def emit(payload: dict, exit_code: int = 0) -> None:
    print(json.dumps(payload, ensure_ascii=True), flush=True)
    raise SystemExit(exit_code)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--probe", action="store_true")
    parser.add_argument("--audio")
    parser.add_argument("--model-dir", default="models/faster-whisper")
    parser.add_argument("--model", default="base")
    parser.add_argument("--language", default="zh")
    parser.add_argument("--initial-prompt", default="")
    args = parser.parse_args()

    try:
        import av  # noqa: F401
        from faster_whisper import WhisperModel
    except Exception as exc:
        emit({"ok": False, "error": f"missing audio runtime: {exc}"}, 2)

    local_model = Path(args.model_dir) / args.model
    model_path = str(local_model.resolve()) if (local_model / "config.json").is_file() else args.model

    if args.probe:
        emit({"ok": True, "faster_whisper": True, "av": True, "model_path": model_path})

    if not args.audio:
        emit({"ok": False, "error": "--audio is required"}, 2)
    audio_path = Path(args.audio)
    if not audio_path.is_file() or audio_path.stat().st_size == 0:
        emit({"ok": False, "error": "audio file is empty or missing"}, 2)

    try:
        Path(args.model_dir).mkdir(parents=True, exist_ok=True)
        model = WhisperModel(
            model_path,
            device="cpu",
            compute_type="int8",
            download_root=args.model_dir,
        )
        segments, info = model.transcribe(
            str(audio_path),
            language=args.language or None,
            beam_size=5,
            vad_filter=False,
            condition_on_previous_text=False,
            initial_prompt=args.initial_prompt or None,
            temperature=0,
            no_speech_threshold=0.6,
            log_prob_threshold=-1.0,
        )
        text = "".join(segment.text for segment in segments).strip()
        emit(
            {
                "ok": True,
                "text": text,
                "language": getattr(info, "language", args.language),
                "duration": getattr(info, "duration", 0),
            }
        )
    except Exception as exc:
        emit({"ok": False, "error": str(exc)}, 1)


if __name__ == "__main__":
    main()
