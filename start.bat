@echo off
title LoveTee - Chay test SePay (Backend + Frontend + ngrok)
cls

set "ROOT_DIR=%~dp0"
set "NGROK_DOMAIN=length-majesty-facsimile.ngrok-free.dev"

echo ========================================================
echo    LOVE TEE - TEST NAP TIEN SEPAY
echo ========================================================
echo.
echo   1. Chay backend + frontend + ngrok
echo   2. Tat backend + frontend + ngrok
echo.
set "CHOICE="
set /p "CHOICE=Chon 1 hoac 2 (Enter = 1): "
if "%CHOICE%"=="2" goto STOP

:START
where mvn >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Khong tim thay lenh mvn. Kiem tra Maven trong PATH.
    pause
    exit /b 1
)
where npm >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Khong tim thay lenh npm. Kiem tra Node.js trong PATH.
    pause
    exit /b 1
)
where ngrok >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Khong tim thay lenh ngrok. Kiem tra ngrok trong PATH.
    pause
    exit /b 1
)

REM Key SePay: hoi moi lan chay, khong luu vao file.
REM Key lay tu bien moi truong Windows (da luu bang setx). Chua co thi hoi.
if not defined SEPAY_API_KEY (
    set /p "SEPAY_API_KEY=Nhap SEPAY_API_KEY (Enter de bo qua, webhook SePay se bi tu choi): "
)
if not defined SEPAY_ACCOUNT_NUMBER set "SEPAY_ACCOUNT_NUMBER=0399182294"
echo.
echo Tai khoan nhan tien SePay: %SEPAY_ACCOUNT_NUMBER%
if defined MAIL_APP_PASSWORD (echo Mail thiep cam on: BAT) else (echo Mail thiep cam on: TAT - chua dat MAIL_USERNAME / MAIL_APP_PASSWORD)
if defined GOOGLE_CLIENT_ID (echo Dang nhap Google: BAT) else (echo Dang nhap Google: TAT - chua dat GOOGLE_CLIENT_ID)

if not exist "%ROOT_DIR%frontend\node_modules" (
    echo [INFO] Chua co node_modules, dang chay npm install...
    cd /d "%ROOT_DIR%frontend"
    call npm install
    if %ERRORLEVEL% neq 0 (
        echo [ERROR] npm install that bai.
        pause
        exit /b 1
    )
)

echo [1/3] Mo Backend (port 8080)...
start "LoveTee - Backend 8080" cmd /k "cd /d "%ROOT_DIR%backend" && mvn spring-boot:run"

echo [2/3] Mo Frontend (port 5173)...
start "LoveTee - Frontend 5173" cmd /k "cd /d "%ROOT_DIR%frontend" && npm run dev"

echo [3/3] Mo ngrok (https://%NGROK_DOMAIN%)...
start "LoveTee - ngrok 8080" cmd /k "ngrok http --url=%NGROK_DOMAIN% 8080"

echo.
echo ========================================================
echo   DA MO 3 CUA SO: BACKEND, FRONTEND, NGROK
echo.
echo   Web (khach)   : http://localhost:5173
echo   Webhook SePay : https://%NGROK_DOMAIN%/api/v1/payments/webhook/sepay
echo   Kiem tra ngrok: http://127.0.0.1:4040
echo.
echo   Doi backend hien "Started LoveTeeApplication" roi moi nap tien.
echo   Test xong: chay lai file nay, chon 2 de tat.
echo ========================================================
echo.
pause
exit /b 0

:STOP
echo Dang tat backend, frontend va ngrok cua LoveTee...
taskkill /FI "WINDOWTITLE eq LoveTee - Backend*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq LoveTee - Frontend*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq LoveTee - ngrok*" /T /F >nul 2>&1
taskkill /IM ngrok.exe /F >nul 2>&1
echo.
echo Da tat xong.
echo.
pause
exit /b 0
