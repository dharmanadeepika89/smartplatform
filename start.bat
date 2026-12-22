@echo off
title PathFinder Launcher

if not exist "%~dp0frontend\node_modules\vite\package.json" (
  echo Installing frontend dependencies...
  pushd "%~dp0frontend"
  call npm.cmd install
  popd
)

if not exist "%~dp0backend-flask-legacy\requirements.txt" (
  echo Flask backend files were not found.
  pause
  exit /b 1
)

echo Starting PathFinder Flask API on http://127.0.0.1:5000...
start "PathFinder - Flask API" /D "%~dp0backend-flask-legacy" cmd /k python app.py

timeout /t 2 /nobreak >nul

echo Starting PathFinder Frontend on http://127.0.0.1:5173...
start "PathFinder - Frontend (Vite)" /D "%~dp0frontend" cmd /k npm.cmd run dev -- --host 127.0.0.1 --port 5173

timeout /t 3 /nobreak >nul
start http://127.0.0.1:5173

echo.
echo PathFinder is running!
echo   Frontend: http://127.0.0.1:5173
echo   API:      http://127.0.0.1:5000/api/health
echo.
pause

