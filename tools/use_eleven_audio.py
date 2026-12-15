#!/usr/bin/env python3
"""Copies pre-generated ElevenLabs clips (audio_eleven/, voice Anton, model v3) into public/audio/.
A clip is used only if its source text is unchanged (audio_eleven/source.json: key -> sha1 of the
original text from generate_uk_audio.py / audio_phrases.json). Changed or new texts fall back to
edge-tts in the next workflow step, so the site never ships a stale recording."""
import hashlib, json, shutil, sys
from pathlib import Path
base = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(base))
from generate_uk_audio import load_all_clips
src_dir = base / "audio_eleven"; out = base / "public" / "audio"; out.mkdir(parents=True, exist_ok=True)
if not (src_dir / "source.json").exists():
    print("no audio_eleven/source.json — using edge-tts only"); sys.exit(0)
src = json.loads((src_dir / "source.json").read_text(encoding="utf-8"))
used = stale = 0
for key, text in load_all_clips().items():
    mp3 = src_dir / f"{key}.mp3"
    if not mp3.exists():
        continue
    if src.get(key) == hashlib.sha1(text.encode()).hexdigest():
        shutil.copyfile(mp3, out / f"{key}.mp3"); used += 1
    else:
        stale += 1
print(f"ElevenLabs clips used: {used}, text changed (edge-tts fallback): {stale}")
