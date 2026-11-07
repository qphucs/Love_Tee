# Báo cáo: Tài khoản của tôi + Ví LoveTee

Ngày: 22/10/2026 · Nhánh: `main` · Tag trước khi bắt đầu: `before-my-account` · Phạm vi: DB + Backend + Frontend, khách hàng và admin.

Commit theo giai đoạn (mỗi giai đoạn đã chạy test, build, lint, thử trình duyệt và được chủ dự án xác nhận trước khi commit):

| Giai đoạn | Commit | Nội dung |
| --- | --- | --- |
| 1 | `96a78fc` | Hồ sơ, ảnh đại diện, đổi email / SĐT có mật khẩu, quy tắc mật khẩu + token cũ hết hiệu lực, ID LoveTee, sổ địa chỉ 2 cấp, chọn địa chỉ khi thanh toán |
| 2 | `bab856e` | Ví LoveTee: sổ cái, nạp (demo, sẵn sàng SePay), rút, tài khoản ngân hàng, thanh toán một phần bằng ví, hoàn / huỷ về ví, thống kê chi tiêu |
| 3 | `ee10439` | Đơn mua (tab, tìm kiếm, mua lại, huỷ có lý do), mời ghép đôi bằng ID LoveTee, Tổng quan, toàn bộ giao diện `/me` |
| 4 | (commit cuối) | Admin: Ví & giao dịch, ví + ngân hàng trong hồ sơ khách, hoàn tiền vào ví / chuyển khoản, thẻ trên Tổng quan, dữ liệu mẫu qua service, báo cáo này |

## 1. Quyết định đã chốt / chỗ khác đặc tả

| Chủ đề | Đã làm |
| --- | --- |
| Cột `wallet_balance` | Chỉ `WalletService` đổi (khoá dòng `customer_profiles` bằng `UPDLOCK`, không cho âm, ghi `wallet_transactions` trong cùng giao dịch). Entity `CustomerProfile` map cột này **chỉ đọc**, nên lưu hồ sơ không bao giờ ghi đè số dư cũ. |
| Cổng thanh toán | `PaymentGateway` (createTopupInstruction / verifyWebhook / parseWebhook). Demo: webhook JSON ký HMAC-SHA256 (header `X-LoveTee-Signature`). SePay: khung, webhook trả 501, đánh dấu `TODO đối chiếu tài liệu SePay khi tích hợp` (không đoán định dạng). Nút "Giả lập đã chuyển khoản" đi qua **đúng** handler webhook; không tồn tại ở profile `prod`. |
| Mã QR nạp tiền | Ảnh QR chuẩn VietQR từ dịch vụ công khai `img.vietqr.io` (gửi đi: số tài khoản shop, số tiền, mã lệnh). Không tải được ảnh thì trang vẫn hiện thông tin chuyển khoản. |
| Danh sách ngân hàng | `resources/banks/vn-banks.json`, lấy từ danh sách công khai VietQR / NAPAS (67 ngân hàng có BIN), tải 21/10/2026. |
| Giới hạn rút / ngày | 3 lần và 20.000.000 ₫ tính các yêu cầu **không** bị huỷ / từ chối (tiền đã về ví). |
| Hoàn tiền "Chuyển khoản" | Phần khách trả bằng ví **luôn** về ví; chỉ phần còn lại được ghi là chuyển khoản (tới tài khoản đã xác minh, kèm mã giao dịch). Thêm lựa chọn "Chỉ ghi nhận" cho khách tại quầy / hoàn ngoài hệ thống. |
| Xác minh tài khoản ngân hàng | Giao diện `BankAccountVerifier` (bản demo để chờ). Ngoài nút demo cho khách (không có ở `prod`), **admin xác minh tay** trong hồ sơ khách — nếu không, ở `prod` không ai rút được tiền cho tới khi có dịch vụ thật. |
| Gỡ tài khoản ngân hàng | `PUT /me/bank-accounts/{id}/status { isActive:false, currentPassword }` (giống sổ địa chỉ); nút demo xác minh ở `…/{id}/verification`. |
| Lệnh nạp sai số tiền | Admin chọn "Cộng số thực nhận" (cộng `received_amount`, lệnh hoàn tất) hoặc "Đã hoàn lại cho khách" (đóng lệnh, ví không đổi); bắt buộc ghi chú, ghi người xử lý, báo khách. |
| Giới hạn tra cứu ID LoveTee | 20 lần tra cứu + mời / giờ / tài khoản, giữ trong bộ nhớ (1 instance); khởi động lại backend thì đếm lại. |
| Mời ghép đôi | Chỉ bằng ID LoveTee; `couples.invited_phone` chỉ còn ở dữ liệu cũ. Người được mời đang có cặp đôi vẫn được gắn lời mời nhưng không thấy / không nhận thông báo (người mời không biết điều đó). Chấp nhận lời mời cũng phải qua hộp xác nhận. |
| Điện thoại | `/me` là menu; "Tổng quan" mở ở `/me/overview`. Chi tiết yêu cầu custom giữ toàn chiều rộng (ngoài layout tài khoản) vì có ảnh xem trước áo. |
| Dữ liệu mẫu | `WalletDemoSeeder` tắt mặc định, chỉ chạy khi có `--app.demo.wallet-seed=true` và không phải `prod`; đi qua service thật; khách đã có lịch sử ví thì bỏ qua (chạy lại không nhân đôi). |

