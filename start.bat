@echo off
title LoveTee Launcher
cls

echo ========================================================
echo        KHOI DONG DU AN LOVE TEE (FULLSTACK)
echo ========================================================
echo.

set "ROOT_DIR=%~dp0"

REM 1. Kiem tra Maven
where mvn >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Khong tim thay lenh 'mvn' trong he thong PATH.
    echo Vui long cai dat Maven hoac them Maven vao Environment Variables.
    echo.
    pause
    exit /b 1
)

REM 2. Kiem tra NPM
where npm >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Khong tim thay lenh 'npm' trong he thong PATH.
    echo Vui long cai dat Node.js hoac them Node.js vao Environment Variables.
    echo.
    pause
    exit /b 1
)

REM 3. Kiem tra node_modules cua Frontend
if not exist "%ROOT_DIR%frontend\node_modules" (
    echo [INFO] Thu muc node_modules chua ton tai. Dang chay npm install...
    cd /d "%ROOT_DIR%frontend"
    call npm install
    if %ERRORLEVEL% neq 0 (
        echo [ERROR] Cai dat thu vien that bai.
        pause
        exit /b 1
    )
    echo [INFO] Da cai dat xong thu vien!
    echo.
)

REM 4. Khoi dong Backend trong cua so rieng
echo [1/2] Dang khoi dong Backend (Spring Boot - Port 8080)...
start "LoveTee - Backend (Port 8080)" cmd /k "cd /d "%ROOT_DIR%backend" && echo [BACKEND DANG CHAY...] && mvn spring-boot:run"

REM 5. Khoi dong Frontend trong cua so rieng
echo [2/2] Dang khoi dong Frontend (React Vite - Port 5173)...
start "LoveTee - Frontend (Port 5173)" cmd /k "cd /d "%ROOT_DIR%frontend" && echo [FRONTEND DANG CHAY...] && npm run dev"

echo.
echo ========================================================
echo   CA 2 DICH VU DA DUOC MO O 2 CUA SO RIENG BIET!
echo.
echo   - Frontend : http://localhost:5173
echo   - Backend  : http://localhost:8080
echo ========================================================
echo.
echo Nhan phim bat ky de dong cua so launcher nay.
echo (Backend va Frontend van se tiep tuc chay o 2 cua so moi).
echo.
pause
