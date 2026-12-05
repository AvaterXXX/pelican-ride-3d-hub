@echo off
cd /d "%~dp0"
echo 鹈鹕：黄金时刻
echo 在浏览器打开 http://127.0.0.1:8773
start "" "http://127.0.0.1:8773"
python serve.py
if errorlevel 1 py serve.py
