# LoveTee

[![CI](https://github.com/qphucs/Love_Tee/actions/workflows/ci.yml/badge.svg)](https://github.com/qphucs/Love_Tee/actions/workflows/ci.yml)

LoveTee la website ban ao cap doi, custom ao va Love Day reward, kem khu ban hang tai quay cho nhan vien cua hang.

## Tech stack

- Frontend: React + Vite
- Backend: Spring Boot Java 21
- Database: SQL Server

## Project structure

- frontend: giao dien khach hang (/), khu nhan vien (/staff) va quan tri (/admin)
- backend: REST API Spring Boot
- desktop-pos: app bán hàng tại quầy cho Windows (bộ cài .msi, in hoá đơn máy in nhiệt), xem `desktop-pos/README.md`
- database: SQL Server script, migrations va DBML ERD
- docs: API contract va tai lieu lam viec nhom

## Vai tro va ma tran quyen

He thong co dung 3 vai tro (`accounts.role`): `customer`, `staff`, `admin`.
Backend la lop chan that (SecurityConfig + kiem tra pham vi cua hang trong service); frontend chi dieu huong cho dung.

| Chức năng | customer | staff | admin |
|---|---|---|---|
| Giao diện mua sắm (trang chủ, giỏ, Love Day…) | có | KHÔNG (tự chuyển về /staff/pos) | giữ như hiện tại |
| Bán hàng tại quầy (POS): đăng nhập là bán, không có ca | không | có (cửa hàng của mình) | có, kèm nút "Chuyển khu vực" |
| Hoá đơn | đơn của mình | xem + xử lý đơn online, hoá đơn POS của cửa hàng mình; không hoàn tiền | toàn quyền, kể cả hoàn tiền |
| Xuất nhập tồn (kho) | không | xem tồn, lập phiếu nhập kho, xem phiếu và lịch sử | toàn quyền: thêm phiếu xuất kho, xuất huỷ, cửa hàng & kho |
| Khách hàng | không | tìm, xem, tạo mới, sửa tên/SĐT | toàn quyền, kể cả khoá |
| Sản phẩm, danh mục, giá | không | chỉ xem (qua POS và kho) | có |
| Voucher, Love Milestone, Custom, nhân viên, cài đặt, tổng quan | không | KHÔNG | có |

- API: `/api/v1/admin/**` chỉ ADMIN; `/api/v1/pos/**`, `/api/v1/staff/**` cho STAFF và ADMIN; cart, checkout, `me/**`,
  couples, vouchers… chỉ CUSTOMER. API v2 (`/api/v2`, chuẩn REST: không bọc envelope, 201/204, lỗi Problem Details)
  chạy song song với cùng quyền; v1 giữ nguyên. Xem `docs/api/LoveTee_API_v2.md`.
- Mỗi nhân viên (`staff`) bắt buộc có `staff_profiles.store_id`; cửa hàng luôn lấy từ hồ sơ, không tin `storeId` client gửi.
- Đăng nhập xong: customer → `/`, staff → `/staff/pos`, admin → `/admin`. Mở trang của vai trò khác sẽ được chuyển về
  trang chủ của vai trò mình (customer kèm thông báo không có quyền).
- Token cấp cho vai trò cũ (`manager`, `pos_staff` trước migration 004) bị từ chối (401): đăng nhập lại.

## Bán hàng tại quầy (POS)

- **Phải mở ca mới bán được.** Mở ca: đếm tiền mặt đầu ca; nhân viên chỉ mở trong ca làm đã duyệt của lịch làm, admin
  mở lúc nào cũng được. Hoá đơn và phiếu đổi / trả tại quầy thuộc ca đang mở của người bán.
- **Ca bán hàng** (menu trái): tab Ca hiện tại (két, doanh thu, hoá đơn, thu / chi, hàng bán) và Lịch sử ca.
- **Thu / chi trong ca** (trang Ca bán hàng): ghi tiền mặt lấy ra khỏi két (trả phí ship, mua túi...) hoặc bỏ thêm vào
  (tiền lẻ), mỗi khoản có lý do và người ghi; không chi quá số tiền két đang có (migration 040).
- **Chốt ca** (trang riêng: báo cáo bên trái, kiểm đếm két bên phải): tiền mặt phải có = đầu ca + tiền mặt bán − tiền mặt hoàn khách + thu − chi. Nhân viên đếm két (theo
  từng mệnh giá hoặc nhập tổng); lệch tiền thì bắt buộc ghi lý do. Phiếu chốt ca in được; admin xem **Lịch sử ca**.
- Trang `/staff/pos`: ô tìm kiếm (tên, ID, SKU; quét SKU rồi Enter) và nút **Đổi / trả** trên lưới sản phẩm; bên phải là
  các tab đơn, khách hàng, giỏ, voucher và thanh toán.
- Thanh toán tại quầy: **Tiền mặt**, **Chuyển khoản** (QR) hoặc kết hợp hai cách. Thẻ (`card_pos`) không còn nhận: API trả
  400 cho hoá đơn mới; hoá đơn cũ trả bằng thẻ vẫn hiện nhãn "Thẻ (máy POS)".
- Admin thấy nút **Chuyển khu vực** ở header POS (Quản trị / Bán tại quầy / Cửa hàng online), giống header Quản trị;
  nhân viên không thấy nút này.

## Dữ liệu: xoá mềm, mã tự sinh, kho

- **Hệ thống dùng xoá mềm.** Không có API xoá dữ liệu nghiệp vụ (chỉ giỏ hàng xoá được dòng). Mỗi bảng có trạng thái
  bật/tắt (`is_active` hoặc `status`); bản ghi bị tắt ẩn khỏi cửa hàng và POS nhưng vẫn hiện trong admin (lọc "Ngừng").
  - "Xoá" sản phẩm = **Ngừng kinh doanh**: bị chặn nếu còn đơn online chưa xác nhận (báo mã đơn); nếu không, trong một
    transaction: tắt sản phẩm và mọi biến thể, đưa tồn kho mọi SKU ở mọi nơi về 0 (mỗi dòng ghi một biến động
    `discontinue`). "Kinh doanh lại" bật lại với tồn 0, phải nhập kho mới bán được. Biến thể ngừng tương tự cho SKU đó.
  - Danh mục không tắt được khi còn sản phẩm đang bán hoặc danh mục con đang hoạt động. Cửa hàng không tắt được khi còn
    nhân viên; luôn có đúng một kho tổng đang hoạt động (kho của đơn online).
  - Khách hàng chỉ khoá / mở khoá (điểm không sửa tay). Nhân viên: "nghỉ việc" khoá tài khoản,
    email đăng nhập không đổi, admin đặt lại được mật khẩu. Voucher, cột mốc: bật / tắt. Voucher đã dùng hoặc đã cấp chỉ
    được gia hạn ngày kết thúc, tăng giới hạn lượt dùng hoặc bật / tắt.
- **Mã tự sinh, không sửa được:** danh mục DM0001, sản phẩm SP000001, cột mốc CM001 (cột tính toán trong SQL Server), khách
  hàng CUS000001, nhân viên NV001, voucher VC000001 (hoặc mã admin đặt khi tạo), SKU
  `{mã SP}-{MÀU}-{SIZE}` (thêm -NAM / -NU cho biến thể theo giới tính), phiếu kho PN (nhập) / PX (xuất) / PH (xuất huỷ) + 6 số (phiếu PK kiểm kê cũ chỉ còn trong dữ liệu cũ), cửa hàng mới CH + số.
- **Kho là nguồn duy nhất của số lượng:** chỉ đổi qua phiếu nhập kho, phiếu xuất kho, phiếu xuất huỷ,
  ngừng kinh doanh, bán tại quầy, đơn online (trừ khi xác nhận) và hoàn kho khi huỷ. Mọi thay đổi ghi `stock_movements`
  trong cùng transaction, khoá dòng tồn kho, không bao giờ âm. Bất biến `stock_quantity = SUM(change_qty)`:
  `database/checks/stock_invariant.sql` (0 dòng là đúng).
- **Xuất nhập tồn** (`/admin/inventory`): 4 tab Số tồn, Nhập hàng (phiếu PN), Xuất hàng (phiếu xuất hàng PX: trả nhà cung
  cấp, dùng nội bộ, tặng...; xuất huỷ PH cho hàng hỏng; chỉ admin lập, lý do bắt buộc, không vượt tồn) và Lịch sử (sổ kho).
  Phiếu đã lưu không sửa được. Dòng kiểm kê cũ (loại `adjust`) vẫn hiện trong Lịch sử với nhãn "Kiểm kê (cũ)".
- **Đơn online và quầy dùng chung một số tồn (toàn bộ hàng ở quầy):** quầy được bán trước, đơn online chờ xác nhận không chặn
  quầy (quầy chỉ thấy dòng nhắc). Chỉ admin xác nhận đơn online, sau khi nhân viên lấy đủ áo; lúc đó mới trừ kho, không đủ thì
  không xác nhận được và admin bấm **Huỷ vì hết hàng**. Luồng: Chờ xác nhận → Đã xác nhận → Đang giao → Hoàn thành; nhân viên chỉ
  chuyển Đang giao và Hoàn thành. Đơn chờ quá 24 giờ thì admin nhận thông báo nhắc.
- **Giữ hàng của đơn online (giữa các khách online):** đơn chờ xác nhận được trừ khỏi số khách online còn đặt được (tồn − hàng đang giữ). Đơn trả bằng **chuyển khoản**
  chỉ giữ hàng `lovetee.order.payment-hold-minutes` phút (mặc định 120, cột `invoices.payment_expires_at`); quá hạn mà chưa có tiền,
  job mỗi phút tự huỷ đơn (nhả hàng, hoàn voucher và phần đã trả bằng ví). Nhân viên đối chiếu sao kê rồi bấm **Xác nhận đã nhận tiền**
  (nhập mã giao dịch ngân hàng, mỗi mã dùng một lần): đơn thành đã thanh toán, hết hạn giữ hàng và mới xác nhận đơn được. COD và đơn
  trả hết bằng ví không có hạn. **Giao thất bại:** đơn đang giao huỷ được (ghi lý do), hàng về kho một lần và tiền đã trả hoàn vào ví.
  Sổ kho chặn trừ / hoàn kho hai lần cho cùng hoá đơn và SKU (`UX_stock_movements_once`).

## Tài khoản mẫu (mật khẩu 123456, từ backend/src/main/resources/data.sql)

| Email | Vai trò | Ghi chú |
|---|---|---|
| admin@lovetee.com | admin | |
| manager@lovetee.com | admin | có hồ sơ nhân viên ở cửa hàng 1 nên bán tại quầy được |
| pos1@lovetee.com | staff | cửa hàng 1 (ST-HN-01) |
| pos2@lovetee.com | staff | cửa hàng 2 (ST-HCM-01) |
| cus1@gmail.com, cus2@gmail.com | customer | cặp "Anh & Hiền" |

## Áo đơn, áo cặp và giá giảm sản phẩm

- Mỗi sản phẩm bán trong bộ sưu tập **Áo đơn** (giá từng áo, mua 2 áo vẫn tính 2 lần giá đơn). Khi admin bật **Mở bán áo cặp**,
  sản phẩm còn nằm trong bộ sưu tập **Áo cặp**: 1 cặp = 2 áo của sản phẩm đó, mỗi áo khách tự chọn size và màu (cùng một biến thể
  hai lần cũng được); số lượng tính theo cặp (4 áo = 2 cặp, giá = 2 × giá cặp). Shop: `/products` (Áo đơn), `/products?collection=pair`.
- **Giá gốc đơn** = giá bán chung (`price_base`, không phải giá vốn); biến thể có giá riêng giữ giá riêng. **Giá gốc cặp** tự suy ra
  = giá gốc 2 áo (2 × giá bán đơn khi cả hai dùng giá chung).
- **Chương trình giảm giá** (admin → Khuyến mãi & voucher → Chương trình giảm giá, mã `KM000001`): tên, % giảm (1–90), thời gian
  bắt đầu – kết thúc và danh sách sản phẩm. Trong thời gian đó giá áo = giá gốc × (100 − %) / 100, làm tròn 1.000 ₫ (biến thể giá
  riêng giảm cùng %). Đây là giá **trước voucher**. Mỗi sản phẩm chỉ ở 1 chương trình đang bật tại một thời điểm. Đang diễn ra:
  không đổi % và ngày bắt đầu; đã kết thúc: chỉ xem; chỉ xoá được chương trình chưa bắt đầu (còn lại thì tắt).
- **Giá giảm áo cặp** (`pair_price`) vẫn nhập trong form sản phẩm, có thể đặt thời hạn. Khi có chương trình, giá cặp lấy mức rẻ hơn
  giữa giá giảm áo cặp và giá gốc cặp sau giảm %, nên cặp không bao giờ đắt hơn 2 áo lẻ đang giảm. Khách thấy giá gốc gạch và giá đã giảm.
- Giá cặp chia cho 2 dòng theo tỷ lệ giá gốc, tổng đúng bằng giá cặp: trả 1 áo của cặp tại quầy hoàn đúng phần của áo đó.
- Voucher và đơn tối thiểu tính trên tạm tính **sau** giá giảm / giá cặp. Voucher bên khách hiện dạng
  `MÃ - Giảm 10%` / `MÃ - Giảm 50.000 ₫`.
- Một chỗ tính giá cho shop, giỏ, hoá đơn và quầy: `ProductPricing` (backend). DB cũ: chạy `database/migrations/026_pair_and_sale_price.sql`, `027_card_flip_minigame.sql`, `028_promotions.sql` (chuyển `sale_price` cũ thành chương trình).

## Run frontend

cd frontend
npm install
npm run dev

## Tính phí giao hàng theo khoảng cách

Backend tự tính phí vận chuyển khi preview checkout và khi tạo hoá đơn (client gửi `shippingFee` lên bị bỏ qua):
địa chỉ giao hàng được geocode, quãng đường lái xe từ cửa hàng tới đó được gọi API bản đồ (Google-free).

- `LOVETEE_SHIPPING_PROVIDER=auto` (mặc định): dùng **Goong Maps** khi có `GOONG_API_KEY`, nếu không dùng **OSRM + Nominatim** (không cần key). Có thể ép `goong`, `osrm` hoặc `offline`.
- Toạ độ cửa hàng: `LOVETEE_SHIPPING_SHOP_LAT` / `LOVETEE_SHIPPING_SHOP_LNG` (mặc định trung tâm Hà Nội); nếu bỏ trống, backend geocode địa chỉ trong `store_settings.address`.
- Mọi đơn online đều tính phí ship (không còn ngưỡng miễn phí). Bảng phí theo quãng đường: ≤5 km 20.000 ₫, ≤20 km 30.000 ₫, ≤50 km 40.000 ₫, ≤150 km 50.000 ₫, trên 150 km cộng 5.000 ₫ mỗi 50 km bắt đầu, tối đa 200.000 ₫. Cộng 5.000 ₫ mỗi 500 g bắt đầu sau 500 g đầu; miễn phí từ 499.000 ₫ tiền hàng.
- API lỗi/timeout/không tìm thấy địa chỉ: fallback về phí ước lượng theo tỉnh như cũ (cùng miền / khác miền). Không bao giờ chặn đặt hàng. Kết quả geocode/route được cache ngắn hạn (`LOVETEE_SHIPPING_CACHE_TTL_SECONDS`, mặc định 600 giây).
- `previewCheckout` trả `shippingDistanceMeters`, `shippingDurationSeconds`, `shippingSource` (`goong` / `osrm` / `estimate`); ba giá trị này cũng được lưu trên hoá đơn (`shipping_distance_m`, `shipping_duration_s`, `shipping_source`, migration 025) để giải thích lại phí sau này.

## Run backend

cd backend
mvn spring-boot:run

Môi trường thật: chạy với `SPRING_PROFILES_ACTIVE=prod` và đặt các biến `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`,
`JWT_SECRET` (tối thiểu 32 ký tự), `LOVETEE_CORS_ALLOWED_ORIGINS`. Profile `dev` dùng khoá mặc định công khai trong repo,
không mở ra internet (demo qua ngrok: dùng `start-demo.bat`, script tự tạo khoá ngẫu nhiên).

## Mail thiệp cảm ơn và đăng nhập Google (tuỳ chọn)

Chưa đặt các biến dưới đây thì app vẫn chạy bình thường: không gửi mail, ẩn nút Google.

- **Mail thiệp cảm ơn** (Gmail SMTP): gửi một lần cho mỗi đơn online. Đơn COD / ví gửi ngay khi đặt; đơn chuyển
  khoản gửi khi tiền về (SePay hoặc admin bấm "Đã nhận chuyển khoản").
  1. Bật Xác minh 2 bước cho Gmail của shop, tạo "Mật khẩu ứng dụng" tại https://myaccount.google.com/apppasswords.
  2. `setx MAIL_USERNAME "gmail-cua-shop@gmail.com"` và `setx MAIL_APP_PASSWORD "mat-khau-ung-dung-16-ky-tu"`.
  3. Tuỳ chọn: `LOVETEE_SHOP_URL` (link "Xem đơn hàng" trong mail, mặc định http://localhost:5173), `MAIL_FROM_NAME`.
- **Đăng nhập Google**:
  1. Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID, loại "Web application".
  2. Authorized JavaScript origins: `http://localhost:5173`, `http://localhost:3000` (thêm domain ngrok nếu demo qua ngrok).
  3. `setx GOOGLE_CLIENT_ID "xxxx.apps.googleusercontent.com"` (Client ID không phải bí mật).
  - Chỉ tài khoản khách dùng được. Email trùng tài khoản khách sẵn có thì tự liên kết; tài khoản mới chưa có mật khẩu
    và SĐT, khách đặt mật khẩu ở "Đổi mật khẩu" và bổ sung SĐT ở "Hồ sơ".

Mở terminal mới (để nhận biến vừa `setx`) rồi chạy lại backend. `start.bat` báo trạng thái BẬT/TẮT của hai tính năng.

## Database

Cài mới: `database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` (v5). DB cũ: chạy các migration trong
`database/migrations` theo thứ tự (xem `database/migrations/README.md`).

## Important docs

- docs/api/LoveTee_API_Contract_v1.md
- docs/api/LoveTee_API_v2.md
- database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql
- database/migrations/README.md
