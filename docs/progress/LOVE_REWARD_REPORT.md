# Báo cáo: Love Reward (Couple Love Day + Milestone + Voucher)

Ngày: 08/10/2026 · Nhánh: `main` (không push) · Phạm vi: DB + Backend + Frontend, khách hàng và admin.

## 1. Quyết định đã chốt (thay một phần đặc tả gốc)

| Chủ đề | Đặc tả gốc | Đã làm theo quyết định của chủ dự án |
| --- | --- | --- |
| Ghép đôi | Nhập SĐT là tự ghép partner ngay | **Lời mời cần xác nhận.** `POST /couples { coupleName, partnerPhone }` tạo couple `pending` + lời mời (7 ngày, kiểm tra khi đọc). Người được mời chỉ thấy tên người mời + tên cặp đôi. Chấp nhận / từ chối / hủy / hết hạn. Câu trả lời giống nhau dù SĐT có tài khoản hay không. |
| Ngày yêu | Khách nhập `anniversaryDate`, khóa sau khi nhận cột mốc, 1 lần/30 ngày | **Khách không nhập ngày yêu.** Ngày yêu = ngày người ấy chấp nhận (giờ VN). Couple `pending` không hiển thị ngày, không tính ngày yêu, không xét cột mốc, không dùng voucher cặp đôi. Không có API sửa ngày (PUT `/couples/{id}` chỉ đổi tên); bỏ `anniversaryLocked` và quy tắc 30 ngày. |
| Rời cặp đôi | Không có | `PUT /couples/{id}/leave` → `archived`; voucher cặp đôi chưa dùng → `cancelled`; quà `achieved` chưa nhận → `expired`. Hai người cũ ghép lại → khôi phục couple cũ (giữ ngày yêu, phần thưởng cũ) để chống "nuôi" cột mốc. |
| Seed demo | Cập nhật `data.sql` | **File seed riêng chạy tay** `database/seed_love_reward_demo.sql` (vì `data.sql` tự chạy mỗi lần khởi động backend dev, dùng cột mới trước khi chạy 003 sẽ làm backend lỗi). `data.sql` không đổi. |
| Commit | "trên nhánh hiện tại, không merge main" | Nhánh hiện tại là `main` → commit thẳng `main`, không push. |

Hệ quả cho kịch bản kiểm thử: kịch bản 1 thành "mời → chấp nhận → loveDays = 0, chưa có quà"; kịch bản cột mốc dùng couple seed "Anh & Hiền" (từ 2023-01-01, `data.sql`); kịch bản 8 thành "gửi `anniversaryDate` lên PUT bị bỏ qua, ngày không đổi".

## 2. Kết quả kiểm thử

| Hạng mục | Kết quả |
| --- | --- |
| `mvn -DskipTests compile` | OK |
| `mvn test` | 113/113 pass (thêm `LoveDayCalculatorTest`, `VoucherDiscountCalculatorTest`, `VoucherEligibilityTest`, `VoucherServiceTest`, `MilestoneServiceTest`) |
| `npm run build` | OK |
| `npm run lint` (oxlint) | 0 lỗi; chỉ còn cảnh báo `set-state-in-effect` theo kiểu gọi API trong effect của cả dự án |
| E2E API (`LoveTee_E2E_Reward`, 83 bước) | 83/83 pass — đủ 11 kịch bản mục 9 (đã điều chỉnh theo mục 1) + lời mời (tự mời, SĐT lạ, hủy, gửi lại, từ chối, hết hạn), rời cặp đôi, khôi phục couple cũ, job hết hạn + nhắc hạn |
| Hồi quy giỏ hàng → hóa đơn → admin hủy | OK |
| Migration 003 | Chạy trên DB v2 có dữ liệu (custom demo): OK, chạy lại lần 2 không lỗi. Cấu trúc sau migration khớp script cài mới v3 (chỉ khác tên default constraint do SQL Server tự sinh từ v1/v2) |
| Seed `seed_love_reward_demo.sql` | Chạy 2 lần không nhân đôi dữ liệu |

