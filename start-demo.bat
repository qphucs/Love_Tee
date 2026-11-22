@echo off
title LoveTee Demo Launcher
cls

echo ========================================================
echo        KHOI DONG MOI TRUONG DEMO LOVE TEE (NGROK)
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

REM 2. Kiem tra ngrok
where ngrok >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Khong tim thay lenh 'ngrok' trong he thong PATH.
    echo Vui long cai dat ngrok ^(winget install ngrok.ngrok^) roi mo lai cua so nay.
    echo.
    pause
    exit /b 1
)

REM 3. Khoa ngau nhien cho moi lan demo: backend mo ra internet qua ngrok nen KHONG duoc dung khoa dev mac dinh
REM    trong application-dev.yml (ai doc repo cung tu ky duoc token admin / webhook nap tien).
REM    Doi khoa = moi phien dang nhap cu het han, nguoi dung dang nhap lai.
set "JWT_SECRET="
set "PAYMENT_DEMO_WEBHOOK_SECRET="
for /f "usebackq delims=" %%k in (`powershell -NoProfile -Command "[guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')"`) do set "JWT_SECRET=%%k"
for /f "usebackq delims=" %%k in (`powershell -NoProfile -Command "[guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')"`) do set "PAYMENT_DEMO_WEBHOOK_SECRET=%%k"
if not defined JWT_SECRET (
    echo [ERROR] Khong tao duoc khoa ngau nhien ^(can PowerShell^). Dung lai de khong mo backend voi khoa dev.
    pause
    exit /b 1
)
if not defined PAYMENT_DEMO_WEBHOOK_SECRET (
    echo [ERROR] Khong tao duoc khoa ngau nhien ^(can PowerShell^). Dung lai de khong mo backend voi khoa dev.
    pause
    exit /b 1
)

REM 4. Khoi dong Backend trong cua so rieng (ke thua cac bien moi truong o tren), cho phep Vercel goi API
set "LOVETEE_CORS_ALLOWED_ORIGINS=https://lovetee.vercel.app,http://localhost:5173,http://localhost:3000"
REM    Moi nguoi vao qua ngrok deu co cung dia chi 127.0.0.1: tin dia chi ngrok ghi vao X-Forwarded-For de gioi han
REM    dang nhap sai tinh rieng tung nguoi (khong thi 20 lan sai cua ca lop chan tat ca moi nguoi).
set "LOVETEE_TRUST_FORWARDED_FOR=true"
echo [1/2] Dang khoi dong Backend (Port 8080) cho phep https://lovetee.vercel.app ...
start "LoveTee Demo - Backend (Port 8080)" cmd /k "cd /d "%ROOT_DIR%backend" && echo [BACKEND DANG CHAY...] && mvn spring-boot:run"

REM 5. Mo cong 8080 ra ngoai bang ngrok, trong cua so rieng
echo [2/2] Dang mo duong ham ngrok toi port 8080...
start "LoveTee Demo - ngrok (Port 8080)" cmd /k "ngrok http 8080"

echo.
echo Cho khoang 10 giay de backend va ngrok khoi dong...
timeout /t 10 /nobreak >nul

REM 6. Doc dia chi https cong khai tu API noi bo cua ngrok
set "NGROK_URL="
for /f "usebackq delims=" %%u in (`powershell -NoProfile -Command "try { (Invoke-RestMethod -Uri http://127.0.0.1:4040/api/tunnels).tunnels | Where-Object { $_.public_url -like 'https://*' } | Select-Object -First 1 -ExpandProperty public_url } catch { }"`) do set "NGROK_URL=%%u"

echo.
echo ========================================================
if defined NGROK_URL (
    echo   DIA CHI NGROK CONG KHAI:
    echo   %NGROK_URL%
    echo.
    echo   VITE_API_BASE_URL tren Vercel phai la:
    echo   %NGROK_URL%/api/v1
) else (
    echo   [CANH BAO] Khong doc duoc dia chi ngrok tu dong.
    echo   Hay mo http://127.0.0.1:4040 trong trinh duyet de xem dia chi https.
)
echo.
echo   Viec can lam:
echo   1. Mo https://lovetee.vercel.app
echo   2. Neu trang ngrok hien canh bao, bam "Visit Site" roi tai lai trang.
echo   3. Kiem tra VITE_API_BASE_URL tren Vercel co dung dia chi ngrok tren khong.
echo      Neu sai, sua lai va Redeploy.
echo.
echo   LUU Y BAO MAT (backend dang mo ra internet):
echo   - Tai khoan mau trong README dung mat khau 123456: doi mat khau admin truoc khi gui link.
echo   - Khach nao cung dung duoc "Gia lap da chuyen khoan" de nap tien ao vao vi (tinh nang demo).
echo   - Chay stop-demo.bat ngay khi demo xong.
echo ========================================================
echo.
pause
