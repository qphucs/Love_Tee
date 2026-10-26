# Báo cáo: API v2

Quyết định đã chốt: v2 **chuẩn hoá REST**, dùng lại service và nghiệp vụ của v1; **v1 giữ nguyên**; frontend **chuyển dần**
sang v2 theo từng nhóm; làm theo giai đoạn, xong mỗi giai đoạn test, báo cáo rồi dừng chờ xác nhận. Quy ước và danh sách
endpoint: `docs/api/LoveTee_API_v2.md`. Nhánh `main`, **chưa commit**.

## Giai đoạn 1 — Công khai và khách hàng (xong, đã xác nhận)

### Đã làm
- **Nền tảng v2** (`com.lovetee.v2.common`, `common/response`): trả thẳng tài nguyên (không bọc envelope), 201 + `Location`
  khi tạo, 204 khi không có nội dung; trang `{ items, page, size, totalItems, totalPages }`; `page` / `size` / `sort`
  được kiểm tra (sai → 400, liệt kê giá trị dùng được); lỗi theo Problem Details (`application/problem+json`, `detail`
  tiếng Việt, `code` cố định, `errors` theo trường). `GlobalExceptionHandler` và `SecurityErrorHandler` chọn dạng lỗi theo
  đường dẫn: cùng mã HTTP và câu thông báo cho cả hai phiên bản, v1 giữ nguyên thân lỗi cũ. v2 có thêm 405 (sai phương thức)
  và 415 (sai Content-Type); v1 vẫn trả như trước.
- **38 endpoint v2**: đăng ký / đăng nhập / làm mới token / đăng xuất, tài khoản của tôi, danh mục, sản phẩm, cột mốc, giỏ
  hàng, xem trước đơn, voucher cho giỏ, đặt đơn, đơn của tôi (phân trang, lọc trạng thái), huỷ đơn, ví voucher, kiểm tra mã,
  Love Day (mời, chấp nhận, từ chối, huỷ lời mời, đổi tên, rời, kiểm tra cột mốc, nhận quà), thông báo.
- **Quyền**: thêm các đường dẫn `/api/v2` vào `SecurityConfig` với đúng quyền như v1 (kể cả `/api/v2/admin/**`,
  `/api/v2/staff/**`, `/api/v2/pos/**` cho các giai đoạn sau). CORS cho đọc header `Location`.
