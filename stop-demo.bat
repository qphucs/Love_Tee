@echo off
title LoveTee - Stop Demo Services
cls

echo ========================================================
echo        DUNG MOI TRUONG DEMO LOVE TEE (PORT 8080, 5173, NGROK)
echo ========================================================
echo.

REM Chi tat tien trinh cua demo: java.exe (backend) tren 8080, node.exe (Vite) tren 5173.
REM Ung dung khac dang dung cac cong nay duoc giu nguyen.
call :stop_port 8080 java.exe Backend
call :stop_port 5173 node.exe Frontend

echo Dang tat ngrok...
taskkill /F /IM ngrok.exe >nul 2>&1

echo.
echo ========================================================
echo   DA TAT BACKEND, FRONTEND VA NGROK CUA DEMO!
echo ========================================================
echo.
pause
exit /b 0

REM %1 = cong, %2 = ten tien trinh duoc phep tat, %3 = ten hien thi
:stop_port
echo Dang tim tien trinh %2 chiem Port %1 (%3)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr /R /C:":%1 .*LISTENING"') do (
    tasklist /FI "PID eq %%a" /NH 2>nul | findstr /I /B "%2" >nul
    if not errorlevel 1 (
        echo Tat PID: %%a
        taskkill /F /PID %%a >nul 2>&1
    ) else (
        echo Bo qua PID %%a: khong phai %2 cua demo.
    )
)
exit /b 0
