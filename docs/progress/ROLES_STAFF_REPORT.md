# Báo cáo: 3 vai trò (customer / staff / admin) + khu nhân viên `/staff`

Ngày: 08/10/2026 · Nhánh: `main`, **chưa commit** (Love Day đã nằm trong `ff0e580`, mọi thay đổi dưới đây là của đặc tả này).
Không chạy script nào lên `CouplesClothingDB_Reviewed` (chỉ đọc). Mọi thử nghiệm chạy trên DB test.

## 1. Đã có trước và đã thêm

| Hạng mục | Trước | Sau |
| --- | --- | --- |
| Vai trò | 4 vai trò `customer / admin / manager / pos_staff`; manager và pos_staff vào chung `/admin` (cờ `adminArea`) | Đúng 3 vai trò `customer / staff / admin`; quyền manager gộp vào admin, pos_staff thành staff |
| CSDL | `CK_accounts_role` 4 giá trị; `pos_shifts`, cột POS của `invoices` (`store_id`, `seller_staff_id`, `shift_id`), `carrier_name`/`tracking_code`, `payment_transactions.cash_given`/`change_amount` **đã có trong DB** nhưng backend chưa map | `004_roles.sql`: đổi dữ liệu rồi mới tạo lại `CK_accounts_role`; bảng `stock_movements` (sổ kho); index `UX_pos_shifts_staff_open` |
| Bảo vệ API | `/api/v1/admin/**` cho 3 vai trò nội bộ, `/admin/staff/**` chỉ admin | `/admin/**` chỉ ADMIN; `/pos/**`, `/staff/**` STAFF + ADMIN; phạm vi cửa hàng kiểm tra trong service; token cấp với vai trò cũ → 401 |
| POS | `PosController` là stub, không có entity ca | Mở/đóng ca, tiền dự kiến, tìm/quét SKU hoặc barcode, báo giá, voucher, nhiều phương thức thanh toán, tạo hoá đơn trong một transaction, in hoá đơn 80mm |
| Hoá đơn | API admin (`AdminInvoiceService`), luồng online, trừ/hoàn kho, trả voucher khi huỷ | Một service dùng chung `ShopInvoiceService` cho `/admin/invoices` và `/staff/invoices`; giao hàng bắt buộc đơn vị vận chuyển + mã vận đơn; huỷ/hoàn tiền bắt buộc lý do; hoàn tiền chỉ admin; lịch sử có tên người cập nhật |
| Kho | Chỉ admin sửa tồn kho trực tiếp, không có lịch sử | `InventoryService` là nơi DUY NHẤT đổi `store_inventories`, mỗi lần đổi ghi một dòng `stock_movements` trong cùng transaction; nhập hàng / điều chỉnh / lịch sử SKU; không cho tồn âm |
| Khách hàng | `/admin/customers` là stub, trang admin dùng mock | Tìm kiếm, chi tiết (điểm + lịch sử hoá đơn), tạo khách tại quầy (`account_id` NULL), sửa tên/SĐT (SĐT duy nhất); khoá/mở chỉ admin |
| Frontend | `AdminRoute` + `isAdminArea`; trang Customers và `ManualOrderDrawer` dùng mock | Một guard `RequireRole` + `getHomePathByRole`; khu `/staff` (POS, Hoá đơn, Kho hàng, Khách hàng) dùng dữ liệu thật; admin có thêm trang Kho hàng |

## 2. Ma trận quyền

| Khu vực | customer | staff | admin |
| --- | :---: | :---: | :---: |
| Cửa hàng, giỏ hàng, đặt hàng, Love Day, custom của tôi | ✔ | ✘ (→ `/staff/pos`) | xem shop được, API khách → 403 |
| `/staff/pos` bán tại quầy | ✘ | ✔ cửa hàng của mình | ✔ nếu có hồ sơ nhân viên gắn cửa hàng |
| Hoá đơn (xem, xử lý luồng online, huỷ có lý do) | đơn của mình | đơn online + đơn POS cửa hàng mình | ✔ tất cả |
| Hoàn tiền | ✘ | ✘ (403, không có nút) | ✔ |
| Kho (xem, nhập, điều chỉnh, lịch sử) | ✘ | cửa hàng mình | ✔ mọi cửa hàng |
| Khách hàng (tìm, tạo, sửa tên/SĐT) | ✘ | ✔ | ✔ + khoá/mở |
| Sản phẩm | xem | chỉ xem (trong POS) | ✔ CRUD |
| Voucher, Love Milestone, custom, nhân viên, cài đặt, dashboard | ✘ | ✘ | ✔ |

Sau đăng nhập: customer → `/`, staff → `/staff/pos`, admin → `/admin`. Customer mở `/staff` hoặc `/admin` → về trang chủ với
thông báo "Bạn không có quyền truy cập trang này."; staff mở trang khách hoặc `/admin` → `/staff/pos`.

