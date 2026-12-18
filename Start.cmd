@echo off
cd /d "%~dp0"
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:5050/"
if exist runtime\python.exe (
  runtime\python.exe -B app.py
) else (
  python app.py
)
pause
