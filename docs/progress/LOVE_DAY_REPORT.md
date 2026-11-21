# Báo cáo: Love Day (ghép đôi → đếm ngày yêu → cột mốc → nhận quà → ví voucher → thanh toán → admin)

Ngày: 08/10/2026 · Nhánh: `main`, **chưa commit** · Thay cho phần Love Reward (`f741228`) theo đặc tả Love Day mục A–H.
Không chạy script nào lên `CouplesClothingDB_Reviewed` (chỉ đọc INFORMATION_SCHEMA / SELECT). Mọi thử nghiệm chạy trên DB test.

## 1. Nguyên nhân lệch giờ (A1)

- Không có chỗ nào lưu giờ UTC: không có `GETUTCDATE()` / `Instant` ghi vào `DATETIME2`, JVM đã chạy `Asia/Ho_Chi_Minh`
  (`TimeZone.setDefault` trong `LoveTeeApplication`), SQL Server và Windows đều UTC+7.
- Các lời mời hiện "08/10/2026 02:13" nằm trong DB test `LoveTee_E2E_Reward` (frontend 3000 → backend 8081), do kịch bản
  E2E tự động tạo lúc 02:13–02:20 giờ VN đêm 08/10, nên giờ hiển thị đúng với lúc tạo. Cặp "Anh & Hải" cũng chỉ có ở DB test.
- Lỗi tiềm ẩn thật sự: API trả `LocalDateTime` **không có offset** (`"2026-10-08T09:13:05"`) và frontend định dạng bằng
  `getHours()` theo múi giờ của trình duyệt/máy → máy hoặc trình duyệt ở múi giờ khác sẽ lệch đúng 7 tiếng.
- Đã chuẩn hoá: `config/JacksonConfig` trả mọi `LocalDateTime` dạng `2026-10-08T09:13:05+07:00` (nhận vào cả có và không có
  offset); backend lấy giờ bằng `LoveDayCalculator.now()` (giờ VN, cắt đến giây); seed dùng
  `CAST(SWITCHOFFSET(SYSDATETIMEOFFSET(), '+07:00') AS DATETIME2(0))`; frontend chỉ còn MỘT nơi định dạng
  `utils/formatDate.js` (`formatDateTime` = dd/MM/yyyy HH:mm:ss, `formatDate` = dd/MM/yyyy) theo `Asia/Ho_Chi_Minh` bằng `Intl`.

A5: "Anh & Hải" = Trần Minh Anh (CUSDEMO01) + Lê Văn Hải (CUSDEMO02) từ `seed_custom_demo.sql`; "Anh & Hiền" = Nguyễn Trọng Anh
(CUS001) + Phạm Thu Hiền (CUS002). Hai cặp khác người, không vi phạm B1. DB thật hiện chỉ có "Anh & Hiền"; truy vấn kiểm tra
không có khách nào nằm trong 2 cặp pending/active.

A2 trên DB thật: "Anh & Hiền" có `created_at` 02/10/2026, 500 điểm nhưng không có nhật ký, chưa có cột mốc. Theo quyết định
"đồng ý, có chặn an toàn": sau migration, lần khởi động backend đầu tiên `data.sql` sửa đúng dòng này tại chỗ (giữ couple_id):
tạo 01/01/2023 19:40:00, ghép đôi 20:15:30, 6 cột mốc, LOVE100 hết hạn, +200 điểm có nhật ký, điểm chung 200. Chặn an toàn:
chỉ sửa khi cặp đang active giữa CUS001–CUS002 và **chưa có** cột mốc lẫn nhật ký điểm nào; cặp đã có dữ liệu Love Day, đã kết
thúc, hoặc một trong hai người đang ở cặp khác thì không bao giờ bị đụng tới. Đã thử trên DB mô phỏng đúng trạng thái DB thật
(`LoveTee_LD_Real`): sửa đúng, khởi động lại không thay đổi gì thêm.

## 2. Kết quả kiểm thử