## 3. Kết quả kiểm thử

| Hạng mục | Kết quả |
| --- | --- |
| `mvn test` | 141 test pass. Mới: `InventoryServiceTest` (7), `InvoiceStockServiceTest` viết lại (6), `InvoiceStatusServiceTest` (6), `PosServiceTest` (5 + 6 thanh toán), `JwtServiceTest` (4), `InvoiceStatusPolicyTest` (+3), `CustomRequestStatusPolicyTest` cập nhật vai trò |
| `npm run build` | OK |
| oxlint | 0 lỗi; chỉ cảnh báo `set-state-in-effect` (cùng kiểu gọi API trong effect có sẵn ở cả dự án) |
| `004_roles.sql` | Chạy 2 lần liên tiếp trên DB mô phỏng DB thật (`LoveTee_LD_Real`, có manager/pos_staff): lần 2 không đổi gì; cấu trúc sau migration giống hệt DB cài mới v4 (`LoveTee_RL_E2E`) |
| Khởi động sạch + khởi động lại 2 lần | DB v4 mới: số dòng không đổi (accounts 11, stores 3, staff_profiles 3, store_inventories 18, stock_movements 16); log không lỗi |
| E2E API (81 bước) | 81/81 pass, chạy 2 lần liên tiếp (kịch bản tự tạo dữ liệu, không phụ thuộc lần chạy trước) |
| Trình duyệt (frontend 3000 → backend test 8081) | Đủ các bước nghiệm thu bên dưới; màn hình 375px: không cuộn ngang, sidebar thành menu |

Nghiệm thu theo mục 7 của đặc tả:

- pos1 đăng nhập → `/staff/pos`; mở `/`, `/cart`, `/loveday`, `/products`, `/orders`, `/admin`, `/admin/vouchers` (cả khi tải
  lại trang) → `/staff/pos`. API `/cart`, `/admin/vouchers` bằng token staff → 403; token cấp với vai trò `manager`/`pos_staff` → 401.
- POS: mở ca 1.000.000 ₫ → bán 2 áo cho khách mới theo SĐT (tạo "Khách Quầy Demo", `account_id` NULL) → 200.000 ₫ tiền mặt +
  300.000 ₫ chuyển khoản → hoá đơn `completed` / `paid`, tồn kho cửa hàng 1 giảm, có dòng `stock_movements` `pos_sale`,
  in hoá đơn 80mm → đóng ca: dự kiến 1.200.000 ₫, chênh lệch 0.
- Bán quá tồn → 409 "Không đủ hàng: SKU (...) còn X, cần Y", không tạo hoá đơn, không trừ kho, không ghi sổ, voucher không bị dùng.
- pos2 (cửa hàng 2) không thấy hoá đơn POS và tồn kho của cửa hàng 1 (danh sách lọc, mở trực tiếp → 404/403).
- Staff xử lý đơn online pending → confirmed → processing → shipping (thiếu đơn vị/mã vận đơn → 400) → completed.
- Huỷ đơn `confirmed` → hoàn kho (`cancel_restore`) và trả voucher; staff không có nút hoàn tiền, gọi API → 403; admin hoàn tiền được.
- Customer mở `/staff`, `/admin` → trang chủ kèm thông báo. Admin dùng mọi trang như trước (nhân viên, khách hàng thật, hoá đơn
  có "Hoàn tiền", kho chọn cửa hàng). `manager@` vào `/admin` đủ menu.

## 4. Script SQL cần chạy (theo thứ tự)

**DB đang dùng (`CouplesClothingDB_Reviewed`)**, sau khi **backup**:

1. Các migration chưa chạy, theo thứ tự `001` → `002` → `003_love_day.sql` (bỏ qua file đã chạy; chạy lại cũng không hại).
2. `database/migrations/004_roles.sql`:
   ```bash
   sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -i database/migrations/004_roles.sql
   ```
   Đọc các dòng `WARNING` (tài khoản staff chưa có hồ sơ/cửa hàng, nhân viên có hơn một ca đang mở).
3. Khởi động lại backend: `data.sql` chỉ thêm dòng còn thiếu — cửa hàng `ST-HCM-01`, tài khoản `pos2@`, hồ sơ `POS002`, tồn kho
   mẫu cho 2 cửa hàng, số dư đầu kỳ trong `stock_movements`. Không ghi đè tồn kho đang có.
4. Mọi người dùng nội bộ đăng nhập lại (token cũ bị từ chối).

**Cài mới:** chỉ chạy `database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` (đã là v4), rồi khởi động backend.
`database/seed_custom_demo.sql` (tuỳ chọn) nay cần v4.

## 5. Tài khoản test (mật khẩu đều là `123456`)

