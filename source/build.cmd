@echo off
cd /d "%~dp0"
".\node_modules\@esbuild\win32-x64\esbuild.exe" src/main.js --bundle --minify --format=iife --target=es2020 --outfile=dist/bundle.js --legal-comments=none
if errorlevel 1 exit /b 1
node inline.mjs