| Hạng mục | Kết quả |
| --- | --- |
| `mvn test` | 118 test pass (viết lại `LoveDayCalculatorTest`, `MilestoneServiceTest`, cập nhật `VoucherEligibilityTest`, `VoucherServiceTest`) |
| `npm run build` | OK |
| `npm run lint` (oxlint) | 0 lỗi; chỉ còn cảnh báo `set-state-in-effect` kiểu gọi API trong effect có sẵn ở cả dự án |
| Entity ↔ DB | So `@Column` của 9 entity liên quan với INFORMATION_SCHEMA của DB cài mới v3: khớp 100% (không thiếu, không thừa cột). DB thật (v2) thiếu đúng các cột mà `003_love_day.sql` thêm |
| Migration `003_love_day.sql` | Chạy trên DB v2 có dữ liệu → cấu trúc giống hệt cài mới; chạy lại không lỗi |
| Sửa cặp cũ trên DB mô phỏng DB thật | Cặp kiểu cũ (500 điểm, không nhật ký, paired_at 00:00) → sau khởi động: 01/01/2023 19:40:00 / 20:15:30, 200 điểm = nhật ký, 6 phần thưởng; khởi động lần 2 không đổi |
| Khởi động sạch + khởi động lại 2 lần | DB mới `LoveTee_LD_E2E`: `data.sql` seed đủ; sau 2 lần khởi động lại số dòng 9 bảng không đổi; log không có lỗi, không có LazyInitializationException (`open-in-view: false`) |
| E2E API (`e2e_loveday.mjs`, 78 bước, theo mục H) | 78/78 pass trên dữ liệu vừa reset |
| `seed_love_day_reset.sql` | Chạy nhiều lần trên DB cài mới và DB migrate từ v2: OK, giữ couple_id của "Anh & Hiền" |

E2E gồm: định dạng giờ `+07:00`; 1375/1376 ngày = floor(giây/86400); 100/200 đã nhận, 365/500/730/1000 chờ nhận,
achieved_at = paired_at + số ngày, điểm chung = tổng nhật ký; nhận 365 → LOVE365 hạn đúng 30 ngày, người kia bấm lại → 409,
hai người bấm cùng lúc mốc 1000 → một 200 một 409, chỉ 1 voucher; giỏ 600.000 ₫: LOVE365 −60.000 ₫, FREESHIP mờ
"Đơn đã được miễn phí vận chuyển", LOVE500 nhập tay → "Bạn không sở hữu voucher này", giỏ 250.000 ₫: LOVE10 mờ
"Đơn từ 500.000 ₫"; đặt hàng → giảm 60.000 ₫ do backend tính, used_count +1, invoice_vouchers, LOVE365 vào "Đã dùng" của cả hai;
hủy đơn → voucher trở lại; "Tuấn & Vy" chờ vượt mốc → mốc 100 "Chờ nhận", cả hai có thông báo, không trùng; lời mời: mời SĐT
khách đã có cặp → cùng câu trả lời, không gắn lời mời; lời mời thứ hai → 409; hủy; từ chối (người mời được báo); chấp nhận →
0 ngày, paired_at = lúc chấp nhận, lời mời khác của Lan tự hủy, Minh được báo; quá hạn → expired khi đọc; admin: POS xem được,
số đạt/đã nhận khớp DB, con mắt cột mốc, sửa số ngày mốc đã đạt → 409, POS sửa → 403, trùng số ngày → 409, voucher thiếu
voucher_id → 400, customer gọi /admin → 403, "Quà cần trao" + "Đã trao" (POS → 403); rời cặp → archived + ended_at, quà chưa
nhận expired, người kia được báo, admin thấy bộ đếm dừng; người bấm nhận giữ LOVE1000, người kia mất; ghép lại → đếm từ 0.

Trình duyệt (frontend 3000 → backend test 8081): thẻ hồng "1375 ngày · 16 giờ 29 phút 05 giây · Bên nhau từ 01/01/2023 20:15"
chạy từng giây; "Tuấn & Vy" đồng hồ chạy tới 100 ngày 00:00:00 → tự gọi check-milestones, hiện "Hai bạn vừa đạt mốc 100 ngày…",
mốc 100 "Đạt lúc 08/10/2026 12:43:34" + nút Nhận quà → popup "Chúc mừng hai bạn!" (LOVE100, hạn 07/11/2026 12:43:54,
Sao chép mã / Dùng ngay → /cart); popup Chọn voucher có "Gợi ý … Dùng gợi ý", badge "Giảm nhiều nhất"; admin tab Cặp đôi: cột
"Đã yêu" chạy realtime, giờ có giây, drawer "Bên nhau từ 01/01/2023 20:15:30", "Đã yêu 1375 ngày 16:30:05", "Tạo lúc",
"Chấp nhận lúc"; con mắt cột mốc → danh sách cặp đã đạt/đã nhận. Không có lỗi console; 375 px không tràn ngang.

