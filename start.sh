#!/usr/bin/env bash

# Lấy đường dẫn thư mục gốc của project
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "============================================="
echo "   🚀 KHỞI ĐỘNG DỰ ÁN LOVE TEE (FULLSTACK)   "
echo "============================================="

# Kiểm tra công cụ cần thiết
if ! command -v mvn &> /dev/null; then
    echo "❌ Lỗi: Maven (mvn) chưa được cài đặt hoặc chưa thêm vào PATH!"
    exit 1
fi

if ! command -v npm &> /dev/null; then
    echo "❌ Lỗi: Node.js/npm chưa được cài đặt hoặc chưa thêm vào PATH!"
    exit 1
fi

# Hàm dọn dẹp tiến trình khi nhấn Ctrl+C
cleanup() {
    echo ""
    echo "🛑 Đang dừng Frontend và Backend..."
    kill "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null
    wait "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null
    echo "✅ Đã tắt tất cả tiến trình thành công."
    exit 0
}

# Bắt tín hiệu ngắt (Ctrl+C hoặc kill)
trap cleanup SIGINT SIGTERM EXIT

# 1. Khởi động Backend (Spring Boot)
echo "☕ [1/2] Đang khởi động Backend (Spring Boot)..."
cd "$ROOT_DIR/backend"
mvn spring-boot:run &
BACKEND_PID=$!
echo "-> Backend đang chạy ở background (PID: $BACKEND_PID)"

# 2. Khởi động Frontend (Vite React)
echo "⚛️ [2/2] Đang khởi động Frontend (Vite)..."
cd "$ROOT_DIR/frontend"

# Cài đặt node_modules nếu chưa có
if [ ! -d "node_modules" ]; then
    echo "📦 node_modules chưa tồn tại, đang chạy npm install..."
    npm install
fi

npm run dev &
FRONTEND_PID=$!
echo "-> Frontend đang chạy ở background (PID: $FRONTEND_PID)"

echo "============================================="
echo "  🎉 Cả 2 service đang chạy! Bấm Ctrl+C để dừng."
echo "============================================="

# Chờ các tiến trình kết thúc
wait
