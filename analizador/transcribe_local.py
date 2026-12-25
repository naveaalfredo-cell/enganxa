"""Transcribe a video locally with faster-whisper (GPU), in ElevenLabs Scribe format.

Drop-in replacement for video-use's helpers/transcribe.py: same arguments, same
output path (<edit_dir>/transcripts/<video_stem>.json) and the same JSON shape
({"language_code", "text", "words": [{text, start, end, type, speaker_id}]}), so
pack_transcripts.py, timeline_view.py and render.py read it unchanged.

No diarization: every word gets speaker_id "speaker_0".

Usage (with the video-env Python):
    python transcribe_local.py <video_path>
    python transcribe_local.py <video_path> --edit-dir /custom/edit --language es
    python transcribe_local.py <video_path> --audio-track 1 --model large-v3
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path


def add_cuda_dlls() -> None:
    """The nvidia-* wheels ship cuBLAS/cuDNN DLLs that Windows won't find on its own."""
    import site

    for sp in site.getsitepackages():
        nvidia = Path(sp) / "nvidia"
        if not nvidia.is_dir():
            continue
        for bin_dir in nvidia.glob("*/bin"):
            os.add_dll_directory(str(bin_dir))
            os.environ["PATH"] = str(bin_dir) + os.pathsep + os.environ["PATH"]


def extract_audio(video: Path, dest: Path, audio_track: int) -> None:
    cmd = [
        "ffmpeg", "-y", "-i", str(video),
        "-map", f"0:a:{audio_track}",
        "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le",
        str(dest),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def read_wav(path: Path):
    """16 kHz mono PCM -> float32 array. Bypasses faster-whisper's PyAV decoder,
    whose keyword arguments drift between PyAV releases."""
    import wave

    import numpy as np

    with wave.open(str(path), "rb") as w:
        pcm = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
    return pcm.astype(np.float32) / 32768.0


def load_model(name: str):
    from faster_whisper import WhisperModel

    try:
        return WhisperModel(name, device="cuda", compute_type="int8_float16"), "cuda"
    except Exception as e:  # no GPU, driver or DLL problem: still works, just slower
        print(f"  GPU unavailable ({e}); using CPU", flush=True)
        return WhisperModel(name, device="cpu", compute_type="int8"), "cpu"


def to_scribe(segments, info) -> dict:
    words: list[dict] = []
    for seg in segments:
        for w in seg.words or []:
            text = w.word.strip()
            if not text:
                continue
            if words:
                prev_end = words[-1]["end"]
                words.append({"text": " ", "start": prev_end, "end": max(prev_end, w.start),
                              "type": "spacing", "speaker_id": "speaker_0"})
            words.append({"text": text, "start": round(w.start, 3), "end": round(w.end, 3),
                          "type": "word", "speaker_id": "speaker_0",
                          "logprob": round(w.probability, 4)})
    return {
        "language_code": info.language,
        "language_probability": round(info.language_probability, 4),
        "text": "".join(w["text"] for w in words),
        "words": words,
        "engine": "faster-whisper",
    }


def main() -> None:
    ap = argparse.ArgumentParser(description="Transcribe a video locally with faster-whisper")
    ap.add_argument("video", type=Path)
    ap.add_argument("--edit-dir", type=Path, default=None,
                    help="Edit output directory (default: <video_parent>/edit)")
    ap.add_argument("--language", default=None, help="ISO code, e.g. 'es'. Omit to auto-detect.")
    ap.add_argument("--audio-track", type=int, default=0, help="Zero-based audio track")
    ap.add_argument("--model", default="large-v3-turbo")
    ap.add_argument("--num-speakers", type=int, default=None,
                    help="Accepted for compatibility; local mode does not diarize")
    args = ap.parse_args()

    video = args.video.resolve()
    if not video.exists():
        sys.exit(f"video not found: {video}")

    edit_dir = (args.edit_dir or (video.parent / "edit")).resolve()
    suffix = "" if args.audio_track == 0 else f".track{args.audio_track}"
    out_path = edit_dir / "transcripts" / f"{video.stem}{suffix}.json"
    if out_path.exists():
        print(f"cached: {out_path.name}")
        return
    out_path.parent.mkdir(parents=True, exist_ok=True)

    add_cuda_dlls()
    t0 = time.time()
    with tempfile.TemporaryDirectory() as tmp:
        audio = Path(tmp) / f"{video.stem}.wav"
        print(f"  extracting audio from {video.name}", flush=True)
        extract_audio(video, audio, args.audio_track)

        model, device = load_model(args.model)
        print(f"  transcribing on {device} with {args.model}", flush=True)
        segments, info = model.transcribe(
            read_wav(audio), language=args.language, word_timestamps=True,
            vad_filter=True, beam_size=5,
        )
        payload = to_scribe(segments, info)

    # ASCII-escaped like Scribe's output: video-use reads it with the locale codec, which
    # on Windows is cp1252 and would garble ñ and accents if the file held raw UTF-8.
    out_path.write_text(json.dumps(payload, indent=2))
    n = sum(1 for w in payload["words"] if w["type"] == "word")
    print(f"  saved: {out_path} ({n} words, {payload['language_code']}) in {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