Lưu ý H2: "1376 ngày" đúng từ 20:15:30 mỗi ngày 08/10/2026 trở đi (ghép đôi lúc 20:15:30, một ngày yêu = đủ 24 giờ);
trước giờ đó là 1375.

## 3. Quy tắc đã làm (B1–B8)

- **B1/B2** `CoupleInvitationService`: khóa dòng `customer_profiles` (FOR UPDATE) rồi mới kiểm tra "đã có cặp active / đang có lời
  mời gửi đi" trong cùng transaction. Luôn trả "Đã gửi lời mời nếu số điện thoại hợp lệ"; chỉ gắn `invited_customer_id` + gửi thông
  báo khi SĐT thuộc khách đang hoạt động, không phải mình, chưa có cặp active (người mời vẫn thấy lời mời đang chờ để không lộ
  thông tin). Hạn 7 ngày; quá hạn chuyển `expired` bằng job mỗi phút và khi đọc. Chấp nhận: khóa hồ sơ hai người theo thứ tự id,
  `active`, `paired_at` = now (giây), hủy mọi lời mời đang chờ khác của cả hai, báo người mời. Từ chối: `declined`, báo người mời.
  "Mời số khác" = hủy lời mời cũ + gửi lời mời mới. Khách đang ở cặp active không thấy lời mời và form tạo cặp.
- **B3** `LoveDayCalculator` (backend, duy nhất) và hook `useLoveCounter` (frontend, duy nhất): giây từ `paired_at` / 86400.
  Không API nào sửa `paired_at`.
- **B4** `MilestoneService.checkAndGrant` (idempotent, dưới khóa dòng couple, UNIQUE là chốt cuối) được gọi khi mở trang
  (`GET /me/couple`), khi đồng hồ vượt mốc (`POST /couples/{id}/check-milestones`) và job `@Scheduled` mỗi 60 giây.
- **B5** Nhận quà: `UPDATE … SET status='claimed' WHERE reward_id=? AND status='achieved'` + kiểm tra số dòng. Voucher:
  `customer_id` = người bấm, `couple_id`, `milestone_id`, `expires_at = MIN(now + 30 ngày, end_date)`. Điểm: cộng
  `shared_points` + ghi `couple_point_logs` cùng transaction. Quà hiện vật: `claimed`, admin "Quà cần trao" → "Đã trao" ghi
  `fulfilled_at` và báo hai bạn. Quà chưa nhận không có hạn.
- **B6** `GET /checkout/vouchers` (và `GET /custom-requests/{id}/vouchers` cho đơn custom): backend tự tính tạm tính + phí ship,
  trả số tiền giảm hoặc lý do, đánh dấu `recommended` cho voucher giảm nhiều nhất mỗi loại; voucher của khách đã hết hạn trong
  30 ngày hiện mờ "Đã hết hạn". Tối đa 1 voucher %/số tiền + 1 voucher free ship. Khi đặt hàng backend tính lại, khóa dòng,
  đánh dấu used, ghi `invoice_vouchers`, tăng `used_count` trong transaction hóa đơn; hủy đơn → trả voucher nếu còn hạn.
- **B7** Đổi tên: cả hai người (tối đa 50 ký tự). Rời cặp: hỏi xác nhận → `archived` + `ended_at`, quà chưa nhận `expired`,
  báo người còn lại. Voucher đã nhận chỉ còn với người bấm nhận (người kia không còn thấy vì không còn cùng cặp active).
  Ghép lại = cặp mới, đếm từ 0.
- **B8** Mốc đã có cặp đạt: không đổi số ngày, loại quà, voucher, số điểm (chỉ tên/mô tả/bật-tắt; muốn đổi quà thì tắt và tạo
  mốc mới). Không trùng `required_days` đang bật. voucher → bắt buộc `voucher_id`; points → bắt buộc `reward_points`.
  ADMIN/MANAGER sửa, POS_STAFF chỉ xem, customer → 403.
- Lỗi DB: log đầy đủ ở server; client nhận câu thân thiện + `errorCode` (`DB_CONFLICT`, `DB_ERROR`, `INTERNAL_ERROR`); handler
  chung không còn trả `e.getMessage()` ra ngoài.