## 2. Kết quả kiểm thử (giai đoạn 4, trên mã cuối)

| Hạng mục | Kết quả |
| --- | --- |
| `mvn test` | 295/295 pass (247 sau giai đoạn 1 → +48 ở giai đoạn 2–4: ví, nạp / webhook, rút, ngân hàng, hoàn / huỷ về ví, đồng thời không âm, admin xử lý lệnh sai số tiền, lời mời bằng ID, profile prod) |
| `npm run build` | OK |
| `npm run lint` (oxlint) | 0 lỗi; chỉ còn cảnh báo `set-state-in-effect` theo kiểu gọi API trong effect của cả dự án |
| E2E API giai đoạn 2 | 54/54 (gồm 15 lần trừ ví song song trên SQL Server thật: đúng 4 thành công, số dư không âm) |
| E2E API giai đoạn 3 | 31/31 |
| Dữ liệu mẫu qua service | 5 khách demo seeded (nạp đúng / sai số tiền / chờ chuyển, rút chờ duyệt / đã chuyển / bị từ chối / khách huỷ, tài khoản ngân hàng đã / chưa xác minh, điều chỉnh, đơn trả một phần bằng ví) |
| `checks/wallet_invariant.sql` | 0 dòng ở cả 4 mục, cả sau khi seed và sau loạt thao tác admin trên trình duyệt |
| `checks/stock_invariant.sql` | Mục [1] (bất biến) 0 dòng; mục [3] chỉ còn các dòng cũ trước migration 006 như đã ghi chú trong file |

### Checklist trình duyệt (admin, 10 mục)

1. Tổng quan admin: thẻ "2 yêu cầu rút tiền đang chờ (300.000 ₫)" + số lệnh nạp sai số tiền, bấm mở "Ví & giao dịch". ✔
2. "Ví & giao dịch": 4 thẻ tổng hợp, tab Yêu cầu rút với số tài khoản đầy đủ + nút sao chép. ✔
3. Duyệt → "Đã chuyển" kèm mã giao dịch (bắt buộc); ghi người xử lý + thời gian; khách nhận 2 thông báo. ✔
4. Từ chối: thiếu lý do bị chặn; có lý do → tiền về ví khách, thẻ "chờ duyệt" về 0. ✔
5. Tab Lệnh nạp: lệnh sai số tiền → "Cộng số thực nhận" có ghi chú → hoàn tất, cộng đúng 150.000 ₫. ✔
6. "Đã hoàn lại cho khách" → lệnh đóng, ví không đổi; tab Giao dịch nhận được hiện kết quả khớp / sai số tiền. ✔
7. Hồ sơ khách (drawer): khối Ví (số dư, đã nạp / rút, 10 giao dịch) + Tài khoản ngân hàng → Xác minh qua hộp xác nhận. ✔
8. "Điều chỉnh" +20.000 ₫ có lý do → hộp xác nhận nêu số dư trước / sau → dòng sổ ví mới. ✔
9. Hoàn tiền đơn có phần trả bằng ví: chọn "Chuyển khoản" (tài khoản ACB đã xác minh + mã GD) → lịch sử đơn ghi "Hoàn 100.000 ₫ (phần trả bằng ví) vào Ví LoveTee; Hoàn chuyển khoản 180.000 ₫ tới ACB ****0044 – mã GD …". ✔
10. Cài đặt: "Tài khoản nhận tiền nạp (liên kết SePay)"; thông báo ví của khách mở đúng trang. ✔

