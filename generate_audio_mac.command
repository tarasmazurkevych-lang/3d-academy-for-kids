#!/bin/bash
set -e
cd "$(dirname "$0")"
echo "============================================================"
echo "  Академія 3D-Друку — Генератор української озвучки (усі фрази курсу)"
echo "============================================================"
echo ""
if [ ! -d ".venv" ]; then
  echo "[1/2] Створюю локальне середовище Python і встановлюю edge-tts..."
  python3 -m venv .venv
  .venv/bin/pip install --quiet --upgrade edge-tts
else
  echo "[1/2] Середовище готове!"
fi
echo ""
echo "[2/2] Генерую українські MP3-файли голосом Ostap (~25 секунд)..."
.venv/bin/python generate_uk_audio.py --voice ostap
echo ""
echo "🎉 ГОТОВО! Відкриваю папку у Finder — перетягніть папку 'public' на https://app.netlify.com/drop"
open . 2>/dev/null || true