## 4. Script SQL cần chạy (theo thứ tự)

Trên DB thật `CouplesClothingDB_Reviewed` (đang ở v2, chưa có Love Day) — **sao lưu trước**:

```bash
sqlcmd -S localhost -U sa -P <mật khẩu> -C -f 65001 -I -i database/migrations/003_love_day.sql
```

1. `003_love_day.sql` — idempotent, có GO, `SET QUOTED_IDENTIFIER ON`. Cặp active cũ được gán `paired_at = anniversary_date 00:00`.
2. Khởi động lại backend: `data.sql` tự thêm voucher LOVE100/365/500/1000, 6 cột mốc, khách demo, "Tuấn & Vy", "Minh & Lan"
   và sửa cặp "Anh & Hiền" cũ (xem mục 1). Không cần chạy thêm script nào để có dữ liệu đúng mục E.
3. (Khi cần demo lại) `seed_love_day_reset.sql` — chỉ DB demo/test, cùng cách chạy sqlcmd ở trên: đưa "Anh & Hiền" về đúng
   mục E (giữ couple_id), seed lại "Tuấn & Vy" (cách mốc 100 ngày đúng 3 phút) và lời mời "Minh & Lan" mới; gia hạn voucher demo
   (LOVE10/FREESHIP của bản seed cũ trên DB thật chỉ còn hạn đến 02/11/2026) đến 31/12/2027.
4. (Tùy chọn) `seed_custom_demo.sql` — đã sửa để chạy được trên v3 (cặp "Anh & Hải" có `paired_at`).

Cài mới: chỉ cần `LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` (đã là v3), rồi khởi động backend.

## 5. Tài khoản test (mật khẩu `123456`)

| Email | Vai trò | Ghi chú |
| --- | --- | --- |
| admin@lovetee.com | admin | toàn quyền |
| manager@lovetee.com | manager | sửa cột mốc, "Đã trao" quà |
| pos1@lovetee.com | pos_staff | chỉ xem Love Milestone |
| cus1@gmail.com | customer | CUS001 Nguyễn Trọng Anh — "Anh & Hiền", ghép đôi 01/01/2023 20:15:30 |
| cus2@gmail.com | customer | CUS002 Phạm Thu Hiền — "Anh & Hiền" |
| love.tuan@lovetee.demo | customer | Lê Minh Tuấn — "Tuấn & Vy", sắp đạt mốc 100 ngày |
| love.vy@lovetee.demo | customer | Trần Thảo Vy — "Tuấn & Vy" |
| love.minh@lovetee.demo | customer | Đặng Văn Minh — đang mời Lan ("Minh & Lan", pending) |
| love.lan@lovetee.demo | customer | Ngô Thị Lan — được mời (0966100002), chưa có cặp |
| love.khoa@lovetee.demo | customer | Bùi Anh Khoa — chưa có cặp (thử mời / mời số khác) |
| custom.anh@lovetee.demo, custom.hai@lovetee.demo | customer | "Anh & Hải" (chỉ khi chạy `seed_custom_demo.sql`) |

## 6. File đã thêm / sửa / xóa

Thêm:
- `database/migrations/003_love_day.sql`, `database/seed_love_day_reset.sql`
- `backend/.../config/JacksonConfig.java`, `couple/controller/AdminCoupleRewardController.java`,
  `couple/dto/response/CoupleInvitationsResponse.java`, `GiftToFulfilResponse.java`, `MilestoneCoupleResponse.java`
- `frontend/src/hooks/useLoveCounter.js`, `pages/admin/milestone/GiftsTab.jsx`, `LoveCounterText.jsx`, `MilestoneCouplesModal.jsx`
- `docs/progress/LOVE_DAY_REPORT.md`

Xóa: `database/migrations/003_love_reward.sql`, `database/seed_love_reward_demo.sql` (gộp vào 003_love_day / data.sql / reset),
`couple/dto/request/CoupleInvitationRequest.java`; code chết `cancelAvailableOfCouple`, `isClaimable`, `existsByCoupleId`,
`LoveDayCalculator.today()`, `GET /vouchers/available`, cột/field `voucher_valid_days`, lý do `OTHER_COUPLE`.

Sửa:
- DB: `LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` (v3 Love Day), `LoveTee_ERD_dbdiagram_Format.dbml` (trước đây rỗng, nay sinh
  từ DB cài mới: 34 bảng, 67 khóa ngoại, index, CHECK), `ERD_Love_Tee.html`, `README.md`, `migrations/README.md`, `seed_custom_demo.sql`.
