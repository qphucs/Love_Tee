@echo off
title LoveTee - Stop Services
cls

echo ========================================================
echo        DUNG DICH VU LOVE TEE (PORT 8080 VA 5173)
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

echo.
echo ========================================================
echo   DA TAT THANH CONG CAC TIEN TRINH TREN PORT 8080 VA 5173!
echo ========================================================
echo.
pause
