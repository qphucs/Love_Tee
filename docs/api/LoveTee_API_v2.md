# LoveTee API v2

API v2 chạy song song với v1 trên cùng backend, cùng service và cùng nghiệp vụ. **v1 giữ nguyên** (đường dẫn, tham số,
dạng phản hồi, mã lỗi); v2 chuẩn hoá cách gọi theo REST. Frontend chuyển dần sang v2 theo từng nhóm API.

| Giai đoạn | Nhóm | Trạng thái |
|---|---|---|
| 1 | Công khai và khách hàng: đăng nhập, tài khoản, sản phẩm, giỏ hàng, đặt hàng, đơn của tôi, ví voucher, Love Day, thông báo | **xong**, frontend phía khách đã dùng v2 |
| 2 | Cửa hàng: POS, hoá đơn, khách hàng, kho (`/pos/**`, `/staff/**`, dùng chung cho admin) | **xong**, trang `/staff/*` và Hoá đơn / Khách hàng / Kho của admin đã dùng v2 |
| 3 | Quản trị: danh mục, sản phẩm, cửa hàng & kho, nhân viên, voucher, Love Milestone, tải ảnh | chưa làm, trừ các API sản phẩm mới ở mục 3a |

Module áo custom (`/custom-requests`, yêu cầu custom và bảng phí của admin) **chưa có v2**: frontend custom vẫn gọi v1.

## 1. Quy ước

### Địa chỉ, xác thực, quyền
- Gốc: `http://localhost:8080/api/v2` (frontend đọc `VITE_API_V2_BASE_URL`, mặc định thay `/v1` bằng `/v2` trong
  `VITE_API_BASE_URL`).
- Token giống v1 (token của v1 dùng được cho v2 và ngược lại): `Authorization: Bearer <accessToken>`.
- Quyền theo đường dẫn giống v1: công khai `/auth/**`, GET `/products/**`, `/categories/**`, `/milestones`; mọi tài khoản
  `/me`, `/me/profile`, `/me/password`, `/me/notifications/**`; khách hàng `/cart`, `/checkout`, `/me/**`, `/vouchers`,
  `/couples`, `/couple-rewards`; nhân viên + admin `/pos/**`, `/staff/**`; admin `/admin/**`.

### Thân phản hồi
- Trả **chính tài nguyên**, không bọc `{ success, message, data }`. Thành công hay không xem mã HTTP.
- Dữ liệu (tên trường của từng đối tượng) giống v1: frontend hiển thị cùng một đối tượng.

| Mã | Khi nào |
|---|---|
| 200 | Đọc, sửa, hành động có trả kết quả |
| 201 | Tạo mới; header `Location` là địa chỉ của tài nguyên vừa tạo |
| 204 | Thành công không có nội dung (xoá dòng giỏ, đăng xuất, đổi mật khẩu, rời cặp đôi…) hoặc "không có" (`GET /me/couple` khi chưa có cặp đôi) |

### Phương thức
- `GET` đọc, `POST` tạo, `PUT` thay toàn bộ, `PATCH` sửa một phần (số lượng giỏ hàng, tên cặp đôi, đã đọc thông báo; ở
  giai đoạn 3 là `{ "status": ... }` để bật / tắt), `DELETE` chỉ cho dữ liệu tạm (dòng giỏ hàng). **Xoá mềm như v1.**
- Hành động nghiệp vụ không phải sửa dữ liệu: `POST /{tài-nguyên}/{id}/actions/{tên}`, ví dụ
  `POST /me/invoices/9/actions/cancel`, `POST /couples/7/actions/accept`.
- Sai phương thức trên đường dẫn có thật → **405** (v1 trả 500).

### Phân trang, sắp xếp, lọc
- `page` từ 0, `size` từ 1 đến 100. Sai → **400** (v1 tự sửa giá trị).
- Trang: `{ "items": [...], "page": 0, "size": 10, "totalItems": 235, "totalPages": 24 }` (không còn `content`,
  `totalElements`).
