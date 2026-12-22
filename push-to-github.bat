@echo off
cd /d "%~dp0"
title Push PathFinder to GitHub

echo ========================================
echo  Pushing PathFinder to GitHub...
echo ========================================
echo.

git config user.name "dharmanadeepika89"
git config user.email "deepikadharmana89@gmail.com"

echo [1/4] Staging files...
git add -A

echo [2/4] Committing changes...
git commit -m "PathFinder: React frontend, Node.js + Express backend, Firebase config"

echo [3/4] Setting main branch...
git branch -M main

echo [4/4] Pushing to origin main...
git push -u origin main

if errorlevel 1 (
  echo.
  echo Push failed. Trying rebase with remote main...
  git pull origin main --allow-unrelated-histories --rebase
  git push -u origin main
)

echo.
echo Done! Check: https://github.com/dharmanadeepika89/smartplatform
pause
