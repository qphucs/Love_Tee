@echo off
title LoveTee - Stop Demo Services
cls

echo ========================================================
echo        DUNG MOI TRUONG DEMO LOVE TEE (PORT 8080, 5173, NGROK)
echo ========================================================
echo.

echo Dang tim va tat tien trinh chiem Port 8080 (Backend)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8080 ^| findstr LISTENING') do (
    echo Tat PID: %%a
    taskkill /F /PID %%a >nul 2>&1
)

echo Dang tim va tat tien trinh chiem Port 5173 (Frontend)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5173 ^| findstr LISTENING') do (
    echo Tat PID: %%a
    taskkill /F /PID %%a >nul 2>&1
)

echo Dang tat ngrok...
taskkill /F /IM ngrok.exe >nul 2>&1

echo.
echo ========================================================
echo   DA TAT CAC TIEN TRINH PORT 8080, 5173 VA NGROK!
echo ========================================================
echo.
pause
