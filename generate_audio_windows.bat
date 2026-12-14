@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================================
echo   Академія 3D-Друку — Генератор української озвучки (усі фрази курсу)
echo ============================================================
echo.
python --version >nul 2>&1
if errorlevel 1 (
  echo [!] Python не знайдено. Встановіть Python з https://www.python.org/downloads/
  echo     (під час встановлення поставте галочку "Add Python to PATH")
  pause
  exit /b 1
)
echo [1/2] Встановлюю edge-tts (потрібно лише 1 раз)...
python -m pip install --quiet --upgrade edge-tts
echo.
echo [2/2] Генерую українські MP3-файли голосом Ostap (приблизно 20-30 секунд)...
python generate_uk_audio.py --voice ostap
echo.
echo ============================================================
echo   ГОТОВО! Перетягніть папку "public" на https://app.netlify.com/drop
echo ============================================================
explorer "%~dp0"
pause