Thử trên trình duyệt (frontend 3000 → backend test 8081):
- Khách vãng lai `/loveday`: giới thiệu + danh sách cột mốc + nút đăng nhập.
- Minh: form trống báo lỗi, gửi lời mời → màn "đang chờ người ấy chấp nhận" (hạn 7 ngày, Hủy lời mời, Mời số khác).
- Lan: thấy lời mời (chỉ tên người mời + tên cặp đôi), chuông có thông báo → Chấp nhận → bộ đếm 0 ngày, "Bên nhau từ 08/10/2026", tiến độ tới mốc 100 ngày.
- Anh (couple seed 1376 ngày): timeline 6 cột mốc chờ nhận → Nhận quà 1 năm → modal mã LOVE365, hạn 07/11/2026, Sao chép / Dùng ngay.
- Ví voucher `/me/vouchers`; giỏ hàng: nhập mã không sở hữu → "Bạn không sở hữu voucher này"; "Chọn voucher" hiện số tiền giảm, FREESHIP mờ kèm lý do "Đơn hàng đã được miễn phí vận chuyển"; áp LOVE365 → tổng 540.000 ₫; áp thêm LOVE10 → "Mỗi đơn chỉ dùng một voucher giảm theo % hoặc số tiền"; gỡ voucher.
- Admin (manager): thẻ thống kê, bảng voucher; tắt LOVE365 → 409 kèm tên cột mốc; sửa voucher đã cấp (trường bị khóa + lý do), lưu tên mới OK; tạo voucher mới (lỗi form, xem trước "Khách sẽ thấy…"). Cột mốc: timeline, tạo trùng 365 → 409, sửa cột mốc đã có người đạt (khóa số ngày/loại). Tab Cặp đôi + drawer chi tiết.
- pos_staff: không có nút tạo / bật-tắt, modal chỉ xem.
- 375 px: các trang mới không tràn ngang.

Sửa thêm phát hiện khi thử: voucher miễn phí ship không áp dụng cho đơn đã free ship (tránh đốt lượt dùng mã công khai mà không được giảm); header tràn ở ~1024–1100 px (chỉ hiện tên người dùng từ xl); bảng voucher admin có độ rộng tối thiểu (cuộn ngang thay vì bóp cột).

## 3. Danh sách file

### Database

| File | Mô tả |
| --- | --- |
| `database/migrations/003_love_reward.sql` (mới) | Migration idempotent v2 → v3 (PRINT từng bước, cảnh báo thay vì hỏng dữ liệu) |
| `database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` | Script cài mới v3, khớp cấu trúc sau 003 |
| `database/seed_love_reward_demo.sql` (mới) | Voucher LOVE100/365/500/1000, 6 cột mốc, LOVE10/FREESHIP công khai, 3 khách chưa có cặp đôi |
| `database/README.md`, `database/migrations/README.md` | Thứ tự chạy, ghi chú 003, lệnh sqlcmd |
| `database/ERD_Love_Tee.html` | Cột mới của `couples`, `milestones`, `vouchers` + mô tả luồng v3 |

### Backend — module couple (`com.lovetee.couple`)

| File | Mô tả |
| --- | --- |
| `entity/Couple.java` | + `invitedPartnerCustomerId`, `invitedAt`, `hasMember()`, `otherMember()` |
| `entity/Milestone.java` (chuyển từ `couple/`) | Sửa map cột `milestone_name`, thêm `description`, `is_active`, `voucher_valid_days`, `reward_points`, `updated_at` |
| `entity/CoupleMilestoneReward.java` (chuyển) | Builder, chú thích trạng thái |
| `entity/CouplePointLog.java`, `CoupleStatus.java`, `MilestoneRewardType.java`, `MilestoneRewardStatus.java` (mới) | Bảng `couple_point_logs` và enum trạng thái/loại |
| `repository/CoupleRepository.java` | Khóa dòng, lời mời, couple cũ của 2 người, id couple active, Specification |
| `repository/MilestoneRepository.java`, `CoupleMilestoneRewardRepository.java` (chuyển), `CouplePointLogRepository.java` (mới) | Truy vấn cột mốc / phần thưởng / thống kê theo lô |
| `dto/request/*` (5) | `CreateCoupleRequest`, `UpdateCoupleRequest`, `CoupleInvitationRequest`, `MilestoneUpsertRequest`, `MilestoneStatusRequest` |
| `dto/response/*` (18) | `MyCoupleResponse`, timeline, phần thưởng, lời mời, admin cột mốc / cặp đôi... (mỗi DTO một file) |
| `service/LoveDayCalculator.java` | Nơi duy nhất tính số ngày yêu (giờ VN, ngày bắt đầu = 0) |
| `service/CoupleService.java` | Tạo couple pending, xem couple của tôi (tự xét cột mốc), đổi tên, rời cặp đôi |
| `service/CoupleInvitationService.java` | Mời / gửi lại / hủy / danh sách lời mời / chấp nhận (khôi phục couple cũ) / từ chối / hết hạn 7 ngày |
| `service/MilestoneService.java` | `checkAndGrant` (khóa couple, nhận bù, báo 2 người), `claim` (khóa couple rồi reward; voucher / điểm / quà) |
| `service/AdminMilestoneService.java`, `AdminCoupleService.java` | Quản trị cột mốc (khóa số ngày/loại khi đã có người đạt, 1 cột mốc bật / số ngày), xem cặp đôi |
| `service/CoupleViewAssembler.java`, `RewardSummaries.java` | Dựng response (timeline, cột mốc tiếp theo, mô tả phần thưởng) không N+1 |
| `service/LoveRewardScheduler.java` | Job 00:05 xét cột mốc, 00:10 hết hạn voucher + nhắc trước 3 ngày (cron cấu hình được) |
| `controller/CoupleController.java` (chuyển), `CoupleInvitationController.java`, `AdminMilestoneController.java`, `AdminCoupleController.java` | API mục 5 |
| `dto/CoupleResponse.java` (xóa) | Thay bằng `MyCoupleResponse` |

