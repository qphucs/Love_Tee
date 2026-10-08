# LoveTee

LoveTee la website ban ao cap doi, custom ao va Love Day reward, kem khu ban hang tai quay cho nhan vien cua hang.

## Tech stack

- Frontend: React + Vite
- Backend: Spring Boot Java 21
- Database: SQL Server

## Project structure

- frontend: giao dien khach hang (/), khu nhan vien (/staff) va quan tri (/admin)
- backend: REST API Spring Boot
- database: SQL Server script, migrations va DBML ERD
- docs: API contract va tai lieu lam viec nhom

## Vai tro va ma tran quyen

He thong co dung 3 vai tro (`accounts.role`): `customer`, `staff`, `admin`.
Backend la lop chan that (SecurityConfig + kiem tra pham vi cua hang trong service); frontend chi dieu huong cho dung.

| Chức năng | customer | staff | admin |
|---|---|---|---|
| Giao diện mua sắm (trang chủ, giỏ, Love Day…) | có | KHÔNG (tự chuyển về /staff/pos) | giữ như hiện tại |
| Bán hàng tại quầy (POS), mở/đóng ca | không | có (cửa hàng của mình) | có |
| Hoá đơn | đơn của mình | xem + xử lý đơn online, hoá đơn POS của cửa hàng mình; không hoàn tiền | toàn quyền, kể cả hoàn tiền |
| Kho hàng | không | xem + nhập/điều chỉnh tại cửa hàng mình | toàn quyền |
| Khách hàng | không | tìm, xem, tạo mới, sửa tên/SĐT | toàn quyền, kể cả khoá |
| Sản phẩm, danh mục, giá | không | chỉ xem (qua POS và kho) | có |
| Voucher, Love Milestone, Custom, nhân viên, cài đặt, tổng quan | không | KHÔNG | có |

- API: `/api/v1/admin/**` chỉ ADMIN; `/api/v1/pos/**`, `/api/v1/staff/**` cho STAFF và ADMIN; cart, checkout, `me/**`,
  couples, vouchers… chỉ CUSTOMER.
- Mỗi nhân viên (`staff`) bắt buộc có `staff_profiles.store_id`; cửa hàng luôn lấy từ hồ sơ, không tin `storeId` client gửi.
- Đăng nhập xong: customer → `/`, staff → `/staff/pos`, admin → `/admin`. Mở trang của vai trò khác sẽ được chuyển về
  trang chủ của vai trò mình (customer kèm thông báo không có quyền).
- Token cấp cho vai trò cũ (`manager`, `pos_staff` trước migration 004) bị từ chối (401): đăng nhập lại.

## Tài khoản mẫu (mật khẩu 123456, từ backend/src/main/resources/data.sql)

| Email | Vai trò | Ghi chú |
|---|---|---|
| admin@lovetee.com | admin | |
| manager@lovetee.com | admin | có hồ sơ nhân viên ở cửa hàng 1 nên bán tại quầy được |
| pos1@lovetee.com | staff | cửa hàng 1 (ST-HN-01) |
| pos2@lovetee.com | staff | cửa hàng 2 (ST-HCM-01) |
| cus1@gmail.com, cus2@gmail.com | customer | cặp "Anh & Hiền" |

## Run frontend

cd frontend
npm install
npm run dev

## Run backend

cd backend
mvn spring-boot:run

## Database

Cài mới: `database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` (v4). DB cũ: chạy các migration trong
`database/migrations` theo thứ tự (xem `database/migrations/README.md`).

## Important docs

- docs/api/LoveTee_API_Contract_v1.md
- database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql
- database/migrations/README.md