- `sort=trường,asc|desc` (thiếu chiều = `asc`). Trường không được hỗ trợ → **400**, chi tiết liệt kê giá trị dùng được.
- Danh sách tham chiếu nhỏ (danh mục, cột mốc, voucher dùng được cho giỏ, lời mời ghép đôi) trả mảng, không phân trang.
- Bộ lọc có giá trị cố định (trạng thái…) được kiểm tra: giá trị lạ → **400**.

### Lỗi: Problem Details (RFC 9457)
`Content-Type: application/problem+json`

```json
{
  "type": "urn:lovetee:problem:validation-failed",
  "title": "Yêu cầu không hợp lệ",
  "status": 400,
  "detail": "Vui lòng nhập họ tên",
  "instance": "/api/v2/auth/register",
  "code": "VALIDATION_FAILED",
  "errors": [{ "field": "fullName", "message": "Vui lòng nhập họ tên" }]
}
```

- `detail`: câu tiếng Việt hiển thị cho người dùng (cùng câu với `message` của v1). `errors` chỉ có khi lỗi theo trường.
- `code`: `VALIDATION_FAILED`, `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `METHOD_NOT_ALLOWED`, `CONFLICT`,
  `DB_CONFLICT`, `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`, `DB_ERROR`, `INTERNAL_ERROR`.
- Lỗi 401 / 403 của bộ lọc bảo mật và đường dẫn không tồn tại dưới `/api/v2` cũng trả Problem Details.
- Lỗi 500 không bao giờ lộ chi tiết bên trong (chỉ ghi log máy chủ).

## 2. Giai đoạn 1: công khai và khách hàng

| v2 | Mã thành công | v1 tương ứng | Ghi chú |
|---|---|---|---|
| `POST /auth/register` | 201 | `POST /auth/register` | trả token (đã đăng nhập), `Location: /api/v2/me` |
| `POST /auth/login` | 200 | `POST /auth/login` | |
| `POST /auth/refresh` | 200 | `POST /auth/refresh-token` | đổi tên |
| `POST /auth/logout` | 204 | `POST /auth/logout` | |
| `GET /me` | 200 | `GET /me` | |
| `PUT /me/profile` | 200 | `PUT /me/profile` | |
| `PUT /me/password` | 204 | `PUT /me/password` | |
| `GET /categories` | 200 | `GET /categories` | mảng |
| `GET /products` | 200 | `GET /products` | `size` = cỡ trang (mặc định 12), `clothingSize` = size áo; `sort`: `createdAt,desc` (mặc định), `price,asc`, `price,desc`, `name,asc` |
| `GET /products/{productId}` | 200 | `GET /products/{productId}` | 404 khi ngừng bán |
| `GET /milestones` | 200 | `GET /milestones` | mảng |
| `GET /cart` | 200 | `GET /cart` | |
| `POST /cart/items` | 201 | `POST /cart/items` | `Location: /api/v2/cart/items/{id}` |
| `POST /cart/pairs` | 201 | `POST /cart/pairs` | `{ "firstVariantId", "secondVariantId", "quantity" }`: mảng 2 dòng cùng `pairGroupId` |
| `PATCH /cart/items/{cartItemId}` | 200 | `PUT /cart/items/{id}` | `{ "quantity": 2 }`; dòng của cặp: đổi số lượng cả cặp, `DELETE` xoá cả cặp |
| `DELETE /cart/items/{cartItemId}` | 204 | `DELETE /cart/items/{id}` | |
| `DELETE /cart/items` | 204 | `DELETE /cart` | xoá hết giỏ |
| `POST /checkout/preview` | 200 | `POST /checkout/preview` | |
| `GET /checkout/vouchers` | 200 | `GET /checkout/vouchers` | mảng |
| `POST /me/invoices` | 201 | `POST /invoices` | đặt đơn từ giỏ, `Location: /api/v2/me/invoices/{id}` |
| `GET /me/invoices` | 200 | `GET /me/invoices` (mảng, không phân trang) | phân trang; `status`, `sort=createdAt,desc\|asc` |
| `GET /me/invoices/{invoiceId}` | 200 | `GET /me/invoices/{id}` | đơn của người khác → 404 |
| `POST /me/invoices/{invoiceId}/actions/cancel` | 200 | `PUT /me/invoices/{id}/cancel` | `{ "reason": "..." }`; huỷ lần hai → 409 |
| `GET /me/vouchers` | 200 | `GET /me/vouchers` | `status`: available \| used \| expired |
| `POST /vouchers/actions/validate` | 200 | `POST /vouchers/validate` | mã không dùng được vẫn 200 với `valid: false` |
| `GET /me/couple` | 200 / 204 | `GET /me/couple` (data null) | 204 khi chưa có cặp đôi |
| `GET /me/couple-invitations` | 200 | `GET /me/couple-invitations` (`{ invitations, serverNow }`) | mảng lời mời |
| `POST /couples` | 201 | `POST /couples` | gửi lời mời; phản hồi như nhau dù SĐT có tài khoản hay không |
| `PATCH /couples/{coupleId}` | 200 | `PUT /couples/{id}/name` | `{ "coupleName": "..." }` |
| `POST /couples/{coupleId}/actions/accept` | 200 | `POST /couples/{id}/accept` | |
| `POST /couples/{coupleId}/actions/decline` | 204 | `POST /couples/{id}/decline` | |
| `POST /couples/{coupleId}/actions/cancel` | 204 | `POST /couples/{id}/cancel` | người mời huỷ lời mời |
| `POST /couples/{coupleId}/actions/leave` | 204 | `POST /couples/{id}/leave` | |
| `POST /couples/{coupleId}/actions/check-milestones` | 200 | `POST /couples/{id}/check-milestones` | |
| `POST /couple-rewards/{rewardId}/actions/claim` | 200 | `POST /couple-milestone-rewards/{id}/claim` | nhận lần hai → 409 |
| `GET /me/notifications` | 200 | `GET /me/notifications` | phân trang |
| `GET /me/notifications/unread-count` | 200 | như v1 | `{ "unreadCount": 3 }` |
| `PATCH /me/notifications/{notificationId}` | 200 | `PUT /me/notifications/{id}/read` | `{ "read": true }` (`false` → 400) |
| `POST /me/notifications/actions/mark-all-read` | 200 | `PUT /me/notifications/read-all` | `{ "updatedCount": 4 }` |

Không đưa sang v2 (API rỗng của v1, chưa có nghiệp vụ): `/payment-transactions/cod`,
`/payment-transactions/bank-transfer`.

## 3a. Quản trị sản phẩm: các API đã có v2

| Đường dẫn | Mã | v1 | Ghi chú |
|---|---|---|---|
| `POST /admin/products` | 201 | như v1 | kèm biến thể, ảnh, `colorImages`, `initialImport` (phiếu nhập đầu tiên) trong một transaction; trả chi tiết sản phẩm + `importDocumentCode` |
| `PUT /admin/products/{productId}` | 200 | như v1 | tên không trùng; `allowPair`, `pairPrice` |
| `POST /admin/products/{productId}/images` | 201 | như v1 | `colorId` trống = ảnh chính, có = ảnh theo màu |
| `GET /admin/products/name-check` | 200 | như v1 | `name`, `excludeId`; trả `{ available, productCode, productName, message }` |
| `POST /admin/products/{productId}/variants/batch` | 201 | như v1 | `{ color, sizes[], priceOverride? }`; trả mảng biến thể; có size đã tồn tại → 409, không tạo gì |
| `PUT /admin/product-colors/{colorId}` | 200 | như v1 | `{ name?, hexCode, displayOrder? }`; trùng màu khác → 409; SKU giữ nguyên |

## 3. Giai đoạn 2: khu cửa hàng (nhân viên và admin)

v1 có hai đường dẫn cho cùng một API (`/admin/invoices` và `/staff/invoices`, `/admin/customers` và `/staff/customers`).
v2 chỉ còn **một đường dẫn `/staff/...`** cho cả nhân viên và admin; server tự áp phạm vi (nhân viên: cửa hàng của mình;
admin: mọi cửa hàng). Việc chỉ admin được làm (khoá khách, xuất huỷ, hoàn tiền) bị chặn 403 với nhân viên.

| v2 | Mã thành công | v1 tương ứng | Ghi chú |
|---|---|---|---|
| `GET /pos/shifts/current` | 200 / 204 | `GET /pos/shifts/current` (data null) | 204 khi chưa mở ca |
| `POST /pos/shifts` | 201 | `POST /pos/shifts/open` | `{ "initialCash": 500000 }`; đang có ca mở → 409 |
| `POST /pos/shifts/{shiftId}/actions/close` | 200 | `PUT /pos/shifts/{id}/close` | `{ "actualCash", "note" }`, trả tiền dự kiến và chênh lệch |
| `GET /pos/products` | 200 | như v1 | mảng; `keyword`: tên, SKU |
| `GET /pos/variants/by-code/{code}` | 200 | `GET /pos/variants/lookup?code=` | máy quét: SKU đúng; không có → 404 |
| `POST /pos/quote` | 200 | như v1 | giá và voucher do server tính, không lưu gì |
| `POST /pos/invoices` | 201 | như v1 | `Location: /api/v2/staff/invoices/{id}`, trả chi tiết hoá đơn (in bill) |
| `GET /staff/invoices` | 200 | `GET /admin/invoices`, `/staff/invoices` | `keyword` (mã), `customerPhone`, `status`, `paymentStatus`, `channel` (online \| pos), `storeId` (admin), `fromDate`, `toDate`, `sort`: createdAt (mặc định giảm dần) \| grandTotal \| code; `size` mặc định 20 |
| `GET /staff/invoices/{invoiceId}` | 200 | như v1 | gồm `allowedNextStatuses`; ngoài phạm vi → 404 |
| `PATCH /staff/invoices/{invoiceId}` | 200 | `PUT …/{id}/status` (`invoiceStatus`) | `{ "status", "note", "carrierName", "trackingCode" }`; chuyển sai bước → 409. Đơn đang giao hủy được (giao thất bại, cần `note`): hàng về kho, `shippingStatus` = `returned`. Đơn chờ chuyển khoản chưa xác nhận (confirmed) được khi chưa có tiền → 409 |
| `POST /staff/invoices/{invoiceId}/payment-confirmation` | 200 | `PUT …/{id}/payment/confirm` | `{ "transferReference" }`: mã giao dịch ngân hàng sau khi đối chiếu sao kê; khoản chờ thành công, đơn `paid`, hết hạn giữ hàng; mã đã dùng → 400, không còn khoản chờ / đơn đã hủy → 409 |
| `GET /staff/customers` | 200 | `GET /admin/customers`, `/staff/customers` | `keyword`, `status` (active \| blocked), `type` (online \| counter), `sort`: code \| name \| createdAt \| orders \| spent \| points |
| `GET /staff/customers/{customerId}` | 200 | như v1 | thông tin, địa chỉ, voucher, cặp đôi |
| `GET /staff/customers/{customerId}/invoices` | 200 | như v1 | phân trang |
| `POST /staff/customers` | 201 | như v1 | khách tại quầy, mã CUS tự sinh |
| `PUT /staff/customers/{customerId}` | 200 | như v1 | nhân viên chỉ đổi tên + SĐT |
| `PATCH /staff/customers/{customerId}` | 200 | `PUT /admin/customers/{id}/status` | `{ "status": "blocked" \| "active" }`, **chỉ admin** (nhân viên → 403) |
| `GET /staff/inventory` | 200 | như v1 (`{ storeId, storeName, page, counts }`) | trang v2 kèm `store` và `counts`: `{ items, page, size, totalItems, totalPages, store: { storeId, storeCode, storeName }, counts: { total, low, out } }`; `filter`: all \| low \| out; `sort`: code \| sku \| name \| stock |
| `GET /staff/inventory/{variantId}` | 200 | `GET /staff/inventory/sku/{id}` | một SKU ở cửa hàng (`storeId` cho admin) |
| `GET /staff/inventory/movements` | 200 | như v1 | `type` thêm `adjust_down` (Điều chỉnh giảm) và `export` (Xuất kho), `actorId`; giá trị lạ → 400 |
| `GET /staff/inventory/actors` | 200 | như v1 | mảng người đã thay đổi tồn |
| `GET /staff/inventory/documents` | 200 | như v1 | `type`: import \| export \| adjust \| dispose, hoặc `out` (mọi phiếu xuất: export + dispose) |
| `GET /staff/inventory/documents/{documentId}` | 200 | như v1 | |
| `POST /staff/inventory/documents` | 201 | như v1 | `Location: …/documents/{id}`, trả phiếu (mã PN / PX / PK / PH); `type` `export` (phiếu xuất kho) và `dispose` chỉ admin, lý do bắt buộc, không vượt tồn |
| `GET /staff/inventory/report` | 200 | `GET /staff/inventory/report` | Báo cáo xuất nhập tồn của một kỳ: `fromDate`, `toDate` (mặc định đầu tháng đến hôm nay), `keyword`, `categoryId`, `includeEmpty`, `page`, `size`. Trang v2 `{ items, page, size, totalItems, totalPages, fromDate, toDate, totals }`; mỗi SKU: `opening`, `received`, `returned`, `sold`, `otherOut`, `adjustment`, `closing` (opening + received + returned − sold − otherOut + adjustment = closing); `totals` là tổng của cả báo cáo |
| `GET /staff/inventory/report/export` | 200 | `GET /staff/inventory/report/export` | Cùng bộ lọc, trả file `.csv` (UTF-8 có BOM, ngăn cách `;`, mở được bằng Excel); tối đa 5.000 SKU, quá thì 400 |

Không đưa sang v2: `POST /staff/inventory/import`, `POST /staff/inventory/adjust` (nhập / kiểm kê nhanh một dòng; frontend dùng
phiếu kho) và `GET /staff/inventory/{variantId}/movements` (dùng `/movements?variantId=`).

## 4. Mã nguồn

- Backend: `com.lovetee.v2` (controller mỏng gọi service sẵn có): `v2.shop` (giai đoạn 1), `v2.store` (giai đoạn 2).
  `v2.common`: `V2Page`, `V2Paging`, `SortParam`, `V2Params` (kiểm tra giá trị bộ lọc).
  Lỗi: `GlobalExceptionHandler` và `SecurityErrorHandler` chọn dạng lỗi theo đường dẫn (`ApiVersion.isV2`), cùng mã HTTP
  và câu thông báo cho cả hai phiên bản; `ApiProblem` là thân lỗi của v2.
- Frontend: `services/apiClient.js` có `apiClient` (v1, trả envelope) và `apiV2` (trả tài nguyên, `null` khi 204; lỗi là
  `ApiError` với `message` = `detail`, `fieldErrors` = `errors`, `code`). Đã chuyển sang v2: `authApi`, `productApi`,
  `cartApi`, `invoiceApi`, `voucherApi` (trừ voucher của đơn custom), `coupleApi`, `notificationApi`; giai đoạn 2:
  `storeApi` (`posApi`, `storeInvoiceApi`, `storeCustomerApi`, `inventoryApi`), `adminApi.adminInvoiceApi` dùng chung
  `storeInvoiceApi`. Danh sách cửa hàng của admin (`/admin/stores`) vẫn v1 đến giai đoạn 3.