- **Frontend**: `apiClient.js` có thêm `apiV2` (trả tài nguyên, `null` khi 204, lỗi `ApiError` với `code`). Chuyển sang v2:
  `authApi`, `productApi`, `cartApi`, `invoiceApi`, `voucherApi` (trừ voucher của đơn custom), `coupleApi`,
  `notificationApi`. Trang thay đổi: Trang chủ, Sản phẩm (sort mới `createdAt,desc` / `price,asc`…, link cũ
  `?sort=price_asc` tự về mặc định), **Đơn của tôi có phân trang** (page / size trên URL), Love Day (giữ câu "Đã gửi lời mời
  nếu số điện thoại hợp lệ" mà v1 trả trong envelope).
- Sửa thêm `<Pagination>` dùng chung: trang vượt quá số trang (link cũ, dữ liệu vừa giảm) hiện "Trang 3 không có dòng nào
  (2 dòng). Về trang 1" thay cho "Hiển thị 11–2 / 2".
- Trang tra cứu API (artifact) có thêm v2: lọc theo phiên bản, mã thành công (200 / 201 / 204), mục "API v2 khác v1 ở đâu".

### File thêm / sửa
- Backend mới: `common/response/ApiVersion.java`, `common/response/ApiProblem.java`,
  `v2/common/{V2Page, V2Paging, SortParam}.java`, `v2/shop/{AuthV2Controller, CatalogV2Controller, CartV2Controller,
  MyInvoiceV2Controller, MyVoucherV2Controller, CoupleV2Controller, NotificationV2Controller}.java`; test
  `v2/common/{V2ErrorFormatTest, SortParamTest}.java`, `v2/shop/ShopV2ControllerTest.java`.
- Backend sửa: `common/exception/GlobalExceptionHandler.java`, `security/SecurityErrorHandler.java`,
  `security/SecurityConfig.java`.
- Frontend sửa: `services/{apiClient, authApi, productApi, cartApi, invoiceApi, voucherApi, coupleApi, notificationApi}.js`,
  `pages/{Home, ProductList, MyOrders, LoveDay}.jsx`, `components/shared/Pagination.jsx`.
- Tài liệu: `docs/api/LoveTee_API_v2.md` (mới), `README.md`.

### Kiểm thử

| Hạng mục | Kết quả |
|---|---|
| `mvn test` | **204** pass (191 + 13 mới: dạng lỗi v1 không đổi / v2 Problem Details, 405, 415, lỗi 500 không lộ chi tiết; sort / page / size; 201 + Location, 204, trang không có `content` / `totalElements`, lọc + sắp xếp đơn của tôi) |
| E2E API v2 | **70/70** trên backend test 8081: đăng ký 201, trùng email, lỗi theo trường, đổi mật khẩu rồi đăng nhập lại; sắp xếp giá tăng / giảm đúng thứ tự, sort kiểu v1 bị từ chối, size 0 / page −1 → 400, lọc size áo; giỏ hàng 201 / PATCH / PUT → 405 / 204; đặt đơn 201, giỏ được làm trống, đơn của tôi phân trang + lọc, đơn người khác 404, huỷ, huỷ lần hai 409; ví voucher; mời → chấp nhận → đổi tên → rời → 204; thông báo; 401 / 403 / 404 / 405 đều là Problem Details; v1 vẫn trả envelope và ErrorResponse |
| E2E v1 (hồi quy) | Admin CRUD giai đoạn 1: **94/94**, giai đoạn 2: **56/56** |
| Frontend | `npm run build` OK, oxlint 0 lỗi |
| Trình duyệt (khách cus1) | đăng nhập qua form, trang chủ, sản phẩm (sắp xếp + lọc), thêm giỏ, tăng số lượng, chọn voucher, nhập mã sai ("Mã voucher không tồn tại"), đặt đơn COD, Đơn của tôi (phân trang, trang vượt quá), huỷ đơn ở trang chi tiết, đơn không tồn tại, ví voucher, thông báo, Love Day nhận quà (LOVE365), trang thiết kế áo custom (sản phẩm + cặp đôi qua v2, tuỳ chọn custom qua v1); staff pos1 và admin vẫn dùng bình thường; console sạch, các trang khách không còn gọi `/api/v1` (trừ custom) |

### Script SQL
**Không có**: v2 không đổi cơ sở dữ liệu. Chỉ cần build lại và khởi động lại backend, build lại frontend.

### Tài khoản test (mật khẩu `123456`)
`cus1@gmail.com`, `cus2@gmail.com` (khách), `pos1@lovetee.com`, `pos2@lovetee.com` (staff), `admin@lovetee.com`,
`manager@lovetee.com` (admin). Khách `v2a*@test.local`, `v2b*@test.local` chỉ có trong DB test (do script E2E tạo).

### Cần lưu ý
1. **Module áo custom chưa có v2** (giữ quy tắc không đụng module custom): trang custom vẫn gọi `/api/v1/custom-requests…`;
   chúng chỉ dùng chung `getProductById` và `getMyCouple` (nay qua v2, cùng dữ liệu). Muốn làm v2 cho custom thì cần bạn
   đồng ý riêng.
2. Tên trường dữ liệu giữ như v1 (ví dụ `isActive`, `isRead`): v2 chuẩn hoá cách gọi, không đổi mô hình dữ liệu, để frontend
   dùng lại cùng đối tượng. Ở giai đoạn 3, thân `PATCH` của admin dùng `{ "status": ... }` cho bật / tắt.
3. Không đưa sang v2 các API rỗng của v1: `/product-bundles`, `/payment-transactions/*`.
4. `GET /me/invoices` của v2 phân trang trong bộ nhớ (đơn của một khách ít); lọc / sắp xếp ở server.

### Kế hoạch giai đoạn 2 (cửa hàng) và 3 (quản trị)
- Giai đoạn 2: `/api/v2/pos/**` (ca, tìm sản phẩm, quét mã, tính tiền, lập hoá đơn), `/api/v2/staff/invoices`,
  `/api/v2/staff/customers`, `/api/v2/staff/inventory` (tồn, phiếu, lịch sử); chuyển các trang `/staff/*` và phần dùng
  chung của admin (hoá đơn, khách hàng, kho) sang v2.
- Giai đoạn 3: `/api/v2/admin/**` cho danh mục, sản phẩm, cửa hàng & kho, nhân viên, voucher, Love Milestone, tải ảnh;
  bật / tắt bằng `PATCH { "status": ... }`, ngừng kinh doanh / đặt lại mật khẩu bằng `POST …/actions/…`.

---

## Giai đoạn 2 — Khu cửa hàng: POS, hoá đơn, khách hàng, kho (xong, chờ xác nhận)

### Đã làm
- **24 endpoint v2** cho nhân viên và admin (`com.lovetee.v2.store`):
  - **POS** (`/api/v2/pos`): ca hiện tại (204 khi chưa mở), mở ca 201, đóng ca là hành động, tìm sản phẩm, tra mã máy quét
    `GET /pos/variants/by-code/{code}` (404 khi không có), tính tiền, lập hoá đơn 201 + `Location`.
  - **Hoá đơn, khách hàng, kho** chỉ còn **một đường dẫn `/api/v2/staff/...`** cho cả nhân viên và admin (v1 có hai
    đường dẫn `/admin/...` và `/staff/...` cho cùng một API). Phạm vi do server áp, như v1.
  - Đổi trạng thái hoá đơn: `PATCH /staff/invoices/{id} { status, … }`. Khoá / mở khoá khách: `PATCH /staff/customers/{id}
    { status }`, chỉ admin (nhân viên → 403).
  - Danh sách hoá đơn sắp xếp được theo ngày, tổng tiền, mã (`sort`). Mọi bộ lọc có tập giá trị cố định (trạng thái, kênh,
    loại khách, bộ lọc tồn, loại biến động, loại phiếu) đều được kiểm tra: giá trị lạ → 400 kèm danh sách giá trị dùng được.
  - Tồn kho trả trang v2 kèm `store` và `counts` (số đếm cho các chip lọc).
  - Không đưa sang v2: nhập / kiểm kê nhanh một dòng và lịch sử theo SKU (frontend không còn dùng; đã có phiếu kho và
    `/movements?variantId=`).
- Backend dùng chung: `ShopInvoiceService.search` có thêm bản nhận `sort` (bản v1 giữ nguyên thứ tự mới nhất trước).
  `GlobalExceptionHandler` trả 404 cho cả `NoHandlerFoundException` (trước chỉ `NoResourceFoundException`). `V2Params`
  kiểm tra giá trị bộ lọc. "Đơn của tôi" (giai đoạn 1) dùng chung `V2Params`.
- **Frontend**: `services/storeApi.js` viết lại trên v2 (`posApi`, `storeInvoiceApi`, `storeCustomerApi`, `inventoryApi`);
  `adminInvoiceApi`, `adminCustomerApi` dùng chung API này. Đổi theo v2: bảng Hoá đơn gửi `status` / `channel`, drawer gửi
  `status`, tab Tồn kho và tìm SKU trong phiếu đọc trang v2, form phiếu kho tự tạo câu "Đã lập phiếu nhập kho PN…".
  Toàn bộ trang `/staff/*` (POS, Hoá đơn, Kho, Khách hàng) và các trang Hoá đơn / Khách hàng / Kho của admin chạy trên v2.
  Danh sách cửa hàng trong trang Kho của admin vẫn v1 (thuộc giai đoạn 3).
- App Windows LoveTee POS: không phải sửa (app chuyển tiếp mọi `/api/...`). Bộ cài `LoveTeePOS-1.0.0.msi` đã build lại với
  frontend mới.

### File thêm / sửa
- Backend mới: `v2/common/V2Params.java`, `v2/store/{PosV2Controller, StoreInvoiceV2Controller, StoreCustomerV2Controller,
  InventoryV2Controller}.java`; test `v2/store/StoreV2ControllerTest.java`.
- Backend sửa: `checkout/service/ShopInvoiceService.java`, `common/exception/GlobalExceptionHandler.java`,
  `v2/shop/MyInvoiceV2Controller.java`.
- Frontend sửa: `services/{storeApi, adminApi}.js`, `components/invoices/{InvoiceBoard, InvoiceDrawer}.jsx`,
  `components/inventory/{StockTab, DocumentFormModal}.jsx`.
- Tài liệu: `docs/api/LoveTee_API_v2.md` (mục 3), trang tra cứu API (thêm 24 endpoint v2).

### Kiểm thử

| Hạng mục | Kết quả |
|---|---|
| `mvn test` | **208** pass (204 + 4 mới: POS 204 / 201 / Location / lỗi theo trường; hoá đơn: lọc, sắp xếp, `PATCH` → `invoiceStatus`, đường dẫn v1 không có; chỉ admin khoá khách; trang tồn kho kèm store + counts, bộ lọc sai → 400, phiếu 201 + Location) |
| E2E API v2 khu cửa hàng | **51/51**: mở ca 201, mở lần hai 409; quét mã 200 / 404; tính tiền; giỏ rỗng 400 theo trường; thanh toán 201 kèm địa chỉ cửa hàng; PUT sai phương thức 405; hoá đơn mới nhất trước, sắp xếp tổng tiền tăng dần; bộ lọc / sắp xếp lạ 400; cửa hàng khác 404; đơn online: nhảy bước 409, xác nhận, thiếu status 400, admin huỷ có lý do; khách: tạo 201 + mã CUS, trùng SĐT 400, nhân viên chỉ sửa tên, nhân viên khoá → 403, admin khoá / mở; kho: trang + store + counts, lọc hết hàng, cửa hàng khác 403, nhập +4, nhân viên xuất huỷ bị chặn, kiểm kê thiếu 1 hiện ở "Điều chỉnh giảm" của pos1, phiếu và chi tiết, cửa hàng khác 404; đóng ca rồi mở lại; khách vào /staff 403, không token 401 |
| Hồi quy | v2 khách hàng **70/70**, Admin CRUD v1 **94/94** và **56/56** |
| Frontend | `npm run build` OK, oxlint 0 lỗi |
| Trình duyệt | pos1: quét SKU → thanh toán (201) → bill; Hoá đơn: mở đơn online, xác nhận qua hộp thoại (`PATCH` 200); Kho: chip đếm, lập phiếu nhập PN000053 từ nút "Nhập kho" của dòng, tab Phiếu kho, Lịch sử; Khách hàng. Admin: khoá rồi mở khoá khách (`PATCH`), Hoá đơn mọi cửa hàng + lọc kênh / trạng thái, Kho theo cửa hàng. Tab mới: không lỗi console, các trang `/staff/*` không gọi `/api/v1` |

### Script SQL
Không có (không đổi cơ sở dữ liệu). Build lại backend + frontend; app Windows dùng bộ cài mới `desktop-pos/out/LoveTeePOS-1.0.0.msi`.

### Cần lưu ý
1. Admin (không có hồ sơ nhân viên) mở trang `/staff/*` vẫn thấy "Bán tại quầy cần hồ sơ nhân viên…" ở màn POS và một lỗi
   403 trong console mỗi lần tải trang (StaffLayout hỏi ca đang mở): hành vi có sẵn từ v1, không đổi ở giai đoạn này.
2. Tìm hoá đơn: `keyword` vẫn chỉ theo mã, SĐT ở ô riêng như v1. Ô tìm chung (mã / SĐT / tên) để ở giai đoạn 3 Admin CRUD.
3. Tiếp theo: giai đoạn 3 của v2 (quản trị: danh mục, sản phẩm, cửa hàng & kho, nhân viên, voucher, Love Milestone, tải ảnh).