| Email | Vai trò | Ghi chú |
| --- | --- | --- |
| `admin@lovetee.com` | admin | Không có hồ sơ nhân viên → không bán tại quầy được |
| `manager@lovetee.com` | admin | Hồ sơ `MGR001` "Trần Quản Lý", cửa hàng 1 (trên DB cài mới) → vào `/admin` và bán tại quầy được |
| `pos1@lovetee.com` | staff | `POS001` "Lê Thu Ngân", cửa hàng 1 `ST-HN-01` LoveTee Flagship Store |
| `pos2@lovetee.com` | staff | `POS002` "Trịnh Văn Bán", cửa hàng 2 `ST-HCM-01` LoveTee Sài Gòn |
| `cus1@gmail.com`, `cus2@gmail.com` | customer | Cặp "Anh & Hiền" |
| `love.minh / love.lan / love.khoa / love.tuan / love.vy @lovetee.demo` | customer | Dữ liệu Love Day |

Tồn kho mẫu: cửa hàng 1 `ATTY-M-W` 20, `ATTY-L-W` 4 (sắp hết), `ATTY-S-W` 0 (hết hàng), `HD-M-B` 15, `HD-L-B` 3, `MK-WOOD` 30;
cửa hàng 2 lần lượt 12, 10, 5, 0, 8, 2.

## 6. Danh sách file

**Thêm**

- CSDL: `database/migrations/004_roles.sql`
- Backend: `account/service/AccountDirectory.java`; `staff/StoreAccessService.java`;
  `inventory/{entity/StockMovement, entity/StockMovementType, repository/StockMovementRepository, repository/StoreStockQuery, dto/StockDtos, service/InventoryService, controller/StaffInventoryController}.java`;
  `pos/{entity/PosShift, repository/PosShiftRepository, dto/PosDtos, service/PosService}.java`;
  `checkout/service/ShopInvoiceService.java`;
  `customer/{dto/CustomerDtos, service/CustomerManagementService, controller/CustomerController, controller/AdminCustomerController}.java`
- Test: `inventory/service/{InMemoryStock, InventoryServiceTest}.java`, `checkout/service/InvoiceStatusServiceTest.java`,
  `pos/service/PosServiceTest.java`, `security/jwt/JwtServiceTest.java`
- Frontend: `routes/RequireRole.jsx`; `layouts/StaffLayout.jsx`, `layouts/staffShiftContext.js`; `services/storeApi.js`;
  `components/invoices/{InvoiceBoard, InvoiceDrawer, Receipt}.jsx`, `components/invoices/invoiceLabels.js`;
  `components/inventory/InventoryBoard.jsx`; `components/customers/CustomerBoard.jsx`;
  `pages/staff/{StaffPos, StaffInvoices, StaffInventory, StaffCustomers}.jsx`; `pages/admin/Inventory.jsx`
- Tài liệu: `docs/progress/ROLES_STAFF_REPORT.md` (file này)

**Xoá**

- `backend/.../checkout/service/AdminInvoiceService.java` (thay bằng `ShopInvoiceService`)
- `frontend/src/routes/AdminRoute.jsx` (thay bằng `RequireRole`)
- `frontend/src/pages/admin/ManualOrderDrawer.jsx` (form tạo đơn mock, không còn dùng; bán tại quầy nay ở `/staff/pos`)

**Sửa**

- CSDL: `LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` (v4), `LoveTee_ERD_dbdiagram_Format.dbml` (sinh lại từ DB v4),
  `seed_custom_demo.sql`, `README.md`, `migrations/README.md`
- Backend: `resources/data.sql`; `security/{Roles, SecurityConfig, jwt/JwtService, jwt/JwtAuthenticationFilter}.java`;
  `auth/service/AuthService.java`; `account/{AccountRepository, dto/CurrentUserResponse, service/AccountService}.java`;
  `checkout/{AdminInvoiceController, entity/Invoice, entity/PaymentTransaction}.java`,
  `checkout/dto/{AdminInvoiceDetailResponse, AdminInvoiceSearchCriteria, AdminInvoiceSummaryResponse, InvoiceDetailResponse, InvoiceHistoryResponse, InvoiceStatusUpdateRequest}.java`,
  `checkout/service/{InvoiceService, InvoiceStatusPolicy, InvoiceStatusService, InvoiceStockService}.java`;
  `pos/PosController.java`; `staff/{StaffService, StaffProfileRepository, dto/CreateStaffRequest}.java`;
  `customer/repository/CustomerProfileRepository.java`; `product/service/AdminProductService.java`;
  `custom/{service/CustomRequestService, service/CustomRequestStatusPolicy, service/AdminCustomRequestService, mapper/CustomRequestMapper, controller/AdminCustomRequestController, dto/response/CustomRequestDetailResponse, entity/CustomFeeRule}.java`;
  `notification/service/NotificationService.java`; `common/exception/GlobalExceptionHandler.java`;
  `dashboard/AdminController.java` (bỏ stub khách hàng); `payment/PaymentController.java` (bỏ stub thanh toán POS);
  chỉ sửa chú thích vai trò: `couple/controller/{AdminCoupleRewardController, AdminMilestoneController}.java`,
  `couple/service/AdminMilestoneService.java`, `product/controller/AdminProductController.java`,
  `voucher/{controller/AdminVoucherController, service/AdminVoucherService}.java`