Không có lỗi console. Các trang khách (giai đoạn 1–3) đã thử ở 375 px, không tràn ngang.

## 3. Danh sách file chính

### Database
- `database/migrations/007_my_account.sql` — love_id, avatar, love_id_changes, accounts.password_changed_at, sổ địa chỉ 2 cấp.
- `database/migrations/008_wallet.sql` — wallet_balance, wallet_transactions, customer_bank_accounts, wallet_topups (LTNAP), wallet_withdrawals (LTRUT), payment_webhook_events, phương thức `wallet`, loại thông báo `wallet`, store_settings.bank_*.
- `database/checks/wallet_invariant.sql` — 4 kiểm tra chỉ đọc.
- `database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` (cài mới = v8, 42 bảng, 79 FK), `LoveTee_ERD_dbdiagram_Format.dbml`, `ERD_Love_Tee.html`, `README.md`, `migrations/README.md`.
- `backend/src/main/resources/data.sql`, `database/seed_love_day_reset.sql` — lời mời demo bằng ID, ID LoveTee cố định của 5 khách demo.

### Backend
- `myaccount/` — hồ sơ, ID LoveTee, sổ địa chỉ, `MyOverviewService` + `GET /me/overview`.
- `address/` — danh mục đơn vị hành chính 2025 (`resources/address/…json`).
- `wallet/` — entity, repository, `WalletService`, `TopupService`, `PaymentWebhookService`, `TopupExpiryJob`, `WithdrawalService`, `BankAccountService`, `WalletQueryService`, `WalletAdminService`, gateway demo / SePay, `DemoTopupSimulator` (không ở prod), `demo/WalletDemoSeeder`, controller khách / webhook / admin.
- `checkout/` — `InvoiceWalletPayments` (trả bằng ví, hoàn khi huỷ, hoàn tiền), `MyOrderService` + `/me/orders`, sửa `InvoiceService`, `InvoiceStatusService`, `ShopInvoiceService`, v2 `PATCH /staff/invoices/{id}` nhận cách hoàn tiền.
- `couple/` — `CoupleLookupLimiter`, tra cứu + mời bằng ID, `CoupleSummaryService` + `/me/couple/summary`.
- `shop/` — tài khoản nhận tiền nạp trong `store_settings`.

### Frontend
- `pages/account/` — Tổng quan, Hồ sơ, Sổ địa chỉ, Đổi mật khẩu, Ví (tổng quan, nạp, chi tiết lệnh nạp + QR + đếm ngược + hỏi lại 5 giây, rút, lịch sử), Tài khoản ngân hàng, Thống kê chi tiêu, Đơn mua, Hồ sơ couple.
- `pages/admin/WalletAdmin.jsx`, `components/wallet/CustomerWalletSection.jsx`, `components/invoices/RefundModal.jsx`, thẻ ví trên `pages/admin/Dashboard.jsx`, trường tài khoản nhận tiền trong `StoreSettingsSection.jsx`.
- `components/couple/InviteByIdForm.jsx`, `hooks/useCoupleActions.js`, `hooks/useReorder.js`, `routes/LegacyRedirect.jsx` (`/orders` → `/me/orders`).

## 4. Chạy migration trên DB thật (CouplesClothingDB_Reviewed)