### Backend — module voucher (`com.lovetee.voucher`)

| File | Mô tả |
| --- | --- |
| `entity/Voucher.java` | + `isPublic`; `entity/CustomerVoucher.java` + `isCreatedAtUse()`, `source()` |
| `entity/VoucherDiscountType.java`, `CustomerVoucherStatus.java` (mới) | Enum |
| `repository/*` | Khóa dòng, voucher của tôi + couple, thống kê theo voucher, job hết hạn, hủy voucher của couple |
| `dto/request/*`, `dto/response/*` (9, thay `VoucherDTO.java` đã xóa) | Mỗi DTO một file |
| `service/VoucherDiscountCalculator.java` | Tiền giảm làm tròn đồng (HALF_UP), chặn max, mô tả cho khách |
| `service/VoucherEligibility.java` | Quy tắc 3.4 thuần (không DB), có lý do từng trường hợp |
| `service/VoucherService.java` | validate, áp nhiều mã (1 %/tiền + 1 free ship + 1 quà), consume (khóa + kiểm tra lại), releaseVouchersOfInvoice, ví voucher, voucher dùng được, cấp voucher cột mốc, job hết hạn / nhắc |
| `service/AdminVoucherService.java` | Quản trị voucher: validate, khóa trường khi đã dùng/cấp, không tắt voucher của cột mốc đang bật, thống kê |
| `service/AppliedVoucher.java`, `RejectedVoucher.java`, `VoucherApplication.java` | Kết quả áp mã |
| `controller/CustomerVoucherController.java`, `AdminVoucherController.java` | API mục 5 |

### Backend — chung / test

| File | Mô tả |
| --- | --- |
| `config/ClockConfig.java` (mới) | Bean `Clock` giờ VN (test cố định được "bây giờ") |
| `src/test/.../couple/service/LoveDayCalculatorTest.java`, `MilestoneServiceTest.java` | Biên ngày, múi giờ; không tạo trùng, nhận bù, claim 2 lần → 409, couple khác → 404 |
| `src/test/.../voucher/service/VoucherDiscountCalculatorTest.java`, `VoucherEligibilityTest.java`, `VoucherServiceTest.java` | Làm tròn + max, fixed > subtotal, free ship; từng lý do lỗi, mã công khai 1 lần, partner dùng voucher cặp đôi; hạn = min(validDays, endDate); release |

### Frontend