- Test: `InvoiceStatusPolicyTest`, `InvoiceStockServiceTest`, `CustomRequestStatusPolicyTest`
- Frontend: `routes/{AppRoutes.jsx, postLoginRedirect.js}`; `utils/{constants.js, notificationLinks.js}`;
  `app/providers/AuthProvider.jsx`; `layouts/{MainLayout, Header, AdminSidebar}.jsx`, `layouts/adminMenu.js`;
  `services/adminApi.js`; `components/shared/{InvoiceTimeline, NotificationBell}.jsx`; `pages/{Forbidden, Notifications}.jsx`;
  `pages/admin/{Invoices, Customers, StaffManagement, Vouchers, CreateVoucherModal, LoveMilestone, CustomRequests, CustomFeeRules}.jsx`,
  `pages/admin/milestone/{GiftsTab, MilestoneFormModal}.jsx`
- Tài liệu: `README.md` (ma trận quyền, tài khoản, khu nhân viên), `docs/api/LoveTee_API_Contract_v1.md` (vai trò, ma trận 1.5.1,
  mục 15 API quầy: ca, sản phẩm, báo giá, hoá đơn POS, hoá đơn, kho, khách hàng)

API mới: `/api/v1/pos/{shifts/current, shifts/open, shifts/{id}/close, products, variants/lookup, quote, invoices}`;
`/api/v1/staff/{invoices, inventory, inventory/import, inventory/adjust, inventory/{variantId}/movements, customers}`;
`/api/v1/admin/customers` (thật) + `PUT /api/v1/admin/customers/{id}/status`.

**Thay đổi bảng ngoài yêu cầu (giải trình):** chỉ một index `UX_pos_shifts_staff_open ON pos_shifts(staff_id) WHERE closed_at IS NULL`
— chặn ở mức CSDL việc một nhân viên mở hai ca (bấm "Mở ca" hai lần). Không đổi cột của bảng nào khác.

## 7. Chưa làm / cần lưu ý

1. **Tên `MGR001`** vẫn là "Trần Quản Lý" (đặc tả ghi "Võ Quản Lý"). `data.sql` chỉ thêm dòng còn thiếu nên không đổi tên dữ
   liệu đang có; muốn đổi thì sửa trong `/admin/staff`.
2. **DB thật:** `MGR001` không có cửa hàng (`store_id` NULL) → `manager@` dùng `/admin` đầy đủ nhưng chưa bán tại quầy được cho
   tới khi gán cửa hàng trong `/admin/staff`. Tài khoản staff không có hồ sơ hoặc cửa hàng nhận 403 ở khu `/staff` (migration in WARNING).
3. **Hoàn tiền** chỉ đánh dấu giao dịch và hoá đơn là `refunded`, không nhập lại hàng vào kho (chưa có luồng trả hàng; bảng
   `invoice_returns` có sẵn nhưng chưa dùng).
4. **Thông báo:** vai trò staff chưa nhận thông báo nào; thông báo nội bộ (đơn mới, custom) chỉ gửi admin.
5. **In hoá đơn** dùng `window.print()` với khổ 80mm; chưa kết nối trực tiếp máy in nhiệt. Máy quét mã vạch hoạt động như bàn phím
   (gõ mã + Enter → tìm theo SKU hoặc barcode).
6. Ngoài phạm vi, không sửa: Dashboard admin vẫn dùng dữ liệu mock; stub `payment-transactions` (COD / chuyển khoản online) trong
   `PaymentController` vẫn còn; định dạng ngày ở `StaffManagement` chưa dùng `utils/formatDate.js`.
7. `database/ERD_Love_Tee.html` chưa vẽ thêm `stock_movements` (file DBML đã cập nhật). Các báo cáo cũ trong `docs/progress` vẫn
   nhắc manager/pos_staff (ghi lại lịch sử, không sửa).
8. Bộ lọc "Sắp hết" = tồn 1–5; tồn 0 nằm ở "Hết hàng".
9. **Chưa commit.** DB test tạo trong quá trình làm, chờ xác nhận mới xoá: `LoveTee_E2E_Fresh`, `LoveTee_E2E_Migrate`,
   `LoveTee_E2E_MigrateStop`, `LoveTee_E2E_Reward`, `LoveTee_LD_E2E`, `LoveTee_LD_Real`, `LoveTee_RL_E2E`.