> **Sao lưu trước khi chạy.** Claude không chạy script nào lên DB thật; các lệnh dưới đây để chủ dự án tự chạy.

```bash
sqlcmd -S localhost -U sa -P <mật khẩu> -C -Q "BACKUP DATABASE CouplesClothingDB_Reviewed TO DISK = N'D:\backup\CouplesClothingDB_Reviewed_before_my_account.bak' WITH INIT, COMPRESSION"
```

```bash
sqlcmd -S localhost -U sa -P <mật khẩu> -C -f 65001 -I -b -i database/migrations/007_my_account.sql
```

```bash
sqlcmd -S localhost -U sa -P <mật khẩu> -C -f 65001 -I -b -i database/migrations/008_wallet.sql
```

```bash
sqlcmd -S localhost -U sa -P <mật khẩu> -C -f 65001 -I -d CouplesClothingDB_Reviewed -i database/checks/wallet_invariant.sql
```

- Hai migration chạy lại nhiều lần không lỗi; 008 tự dừng (không đổi gì) nếu DB chưa ở v7.
- Sau 008 mọi ví = 0 nên kiểm tra ví trả 0 dòng.
- Backend bản này cần cấu trúc v8. Lần khởi động đầu, backend tự cấp ID LoveTee cho khách online chưa có.
- Thư mục `D:\backup` phải có sẵn (hoặc đổi đường dẫn). Nếu `COMPRESSION` không được hỗ trợ (bản Express cũ), bỏ `, COMPRESSION`.

## 5. Cấu hình

| Biến / thuộc tính | Ý nghĩa |
| --- | --- |
| `PAYMENT_PROVIDER` (`app.payment.provider`) | `demo` (mặc định) hoặc `sepay` |
| `PAYMENT_DEMO_WEBHOOK_SECRET` | Khoá HMAC của webhook demo; dev có khoá mặc định, prod để trống = mọi webhook demo bị từ chối (501) |
| `SEPAY_API_KEY`, `SEPAY_ACCOUNT_NUMBER` | Dành cho tích hợp SePay (chưa dùng) |
| `app.payment.topup-expiry-minutes` | Hạn lệnh nạp, mặc định 30 |
| `--app.demo.wallet-seed=true` | Tạo dữ liệu mẫu ví qua service (dev, chạy 1 lần) |

Nạp tiền chỉ mở khi admin đã khai báo tài khoản nhận ở Cài đặt > Thông tin cửa hàng.

## 6. Chưa làm / để sau

- POS chưa thanh toán bằng ví.
- Tích hợp SePay thật (xác thực webhook, định dạng, QR của SePay) — xem các `TODO` trong `SepayPaymentGateway`.
- Dịch vụ xác minh chủ tài khoản ngân hàng tự động (hiện admin xác minh tay / nút demo).
- Giao dịch "không khớp lệnh nào" chỉ hiển thị để đối soát; chưa có thao tác gán vào ví khách (dùng "Điều chỉnh" có lý do).
- Bộ đếm giới hạn tra cứu ID nằm trong bộ nhớ (nhiều instance sẽ cần lưu chung).
- Single-store giai đoạn D (tài liệu) vẫn còn mở từ trước.

## 7. Dữ liệu và DB test do Claude tạo (chờ xác nhận để xoá)

- DB test: `LoveTee_SS_Migrate` (v8, có dữ liệu mẫu ví), `LoveTee_MA_Fresh` (v8 cài mới), `LoveTee_SS_Fresh`, `LoveTee_AC_Fresh`, cùng 3 DB test trước đó đang chờ xác nhận. Chưa xoá DB nào.
- Tài khoản test trên `LoveTee_SS_Migrate`: `ma.a…`, `ma.b…`, `vi.a…`, `vi.b…`, `p3.a…`, `p3.b…`, `p3.c…` `@lovetee.test` (mật khẩu `matkhau123` hoặc `MatKhauMoi2026`). Đơn test đã huỷ / hoàn.
- DB thật `CouplesClothingDB_Reviewed`: không chạy script nào.