| File | Mô tả |
| --- | --- |
| `services/coupleApi.js`, `services/voucherApi.js` | API khách (fetch qua `apiClient`, không axios) |
| `services/adminApi.js` | + `adminVoucherApi`, `adminMilestoneApi`, `adminCoupleApi` |
| `utils/loveRewardOptions.js` (mới) | Loại giảm, loại phần thưởng, icon |
| `pages/LoveDay.jsx` (viết lại, bỏ mockData) + `pages/loveday/` (`CoupleSetup`, `PendingCouple`, `ActiveCouple`, `ClaimResultModal`, `MilestoneList`) | Trang `/loveday` theo 4 trạng thái (khách vãng lai / chưa có couple / chờ / đang bên nhau) |
| `pages/MyVouchers.jsx` (mới) | Ví voucher `/me/vouchers` (3 tab, sao chép mã, đếm ngược ≤ 3 ngày) |
| `components/shared/VoucherPickerModal.jsx` (mới) | Chọn voucher cho đơn (số tiền giảm dự kiến, voucher không đủ điều kiện mờ kèm lý do) |
| `pages/Cart.jsx`, `pages/Checkout.jsx` | Kiểm tra mã trước khi áp (lý do rõ ràng), nút Chọn voucher, gỡ voucher; checkout báo voucher không còn dùng được |
| `pages/admin/Vouchers.jsx`, `pages/admin/CreateVoucherModal.jsx` (viết lại, bỏ mock, bỏ nút xóa) | Thống kê, lọc, tạo/sửa (khóa trường), bật/tắt có xác nhận |
| `pages/admin/LoveMilestone.jsx` (viết lại) + `pages/admin/milestone/` (`MilestoneFormModal`, `CoupleDrawer`, `coupleStatus.js`) | Tab Cột mốc / Cặp đôi, drawer chi tiết |
| `routes/AppRoutes.jsx`, `layouts/Header.jsx` | Route `/me/vouchers`, link "Ví voucher"; header không tràn ở 1024–1100 px |
| `utils/notificationLinks.js` | `milestone_reward` / `system` → `/loveday` (admin: `/admin/milestones?tab=couples`), `customer_voucher` → `/me/vouchers` |

## 4. Chỗ sửa vào module checkout / invoice / custom và module khác (cần review)

| File | Thay đổi |
| --- | --- |
| `checkout/service/CheckoutService.java` | Áp voucher qua `VoucherService.applyCodes`; couple do backend tự lấy (bỏ dùng `coupleId` từ client); preview trả thêm `rejectedVouchers`; thêm giới hạn 1 voucher free ship, 1 voucher quà mỗi đơn |
| `checkout/service/InvoiceService.java` | `calculateTotals(customerId, subtotal, customizationFee, codes, strict)` (bỏ tham số `coupleId`); ghi nhận voucher qua `VoucherService.consume` (khóa + kiểm tra lại, mã công khai tạo bản ghi `used`) thay cho đoạn tự cập nhật cũ |
| `checkout/service/InvoiceStatusService.java` | Khi chuyển `cancelled` (khách hoặc admin hủy) gọi `VoucherService.releaseVouchersOfInvoice` |
| `checkout/dto/AppliedVoucherResponse.java` | + `discountType` |
| `checkout/dto/CheckoutPreviewResponse.java` | + `rejectedVouchers`; `checkout/dto/RejectedVoucherResponse.java` (mới) |
| `checkout/dto/CheckoutPreviewRequest.java`, `CreateInvoiceRequest.java` | `coupleId` giữ lại để client cũ không lỗi nhưng bị bỏ qua |
| `custom/dto/request/CustomCheckoutRequest.java` | `customerVoucherId` → `voucherCode` (dùng được cả mã công khai, cùng luồng với giỏ hàng) |
| `custom/service/CustomInvoiceService.java` | Dùng `voucherCode`, bỏ phụ thuộc `CustomerVoucherRepository` |
| `pages/custom/CustomCheckout.jsx`, `hooks/useCustomRequestForm.js` | Dùng `voucherCode`; `GET /me/couples` giờ trả 1 object (trước là danh sách) |
| `customer/repository/CustomerProfileRepository.java` | + `findByPhone`, `findIdsMatching` (tìm kiếm admin) |
| `notification/repository/NotificationRepository.java` | + `existsByTypeAndRefTypeAndRefId` (nhắc hạn 1 lần) |
| `security/SecurityConfig.java` | POST/PUT `/admin/vouchers/**`, `/admin/milestones/**` chỉ ADMIN/MANAGER; `/couple-invitations/**` cho khách |
| `common/exception/GlobalExceptionHandler.java` | `DataIntegrityViolationException` → 409 (rào cuối khi trùng do thao tác đồng thời) |
| `dashboard/AdminController.java` | Bỏ stub `GET /admin/milestones` (đã có controller thật) |

## 5. API mới / đổi