- Backend couple: entity `Couple`, `CoupleStatus`, `Milestone`, `MilestoneRewardType`, `CoupleMilestoneReward`, `CouplePointLog`;
  repository `CoupleRepository`, `CoupleMilestoneRewardRepository`; service `CoupleService`, `CoupleInvitationService`,
  `MilestoneService`, `AdminMilestoneService`, `AdminCoupleService`, `CoupleViewAssembler`, `LoveDayCalculator`,
  `LoveRewardScheduler`, `RewardSummaries`; controller `CoupleController`, `CoupleInvitationController`, `AdminMilestoneController`;
  DTO request/response tương ứng (mọi response có thời gian đều kèm `serverNow`).
- Backend khác (phần dùng chung Love Day): `voucher/` (`VoucherService`, `VoucherEligibility`, `CustomerVoucherRepository`,
  `CustomerVoucherController`, `AvailableVoucherResponse`), `checkout/` (`CheckoutController`, `CheckoutService`),
  `custom/` (`CustomRequestController`, `CustomInvoiceService` — chỉ endpoint chọn voucher), `security/SecurityConfig`,
  `common/exception/GlobalExceptionHandler`, `common/response/ErrorResponse`, `application.yml` (`open-in-view: false`),
  `application-dev.yml` (bỏ `hibernate.dialect`), `data.sql`; 4 file test.
- Frontend: `utils/formatDate.js`, `services/coupleApi.js`, `voucherApi.js`, `adminApi.js`, `pages/LoveDay.jsx`,
  `pages/loveday/*` (ActiveCouple, PendingCouple, CoupleSetup, ClaimResultModal), `components/shared/VoucherPickerModal.jsx`,
  `pages/Cart.jsx`, `pages/custom/CustomCheckout.jsx`, `pages/MyOrders.jsx` (ngày đặt dùng formatDateTime),
  `pages/admin/LoveMilestone.jsx`, `pages/admin/milestone/*` (CoupleDrawer, MilestoneFormModal, coupleStatus).

API mới / đổi đường dẫn: `GET /me/couple`, `GET /me/couple-invitations` (`{invitations, serverNow}`), `POST /couples`,
`POST /couples/{id}/cancel|accept|decline|leave|check-milestones`, `PUT /couples/{id}/name`, `GET /checkout/vouchers`,
`GET /custom-requests/{id}/vouchers`, `GET /admin/milestones/{id}/couples`, `GET /admin/couple-milestone-rewards/gifts`,
`PUT /admin/couple-milestone-rewards/{id}/fulfill`. Bỏ: `/me/couples`, `PUT /couples/{id}`, `PUT /couples/{id}/leave`,
`/couples/{id}/invitations`, `/couple-invitations/**`, `/vouchers/available`.

## 7. Chưa làm / ghi nhận ở module khác (không sửa theo mục G)

- Dữ liệu giả (`utils/mockData.js`) vẫn dùng ở `admin/Dashboard.jsx`, `admin/Customers.jsx`, `admin/ManualOrderDrawer.jsx`.
- `admin/StaffManagement.jsx` còn tự định dạng ngày bằng `toLocaleDateString` (không qua `formatDate`).
- Hóa đơn mẫu `INV-ONL-001` trong `data.sql`: giảm 50.000 ₫ nhưng không có `invoice_vouchers`, phí ship 30.000 ₫ dù đơn 500.000 ₫
  (quy tắc hiện tại miễn phí từ 499.000 ₫), thanh toán 480.000 ₫ — dữ liệu mẫu của module hóa đơn, chưa sửa.
- `POST /checkout/preview` vẫn nhận `shippingFee` từ client cho bản xem trước (tạo hóa đơn luôn tự tính lại phí ship).
- Commit: chưa commit (đặc tả lần này không yêu cầu).
- DB test cần bạn xác nhận trước khi xóa: `LoveTee_E2E_Fresh`, `LoveTee_E2E_Migrate`, `LoveTee_E2E_MigrateStop`,
  `LoveTee_E2E_Reward`, `LoveTee_LD_E2E`, `LoveTee_LD_Real`. Backend test (cổng 8081) và frontend test (cổng 3000) đang chạy trên `LoveTee_LD_E2E`.
