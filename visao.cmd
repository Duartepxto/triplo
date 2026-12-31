@echo off
rem Abre a janela com a camara e o que o modelo reconhece.
cd /d "%~dp0"
if not exist node_modules call npm install
call npm run visao
if errorlevel 1 pause