Khách hàng (`/api/v1`): `POST /couples`, `GET /me/couples` (1 object hoặc `null`), `PUT /couples/{id}`, `PUT /couples/{id}/leave`,
`POST /couples/{id}/invitations`, `DELETE /couples/{id}/invitations`, `GET /me/couple-invitations`,
`POST /couple-invitations/{coupleId}/accept`, `POST /couple-invitations/{coupleId}/decline`, `GET /milestones` (public),
`POST /couples/{id}/check-milestones`, `POST /couple-milestone-rewards/{rewardId}/claim`, `GET /me/vouchers?status=`,
`GET /vouchers/available?subtotalAmount=&shippingFee=`, `POST /vouchers/validate`.

Admin (`/api/v1/admin`): `GET/POST /vouchers`, `GET /vouchers/stats`, `GET/PUT /vouchers/{id}`, `PUT /vouchers/{id}/status`,
`GET/POST /milestones`, `PUT /milestones/{id}`, `PUT /milestones/{id}/status`, `GET /couples`, `GET /couples/{id}`.
Đọc: admin, manager, pos_staff; ghi: admin, manager.

## 6. Hướng dẫn chạy

1. Sao lưu DB `CouplesClothingDB_Reviewed`, chạy `database/migrations/003_love_reward.sql` trong SSMS
   (hoặc `sqlcmd -S localhost -U sa -P <mật khẩu> -C -f 65001 -i database/migrations/003_love_reward.sql`).
   Cài mới thì chỉ cần chạy `LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` (đã là v3).
2. (Tùy chọn, không dùng cho dữ liệu thật) `database/seed_love_reward_demo.sql`.
3. Backend `mvn spring-boot:run`, frontend `npm run dev`. Job chạy 00:05 và 00:10 giờ VN; đổi lịch bằng
   `lovetee.reward.milestone-cron`, `lovetee.reward.voucher-cron`.

Tài khoản test (mật khẩu `123456`):

| Tài khoản | Dùng để thử |
| --- | --- |
| `cus1@gmail.com`, `cus2@gmail.com` | Cặp đôi "Anh & Hiền" từ 2023-01-01 (đạt mọi cột mốc, `data.sql`) |
| `love.minh@lovetee.demo` (0966100001), `love.lan@lovetee.demo` (0966100002), `love.khoa@lovetee.demo` (0966100003) | Chưa có cặp đôi: mời / chấp nhận / từ chối, khách không thuộc cặp đôi (seed Love Reward) |
| `custom.manager@lovetee.demo` | Manager: tạo/sửa voucher, cột mốc |
| `custom.pos@lovetee.demo` | pos_staff: chỉ xem |
| `admin@lovetee.com` | Admin |

## 7. Giới hạn / ghi chú

- Không có API cấp voucher thủ công cho khách (đặc tả không yêu cầu): nguồn `admin` trong ví chỉ đến từ dữ liệu cũ.
- Bản ghi "dùng mã công khai" được nhận biết bằng `assigned_at = used_at` và `milestone_id IS NULL` (không thêm cột mới).
- Couple `pending` vẫn lưu `anniversary_date` tạm = ngày tạo (cột NOT NULL), không hiển thị; khi chấp nhận được thay bằng ngày chấp nhận.
- Thông báo lời mời/chấp nhận/từ chối/rời cặp đôi dùng type `system`, `ref_type` NULL (frontend điều hướng tới `/loveday`).
- Lời mời gửi tới người đang ở trong cặp đôi active không được gắn (họ không nhận được); người gửi vẫn nhận cùng một câu trả lời.
- Chấp nhận lời mời sẽ hủy lời mời mà chính người đó đang gửi đi (mỗi người chỉ một cặp đôi).
- Điểm chung chỉ cộng từ cột mốc `points`; cộng điểm theo hóa đơn chưa làm.
- `database/LoveTee_ERD_dbdiagram_Format.dbml` đang là file rỗng nên chưa cập nhật.
- `backend/src/main/resources/data.sql` không đổi (theo quyết định ở mục 1).

## 8. DB test do Claude tạo (chờ xác nhận để xóa)

`LoveTee_E2E_Reward` (mới, v3 + seed), cùng 3 DB từ đợt trước: `LoveTee_E2E_Fresh` (đã chạy thêm migration 003 để thử),
`LoveTee_E2E_Migrate`, `LoveTee_E2E_MigrateStop`. Một DB tạm `LoveTee_SeedCheck_Tmp` đã tạo và xóa ngay ở đợt trước.
DB `CouplesClothingDB_Reviewed` chỉ được đọc (SELECT) để xem dữ liệu, không chạy script nào lên đó.
