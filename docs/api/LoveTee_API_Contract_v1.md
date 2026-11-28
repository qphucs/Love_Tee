LoveTee API Contract v1
Base URL: /api/v1
Target backend: Spring Boot Java
Target database: SQL Server, reviewed schema LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql

Quy ước chung
1.1. Response thành công

JSON
{
  "success": true,
  "message": "OK",
  "data": {}
}
1.2. Response lỗi

JSON
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    {
      "field": "email",
      "message": "Email is required"
    }
  ]
}
1.3. Pagination
Dùng cho danh sách sản phẩm, khách hàng, hóa đơn, voucher, yêu cầu custom.
Request query:
?page=0&size=20&sort=createdAt,desc
Response:

JSON
{
  "success": true,
  "message": "OK",
  "data": {
    "items": [],
    "page": 0,
    "size": 20,
    "totalItems": 100,
    "totalPages": 5
  }
}
Cùng giá trị còn được gửi với tên Spring: content (= items) và totalElements (= totalItems). page bắt đầu từ 0.
Mọi danh sách phân trang ở server; size tối đa 100.
1.4. Auth header
Authorization: Bearer <access_token>

1.5. Role
Role    Ý nghĩa
GUEST   Chưa đăng nhập
CUSTOMER    Khách hàng
STAFF   Nhân viên cửa hàng (bán tại quầy, hóa đơn, kho và khách hàng của cửa hàng mình)
ADMIN   Quản trị hệ thống

1.5.1. Ma trận quyền (nguồn sự thật: SecurityConfig + kiểm tra phạm vi trong service)
Chức năng   customer    staff   admin
Giao diện mua sắm (trang chủ, giỏ, Love Day...)  có  KHÔNG (tự chuyển về /staff/pos)   giữ như cũ
Bán hàng tại quầy (POS), không có ca    không   có (cửa hàng của mình)  có (cần hồ sơ nhân viên gắn cửa hàng)
Hóa đơn    đơn của mình    xem + xử lý đơn online, hóa đơn POS của cửa hàng mình; không hoàn tiền    toàn quyền, kể cả hoàn tiền
Kho hàng    không   xem + nhập/điều chỉnh tại cửa hàng mình    toàn quyền, mọi cửa hàng
Khách hàng  không   tìm, xem, tạo mới, sửa tên/SĐT  toàn quyền, kể cả khóa
Sản phẩm, danh mục, giá    không   chỉ xem (qua POS và kho)    có
Voucher, Love Milestone, Custom, nhân viên, cài đặt, tổng quan  không   KHÔNG   có
API: /api/v1/admin/** chỉ ADMIN; /api/v1/pos/** và /api/v1/staff/** STAFF, ADMIN; cart/checkout/me/couples/vouchers... chỉ CUSTOMER.
Token cấp cho vai trò cũ (manager / pos_staff) hoặc trước khi đổi vai trò bị từ chối (401): đăng nhập lại.

1.6. Trạng thái quan trọng
Nhóm    Giá trị
Account status  active, blocked, unverified, deleted
Invoice channel online, pos
Invoice status  pending, confirmed, shipping, completed, cancelled, refunded (processing: chỉ còn ở dữ liệu cũ, không dùng nữa)
Payment status  unpaid, partial, paid, refunded
Payment transaction status  pending, success, failed, refunded
Payment method  cod, cash, bank_transfer, vnpay, momo (card_pos chỉ còn ở hoá đơn cũ, quầy không nhận nữa)
Shipping status not_required, pending, shipping, delivered, failed, returned
Custom status   submitted, reviewing, revision_required, approved, rejected, printing, completed

Auth & Account APIs
Bảng liên quan: accounts, customer_profiles, staff_profiles

2.1. Đăng ký khách hàng
POST /auth/register
Role: GUEST
Request:

JSON
{
  "fullName": "Nguyễn Văn A",
  "email": "vana@gmail.com",
  "phone": "0912345678",
  "password": "12345678",
  "gender": "male",
  "dob": "2002-01-20"
}
Response:

JSON
{
  "success": true,
  "message": "Register successfully",
  "data": {
    "accountId": 1,
    "customerId": 1,
    "customerCode": "CUS000001",
    "email": "vana@gmail.com",
    "role": "customer"
  }
}
2.2. Đăng nhập
POST /auth/login
Role: GUEST
Request:

JSON
{
  "email": "vana@gmail.com",
  "password": "12345678"
}
Response:

JSON
{
  "success": true,
  "message": "Login successfully",
  "data": {
    "accessToken": "jwt_access_token",
    "refreshToken": "jwt_refresh_token",
    "account": {
      "accountId": 1,
      "role": "customer",
      "status": "active"
    },
    "profile": {
      "customerId": 1,
      "fullName": "Nguyễn Văn A"
    }
  }
}
Lỗi 429 (TOO_MANY_REQUESTS): đăng nhập sai quá 5 lần trong 15 phút theo email, hoặc quá 20 lần trong 15 phút theo địa chỉ IP. Server kiểm tra giới hạn trước khi so mật khẩu; chỉ lần sai mật khẩu hoặc email không tồn tại mới được đếm, và thông báo sai thông tin vẫn là "Email hoặc mật khẩu không đúng" (không lộ email nào tồn tại). Đăng nhập đúng thì xoá bộ đếm của email đó. Không áp dụng cho /auth/register và /auth/refresh-token.
Ví dụ:

JSON
{
  "success": false,
  "message": "Bạn đã đăng nhập sai quá nhiều lần. Vui lòng thử lại sau khoảng 15 phút."
}
2.3. Lấy thông tin tài khoản hiện tại
GET /me
Role: CUSTOMER, STAFF, ADMIN
Response:

JSON
{
  "success": true,
  "message": "OK",
  "data": {
    "accountId": 1,
    "role": "customer",
    "status": "active",
    "customerProfile": {
      "customerId": 1,
      "customerCode": "CUS000001",
      "fullName": "Nguyễn Văn A",
      "phone": "0912345678",
      "email": "vana@gmail.com",
      "gender": "male",
      "dob": "2002-01-20",
      "totalPoints": 0
    },
    "staffProfile": null
  }
}
2.4. Cập nhật hồ sơ khách hàng
PUT /me/profile
Role: CUSTOMER
Request:

JSON
{
  "fullName": "Nguyễn Văn A",
  "phone": "0912345678",
  "gender": "male",
  "dob": "2002-01-20"
}
2.5. Đổi mật khẩu
PUT /me/password
Role: CUSTOMER, STAFF, ADMIN
Request:

JSON
{
  "oldPassword": "12345678",
  "newPassword": "87654321"
}
2.6. Refresh token
POST /auth/refresh-token
Request:

JSON
{
  "refreshToken": "jwt_refresh_token"
}
2.7. Đăng xuất
POST /auth/logout
Role: CUSTOMER, STAFF, ADMIN

Customer Address APIs
Bảng liên quan: customer_addresses

3.1. Danh sách địa chỉ của tôi
GET /me/addresses
Role: CUSTOMER

3.2. Thêm địa chỉ
POST /me/addresses
Role: CUSTOMER
Request:

JSON
{
  "recipientName": "Nguyễn Văn A",
  "phone": "0912345678",
  "provinceId": 1,
  "districtId": 10,
  "wardCode": "00123",
  "streetAddress": "123 Nguyễn Trãi",
  "isDefault": true
}
3.3. Sửa địa chỉ
PUT /me/addresses/{addressId}
Role: CUSTOMER

3.4. Xóa địa chỉ
DELETE /me/addresses/{addressId}
Role: CUSTOMER

3.5. Đặt địa chỉ mặc định
PUT /me/addresses/{addressId}/default
Role: CUSTOMER

Public Product APIs
Bảng liên quan: categories, products, product_images, product_variants, store_inventories

4.1. Danh sách danh mục
GET /categories
Role: GUEST, CUSTOMER
Response data item:

JSON
{
  "categoryId": 1,
  "categoryName": "Áo thun cặp đôi",
  "slug": "ao-thun-cap-doi",
  "parentId": null,
  "isActive": true
}
4.2. Danh sách sản phẩm
GET /products
Role: GUEST, CUSTOMER
Query:
Query   Ví dụ   Ghi chú
keyword hoodie  Tìm theo tên
categoryId  1   Lọc danh mục
minPrice    100000  Giá thấp nhất
maxPrice    500000  Giá cao nhất
size    M   Lọc size
color   black   Lọc màu
gender  unisex  male, female, unisex
allowCustomization  true    Sản phẩm custom
sort    price,asc   Sắp xếp

Response data item:

JSON
{
  "productId": 1,
  "productName": "Áo thun Love Tee",
  "slug": "ao-thun-love-tee",
  "categoryName": "Áo thun",
  "priceBase": 299000,
  "allowCustomization": true,
  "thumbnailUrl": "https://...",
  "minPrice": 299000,
  "maxPrice": 349000,
  "isActive": true
}
4.3. Chi tiết sản phẩm
GET /products/{productId}
Role: GUEST, CUSTOMER
Response:

JSON
{
  "success": true,
  "message": "OK",
  "data": {
    "productId": 1,
    "productName": "Áo thun Love Tee",
    "slug": "ao-thun-love-tee",
    "description": "Áo thun cặp đôi...",
    "category": {
      "categoryId": 1,
      "categoryName": "Áo thun"
    },
    "priceBase": 299000,
    "allowCustomization": true,
    "images": [
      {
        "imageId": 1,
        "imageUrl": "https://...",
        "isThumbnail": true,
        "displayOrder": 0
      }
    ],
    "variants": [
      {
        "variantId": 1,
        "sku": "TEE-BLK-M",
        "gender": "unisex",
        "size": "M",
        "color": "black",
        "price": 299000,
        "stockQuantity": 20
      }
    ]
  }
}
4.4. Áo đơn, áo cặp và giá giảm (migration 026)
Áo đơn: mỗi dòng giỏ là một biến thể, giá dòng = giá một áo bây giờ (giá giảm nếu đang áp) × số lượng; mua nhiều vẫn giá đơn.
Áo cặp (sản phẩm có allowPair = true): POST /cart/pairs { firstVariantId, secondVariantId, quantity } (quantity = số cặp; hai áo cùng
sản phẩm, mỗi áo một size / màu, cùng biến thể hai lần được). Trả về 2 dòng giỏ chung pairGroupId, quantity của mỗi dòng = số cặp.
PUT/PATCH số lượng một dòng cặp đổi cả hai dòng; DELETE xoá cả cặp; checkout phải chọn đủ hai dòng ("Cặp áo phải được chọn cả hai áo").
Dòng giỏ có unitPrice (giá đang bán hoặc phần của áo trong giá cặp), originalUnitPrice, pairGroupId, pairPrice, pairOriginalPrice.
Sản phẩm (shop + admin) có pricing: { originalMinPrice, originalMaxPrice, minPrice, maxPrice, saleActive, discountPercent, salePrice,
saleStartsAt, saleEndsAt, allowPair, pairOriginalPrice, pairPrice, pairSaleActive, pairDiscountPercent, pairSalePrice, pairSaleStartsAt,
pairSaleEndsAt }; biến thể có price (giá đang bán) và originalPrice. GET /api/v2/products?collection=single|pair (lọc và sắp xếp
giá theo giá đang bán; collection=pair theo giá cặp). Admin PUT/POST /admin/products nhận salePrice, saleStartsAt, saleEndsAt,
allowPair, pairPrice, pairSaleStartsAt, pairSaleEndsAt (giá giảm đơn < giá bán, giá cặp < 2 × giá bán, kết thúc sau bắt đầu).
Dòng hoá đơn có originalUnitPrice và pairGroupId. Voucher trả cho khách có label "MÃ - Giảm 10%" / "MÃ - Giảm 50.000 ₫".

Cart APIs
Bảng liên quan: cart_items

5.1. Lấy giỏ hàng
GET /cart
Role: CUSTOMER
Response:

JSON
{
  "success": true,
  "message": "OK",
  "data": {
    "items": [
      {
        "cartItemId": 1,
        "variantId": 1,
        "productName": "Áo thun Love Tee",
        "size": "M",
        "color": "black",
        "quantity": 2,
        "unitPrice": 299000,
        "lineTotal": 598000,
        "imageUrl": "https://..."
      }
    ],
    "subtotalAmount": 598000
  }
}
5.2. Thêm sản phẩm vào giỏ
POST /cart/items
Role: CUSTOMER
Request cho sản phẩm lẻ:

JSON
{
  "variantId": 1,
  "quantity": 2
}
Biến thể đã có trong giỏ thì tăng số lượng của dòng đó. Giá dòng = giá biến thể × số lượng.
5.3. Cập nhật số lượng
PUT /cart/items/{cartItemId}
Role: CUSTOMER
Request:

JSON
{
  "quantity": 3
}
5.4. Xóa 1 item
DELETE /cart/items/{cartItemId}
Role: CUSTOMER

5.5. Xóa toàn bộ giỏ hàng
DELETE /cart
Role: CUSTOMER

Checkout & Invoice APIs
Bảng liên quan: invoices, invoice_details, invoice_vouchers, payment_transactions, invoice_histories

6.1. Xem trước checkout
POST /checkout/preview
Role: CUSTOMER
Request:

JSON
{
  "addressId": 1,
  "voucherCodes": ["COUPLE10"]
}
Phí vận chuyển do backend tính (cùng quy tắc với lúc tạo hoá đơn); `shippingFee` client gửi lên bị bỏ qua.
Backend geocode địa chỉ (`addressId` trong sổ địa chỉ) rồi gọi API bản đồ để lấy quãng đường lái xe từ cửa hàng.
Bảng phí: ≤5 km 20.000 ₫, ≤20 km 30.000 ₫, ≤50 km 40.000 ₫, ≤150 km 50.000 ₫, >150 km +5.000 ₫/50 km bắt đầu (tối đa
200.000 ₫); cộng 5.000 ₫ mỗi 500 g sau 500 g đầu; không còn ngưỡng miễn phí, miễn phí ship chỉ đến từ voucher FREESHIP (giảm tối đa bằng phí ship). Khi API bản đồ không trả lời
(không có key, lỗi, timeout) backend dùng lại phí ước lượng theo tỉnh (cùng miền / khác miền): `shippingSource` sẽ là
`estimate` và `shippingDistanceMeters` / `shippingDurationSeconds` là `null`. Response:

JSON
{
  "success": true,
  "message": "OK",
  "data": {
    "subtotalAmount": 598000,
    "customizationFee": 0,
    "discountAmount": 59800,
    "shippingFee": 30000,
    "shippingZone": "Nội tỉnh",
    "shippingWeightGrams": 1200,
    "shippingDistanceMeters": 12345,
    "shippingDurationSeconds": 1800,
    "shippingSource": "goong",
    "freeShipping": false,
    "grandTotal": 568200,
    "appliedVouchers": [
      {
        "voucherId": 1,
        "code": "COUPLE10",
        "discountAmount": 59800
      }
    ],
    "receiver": {
      "receiverName": "Nguyễn Văn A",
      "receiverPhone": "0912345678",
      "receiverFullAddress": "123 Nguyễn Trãi..."
    }
  }
}
6.2. Tạo hóa đơn online
POST /invoices
Role: CUSTOMER
Request:

JSON
{
  "addressId": 1,
  "voucherCodes": ["COUPLE10"],
  "paymentMethod": "cod",
  "note": "Giao giờ hành chính"
}
Response:

JSON
{
  "success": true,
  "message": "Create invoice successfully",
  "data": {
    "invoiceId": 1,
    "invoiceCode": "INV202609270001",
    "invoiceStatus": "pending",
    "paymentStatus": "unpaid",
    "grandTotal": 568200
  }
}
Logic backend:

Lấy item từ cart_items.

Copy thông tin người nhận vào invoices.receiver_name, receiver_phone, receiver_full_address.

Copy tên sản phẩm, SKU, size, màu vào invoice_details snapshot.

Tạo payment_transactions nếu cần thanh toán online/COD.

Xóa giỏ hàng sau khi tạo hóa đơn thành công.

6.3. Danh sách hóa đơn của tôi
GET /me/invoices
Role: CUSTOMER

6.4. Chi tiết hóa đơn của tôi
GET /me/invoices/{invoiceId}
Role: CUSTOMER

6.5. Hủy hóa đơn của tôi
PUT /me/invoices/{invoiceId}/cancel
Role: CUSTOMER
Request:

JSON
{
  "reason": "Đặt nhầm sản phẩm"
}
Rule:

Chỉ được hủy khi invoice_status là pending hoặc confirmed.

Payment APIs
Bảng liên quan: payment_transactions, invoices

7.1. Tạo giao dịch COD
POST /payment-transactions/cod
Role: CUSTOMER
Request:

JSON
{
  "invoiceId": 1
}
7.2. Tạo giao dịch chuyển khoản thủ công
POST /payment-transactions/bank-transfer
Role: CUSTOMER, STAFF, ADMIN
Request:

JSON
{
  "invoiceId": 1,
  "amount": 300000,
  "providerTransactionId": "BANK-REF-001",
  "transactionNote": "Khách chuyển khoản tại quầy"
}
7.3. POS thu tiền nhiều hình thức
Không còn endpoint riêng: các khoản thanh toán gửi cùng lúc tạo hóa đơn tại quầy (POST /pos/invoices, mục 15.3),
tổng phải bằng đúng số tiền phải trả; tiền mặt có cashGiven, backend tính changeAmount.

Logic backend:

Tạo nhiều dòng trong payment_transactions.

Chỉ tính các dòng có status = success.

Nếu tổng thanh toán thành công = 0: payment_status = unpaid.

Nếu tổng thanh toán thành công < grand_total: payment_status = partial.

Nếu tổng thanh toán thành công >= grand_total: payment_status = paid.

7.4. Cập nhật trạng thái giao dịch
PUT /payment-transactions/{paymentTransactionId}/status
Role: ADMIN
Request:

JSON
{
  "status": "success",
  "note": "Đã đối soát"
}
Custom Request APIs
Bảng liên quan: custom_requests

8.1. Tạo yêu cầu custom
POST /custom-requests
Role: CUSTOMER
Content-Type: multipart/form-data
Fields:
Field   Bắt buộc    Ghi chú
productId   Không   Sản phẩm gốc
variantId   Không   Biến thể nếu đã chọn
coupleId    Không   Gắn với hồ sơ cặp đôi
customType  Có  print, embroidery, image, text
placement   Không   Vị trí in
textContent Không   Chữ muốn in
fontStyle   Không   Font
customerNote    Không   Ghi chú
file    Không   Hình ảnh upload

Response:

JSON
{
  "success": true,
  "message": "Custom request submitted",
  "data": {
    "customRequestId": 1,
    "requestCode": "REQ202609270001",
    "status": "submitted"
  }
}
8.2. Danh sách yêu cầu custom của tôi
GET /me/custom-requests
Role: CUSTOMER

8.3. Chi tiết yêu cầu custom
GET /custom-requests/{customRequestId}
Role: CUSTOMER, STAFF, ADMIN
Rule:

Customer chỉ xem request của mình.

Staff/admin xem theo quyền quản trị.

Couple & Love Day APIs
Bảng liên quan: couples, milestones, couple_milestone_rewards, customer_vouchers, couple_point_logs

9.1. Tạo hồ sơ cặp đôi
POST /couples
Role: CUSTOMER
Request:

JSON
{
  "coupleName": "Hải & Trà",
  "anniversaryDate": "2023-02-14",
  "partnerPhone": "0987654321"
}
9.2. Lấy hồ sơ cặp đôi của tôi
GET /me/couples
Role: CUSTOMER
Response data item:

JSON
{
  "coupleId": 1,
  "coupleName": "Hải & Trà",
  "anniversaryDate": "2023-02-14",
  "loveDays": 956,
  "sharedPoints": 100,
  "status": "active"
}
9.3. Cập nhật hồ sơ cặp đôi
PUT /couples/{coupleId}
Role: CUSTOMER
Request:

JSON
{
  "coupleName": "Hải & Trà",
  "anniversaryDate": "2023-02-14"
}
9.4. Danh sách milestone hiện hành
GET /milestones
Role: GUEST, CUSTOMER

9.5. Kiểm tra milestone của cặp đôi
POST /couples/{coupleId}/check-milestones
Role: CUSTOMER
Response:

JSON
{
  "success": true,
  "message": "OK",
  "data": {
    "coupleId": 1,
    "loveDays": 365,
    "newRewards": [
      {
        "rewardId": 1,
        "milestoneName": "365 ngày",
        "voucherCode": "LOVE365",
        "status": "achieved"
      }
    ]
  }
}
9.6. Nhận thưởng milestone
POST /couple-milestone-rewards/{rewardId}/claim
Role: CUSTOMER

Voucher APIs
Bảng liên quan: vouchers, customer_vouchers, invoice_vouchers

10.1. Voucher của tôi (phân trang ở server)
GET /me/vouchers
Role: CUSTOMER
Query:
?status=available|used|expired&page=0&size=10   → { items, page, size, totalItems, totalPages }

10.2. Voucher có thể dùng
GET /vouchers/available
Role: CUSTOMER
Query:
?subtotalAmount=500000&coupleId=1

10.3. Kiểm tra mã voucher
POST /vouchers/validate
Role: CUSTOMER
Request:

JSON
{
  "code": "COUPLE10",
  "subtotalAmount": 598000,
  "coupleId": 1
}
Admin Dashboard APIs
Bảng liên quan: invoices, customer_profiles, custom_requests, couples

11.1. Tổng quan dashboard
GET /admin/dashboard/summary
Role: ADMIN
Query:
?fromDate=2026-09-01&toDate=2026-09-30
Response:

JSON
{
  "success": true,
  "message": "OK",
  "data": {
    "revenue": 125400000,
    "invoiceCount": 342,
    "newCustomerCount": 56,
    "customRequestCount": 18,
    "pendingInvoiceCount": 12
  }
}
11.2. Doanh thu theo ngày
GET /admin/dashboard/revenue-chart
Role: ADMIN

Admin Product APIs
Bảng liên quan: categories, products, product_images, product_variants, store_inventories, stock_movements
Hệ thống dùng xoá mềm: không có DELETE. Mã sản phẩm product_code (SP000001) do SQL Server sinh (cột tính toán), SKU do
backend sinh, cả hai không sửa được (gửi kèm trong body cũng bị bỏ qua). Tồn kho không sửa ở đây (xem 15.4 phiếu kho).

12.1. Admin danh sách sản phẩm (phân trang ở server)
GET /admin/products?keyword=&categoryId=&status=active|inactive&stock=in|low|out&allowCustomization=&sort=&page=0&size=10
Role: ADMIN
keyword: tên, mã SP, slug, SKU. categoryId gồm cả danh mục con. stock: in (> 5), low (1–5), out (0) theo tổng
tồn các biến thể đang bán ở mọi cửa hàng/kho. sort: createdAt | price | stock | name | code kèm ,asc / ,desc.
Response: { items (= content), page, size, totalItems (= totalElements), totalPages }; mỗi dòng có productCode,
thumbnailUrl, categoryName, minPrice, maxPrice, variantCount, totalStock, isActive, createdAt.

12.2. Thêm sản phẩm
POST /admin/products
Role: ADMIN
Request:

JSON
{
  "categoryId": 1,
  "productName": "Áo thun Love Tee",
  "slug": "",
  "description": "Áo thun cặp đôi",
  "priceBase": 299000,
  "allowCustomization": true,
  "variants": [{ "gender": "male", "size": "M", "color": "Trắng", "barcode": null, "priceOverride": null }],
  "imageUrls": ["/uploads/products/2026/10/uuid.jpg"]
}
Response: chi tiết sản phẩm với productCode và SKU sinh sẵn (VD SP000012-TRANG-M-NAM). Tồn kho mọi biến thể = 0.
Danh mục đang ngừng → 409.

12.3. Sửa sản phẩm
PUT /admin/products/{productId}
Role: ADMIN. Chỉ thông tin và giá (giá mới không đổi hoá đơn cũ). Trạng thái đổi qua 12.4.

12.4. Ngừng kinh doanh ("Xoá") / Kinh doanh lại
GET /admin/products/{productId}/discontinue-check
→ { code, name, skuWithStock, units, pendingInvoiceCodes, blocked }  ("Tồn kho của X SKU (tổng N sản phẩm) sẽ về 0")
PUT /admin/products/{productId}/status   { "isActive": false }
Role: ADMIN. Còn đơn online pending chứa sản phẩm → 409 kèm danh sách mã đơn. Ngược lại trong một transaction: tắt sản
phẩm + mọi biến thể, tồn mọi SKU ở mọi cửa hàng/kho về 0, mỗi dòng còn tồn ghi stock_movements type discontinue
(change_qty = -tồn, lý do "Ngừng kinh doanh sản phẩm SPxxxxxx", người thực hiện). Sản phẩm biến mất khỏi shop và POS;
giỏ hàng đang chứa báo "Sản phẩm đã ngừng bán", checkout/preview và đặt hàng → 409.
{ "isActive": true } = Kinh doanh lại: bật sản phẩm và biến thể, tồn vẫn 0 (danh mục đang tắt → 409).

12.5. Ảnh sản phẩm
POST /admin/uploads/images?folder=products|categories   (multipart, field file: JPG/PNG/WEBP ≤ 5MB, ≥ 200×200)
→ { "url": "/uploads/products/2026/10/uuid.jpg" }
POST /admin/products/{productId}/images   { "imageUrl": "/uploads/... hoặc https://...", "isThumbnail": false, "colorId": null }  (colorId trống = ảnh chính; có = ảnh theo màu, sản phẩm phải có biến thể màu đó, không làm ảnh đại diện)
PUT /admin/product-images/{imageId}   { "isThumbnail": true } | { "isActive": false } (gỡ ảnh, xoá mềm)
Role: ADMIN

POST /admin/products nhận thêm: "colorImages": [{ "color": "Trắng", "imageUrl": "/uploads/..." }] và phiếu nhập đầu tiên
"initialImport": { "declaredQuantity": 20, "supplierName": null, "note": null, "lines": [{ "size": "M", "color": "Trắng", "quantity": 6, "unitCost": 120000 }] }
Tổng các dòng phải bằng declaredQuantity (lệch → 400). Sản phẩm, biến thể, ảnh và phiếu ghi trong một transaction; lỗi bất kỳ không lưu gì. Phản hồi có importDocumentCode.
Chi tiết sản phẩm (admin và cửa hàng): "images" chỉ là ảnh chính; "colorImages": [{ colorId, color, hexCode, images }] là ảnh theo màu.

12.6. Biến thể
POST /admin/products/{productId}/variants   { "gender": "unisex", "size": "M", "color": "Đen", "priceOverride": null, "weightG": 300 }
POST /admin/products/{productId}/variants/batch   { "color": "Đen", "sizes": ["L", "XL"], "priceOverride": null }  (tạo tất cả hoặc không tạo gì)
PUT /admin/product-variants/{variantId}   (chỉ đổi priceOverride, weightG; đổi size/màu/giới tính → 400)
GET /admin/product-variants/{variantId}/discontinue-check
PUT /admin/product-variants/{variantId}/status   { "isActive": false }  (ngừng như 12.4 nhưng chỉ cho SKU đó)
Role: ADMIN. SKU = {mã SP}-{MÀU}-{SIZE}(-NAM|-NU) không dấu, viết hoa; trùng màu + size trong một sản phẩm → 409 (kể cả biến thể đã ngừng).

Tên sản phẩm không trùng (tạo và sửa → 409 "Tên sản phẩm đã tồn tại: {ID} · {tên}"): bỏ khoảng trắng thừa, không phân biệt hoa thường, tính cả sản phẩm đã ngừng.
GET /admin/products/name-check?name=&excludeId=   → { available, productCode, productName, message }
PUT /admin/product-colors/{colorId}   { "name": "Trắng kem", "hexCode": "#FFF8EC", "displayOrder": 9 }  (name bỏ trống = giữ tên; trùng màu khác → 409; SKU đã có giữ nguyên, hoá đơn cũ giữ tên cũ)

12.7. Lịch sử bán của sản phẩm
GET /admin/products/{productId}/sales?page=&size=   (dòng hoá đơn, giá là snapshot của hoá đơn)
Lịch sử kho của sản phẩm / một SKU: GET /staff/inventory/movements?productId=&variantId=&storeId= (15.4)

12.8. (Đã gỡ) PUT /admin/inventories — tồn kho chỉ thay đổi qua phiếu kho, bán hàng, huỷ đơn và ngừng kinh doanh.
Admin Category APIs
Danh mục: category_code DM0001 sinh tự động, ảnh bắt buộc khi tạo, không xoá (chỉ tắt).

13.1. Danh sách danh mục (phân trang ở server)
GET /admin/categories?keyword=&status=active|inactive&parentId=(0 = cấp cao nhất)&sort=code|name|createdAt,asc|desc&page=&size=
GET /admin/categories/options   (mọi danh mục, cho ô chọn)
GET /admin/categories/{categoryId}   → { category, children }; sản phẩm thuộc danh mục: GET /admin/products?categoryId=
Role: ADMIN. Mỗi dòng có categoryCode, imageUrl, parentName, productCount, activeProductCount, childCount,
activeChildCount, createdAt, updatedAt.

13.2. Thêm / sửa danh mục
POST /admin/categories   { "categoryName": "Quà tặng", "slug": "", "parentId": null, "imageUrl": "/uploads/categories/..." }
PUT /admin/categories/{categoryId}   (imageUrl rỗng = giữ ảnh cũ)
Role: ADMIN. Tên, slug không trùng (409); không chọn chính nó hoặc danh mục con của nó làm cha (400).

13.3. Bật / tắt danh mục
PUT /admin/categories/{categoryId}/status   { "isActive": false }
Role: ADMIN. Còn sản phẩm đang bán hoặc danh mục con đang hoạt động → 409 kèm số lượng; bật danh mục con khi cha đang tắt → 409.

Admin Invoice APIs
Bảng liên quan: invoices, invoice_details, invoice_histories, payment_transactions

14.1. Danh sách hóa đơn
GET /admin/invoices (ADMIN: mọi hóa đơn, lọc thêm storeId)
GET /staff/invoices (STAFF: đơn online + hóa đơn POS của cửa hàng mình; ADMIN cũng gọi được)
Role: STAFF, ADMIN
Query:
Query   Ví dụ
keyword INV2026
customerPhone   0912345678
invoiceStatus   pending
paymentStatus   paid
invoiceChannel  pos
fromDate    2026-09-01
toDate  2026-09-30

14.2. Chi tiết hóa đơn
GET /admin/invoices/{invoiceId} | GET /staff/invoices/{invoiceId}
Role: STAFF, ADMIN
Response: invoice (dòng hàng, người mua, người nhận, vận đơn, lịch sử kèm updatedByName), customer, store, seller, shiftId (chỉ hoá đơn cũ thời còn ca, hoá đơn mới null),
vouchers, payments, allowedNextStatuses [{ code, label, needsShipment, needsReason }]. Ngoài phạm vi → 404.

14.3. Cập nhật trạng thái hóa đơn
PUT /admin/invoices/{invoiceId}/status | PUT /staff/invoices/{invoiceId}/status
Role: STAFF, ADMIN
Đơn online: pending → confirmed (CHỈ ADMIN; trừ kho, stock_movements online_sale; kho không đủ → 409) → shipping (bắt buộc
carrierName, trackingCode) → completed. Hủy (CHỈ ADMIN) khi pending / confirmed / shipping (giao thất bại), bắt buộc note; đơn đã
xác nhận được hoàn kho (cancel_restore) và trả voucher còn hạn. Staff chỉ chuyển confirmed → shipping và shipping → completed;
staff gọi confirmed / cancelled / refunded → 403. Hoàn tiền completed → refunded: CHỈ ADMIN, bắt buộc note.
Đơn chờ xác nhận quá lovetee.order.confirm-reminder-hours giờ (mặc định 24) thì mọi admin nhận một thông báo nhắc (không tự huỷ). Hóa đơn POS không có
bước xử lý nào cho staff. Mỗi lần đổi đều ghi invoice_histories.updated_by_account_id.
Request:

JSON
{
  "invoiceStatus": "shipping",
  "note": null,
  "carrierName": "GHN",
  "trackingCode": "GHN123456"
}
14.4. Cập nhật thông tin vận chuyển
(Không còn endpoint riêng: nhập carrierName / trackingCode khi chuyển sang shipping, mục 14.3.)
PUT /admin/invoices/{invoiceId}/shipping
Role: STAFF, ADMIN
Request:

JSON
{
  "shippingStatus": "shipping",
  "carrierName": "GHN",
  "trackingCode": "GHN123456"
}
Store counter APIs (khu nhân viên /staff)
Bảng liên quan: stores, staff_profiles, invoices, invoice_details, invoice_vouchers, payment_transactions,
invoice_histories, store_inventories, stock_movements, customer_profiles
Cửa hàng luôn lấy từ staff_profiles của người đăng nhập, không nhận storeId từ client (staff gửi storeId khác → 403).
Không có ca bán hàng: nhân viên và admin đăng nhập là bán được ngay. Các API ca cũ (/pos/shifts/current, /pos/shifts/open,
/pos/shifts/{shiftId}/close) đã bỏ; hoá đơn và phiếu đổi / trả mới để shift_id NULL, hoá đơn cũ giữ shift_id.

15.1. Sản phẩm và tồn kho tại cửa hàng
GET /pos/products?keyword=   (tên, SKU; sản phẩm/biến thể đang bán)
GET /pos/variants/lookup?code=ATTY-M-W   (máy quét: SKU chính xác)

15.2. Tính tiền giỏ tại quầy
POST /pos/quote
Request: { "customerId": 30, "items": [{ "variantId": 1, "quantity": 2 }], "voucherCodes": ["LOVE10"] }
Response: lines (giá lấy từ DB), subtotal, discount, total, appliedVouchers, rejectedVouchers. Voucher cần chọn khách.

15.3. Thanh toán (tạo hóa đơn tại quầy)
POST /pos/invoices
Role: STAFF, ADMIN
Request:

JSON
{
  "customerId": 30,
  "items": [{ "variantId": 1, "quantity": 2 }],
  "voucherCodes": [],
  "payments": [
    { "method": "cash", "amount": 200000, "cashGiven": 500000 },
    { "method": "bank_transfer", "amount": 300000, "note": "QR-001" }
  ]
}
Một transaction: invoice (pos, completed, paid, store_id, seller_staff_id, buyer snapshot hoặc "Khách lẻ"),
invoice_details, payment_transactions (success), invoice_vouchers + voucher đã dùng, trừ store_inventories (khóa dòng,
thiếu hàng → 409 và không tạo gì) + stock_movements pos_sale, invoice_histories. Phương thức: cash, bank_transfer (card_pos → 400 "Cửa hàng không còn nhận thanh toán bằng thẻ...");
tổng phải bằng đúng số phải trả. Response: chi tiết hóa đơn như 14.2 (để in hóa đơn 80mm).

15.4. Kho hàng (tồn kho, phiếu kho, lịch sử)
GET /staff/inventory?filter=all|low|out&categoryId=&keyword=&sort=code|sku|name|stock,asc|desc&page=&size=&storeId=(ADMIN)
GET /staff/inventory/sku/{variantId}?storeId=   (tồn một SKU tại cửa hàng)
POST /staff/inventory/documents
{ "type": "import|export|dispose", "storeId": 2, "supplierName": "Xưởng may", "note": "Lý do / ghi chú",
  "declaredQuantity": 20, "lines": [{ "variantId": 1, "quantity": 10 }] }
  declaredQuantity (chỉ phiếu nhập, tuỳ chọn) = tổng số lượng nhập: tổng các dòng phải bằng đúng số này, lệch → 400.
  import: số lượng nhập > 0; export / dispose: số lượng > 0, không vượt tồn, bắt buộc lý do, CHỈ ADMIN. type adjust
  (kiểm kê) không còn lập được → 400 "Không còn lập phiếu kiểm kê". Một phiếu và mọi dòng ghi trong một transaction (một dòng lỗi → không ghi gì).
  Mã phiếu PN / PX / PH + 6 số sinh tự động. Sản phẩm/biến thể đang ngừng kinh doanh không nhập được (409).
GET /staff/inventory/documents?type=&keyword=&fromDate=&toDate=&actorId=&storeId=&page=&size=
GET /staff/inventory/documents/{documentId}   → { document, lines: [{ sku, quantityBefore, changeQty, qtyAfter }] }
GET /staff/inventory/movements?storeId=&variantId=&productId=&keyword=&type=&fromDate=&toDate=&actorId=&page=&size=
  type: import | export | adjust (kiểm kê cũ) | dispose | discontinue | pos_sale | online_sale | cancel_restore;
  actorId: người thực hiện
GET /staff/inventory/{variantId}/movements?storeId=&page=&size=
GET /staff/inventory/actors?storeId=   (người đã thay đổi kho, cho bộ lọc)
POST /staff/inventory/import: phiếu nhập một dòng (giữ cho màn hình cũ).
Role: STAFF (cửa hàng của mình; storeId khác → 403, phiếu của cửa hàng khác → 404), ADMIN (mọi cửa hàng; danh sách không
có storeId = mọi cửa hàng). Không cho tồn âm; bất biến store_inventories.stock_quantity = SUM(stock_movements.change_qty).

15.4b. Cửa hàng & kho (ADMIN)
GET /admin/stores?includeInactive=   (cho ô chọn)
GET /admin/stores/search?keyword=&status=&type=warehouse|store&sort=code|name|createdAt,asc|desc&page=&size=
POST /admin/stores   { "storeName": "LoveTee Đà Nẵng", "phone": "02363888999", "address": "...", "isWarehouse": false }
PUT /admin/stores/{storeId}   (mã cửa hàng không đổi)
PUT /admin/stores/{storeId}/status   { "isActive": false }
Mã cửa hàng mới: CH + số (CH004). Đúng một kho tổng đang hoạt động (kho thứ hai → 409; không tắt / không chuyển kho tổng
duy nhất thành cửa hàng). Không tắt cửa hàng còn nhân viên đang làm hoặc ca bán hàng đang mở (409 kèm số lượng).

15.5. Khách hàng
GET /staff/customers?keyword=&status=&type=&sort=&page=&size=   (mã, tên, SĐT, email; như 17.1)
GET /staff/customers/{customerId}   (thông tin, địa chỉ, voucher, cặp đôi), /staff/customers/{id}/invoices (trong phạm vi người xem)
POST /staff/customers   { "fullName": "Khách Mới", "phone": "0911222333", "email": null, "gender": null }   (account_id NULL)
PUT /staff/customers/{customerId}   { "fullName": "...", "phone": "..." }   (SĐT không trùng)
Role: STAFF, ADMIN. Không có khóa/xóa (chỉ ADMIN, mục 17.3).

Admin Custom Request APIs

16.1. Danh sách yêu cầu custom
GET /admin/custom-requests
Role: STAFF, ADMIN
Query:
?status=submitted&page=0&size=20

16.2. Cập nhật trạng thái custom
PUT /admin/custom-requests/{customRequestId}/status
Role: ADMIN
Request:

JSON
{
  "status": "approved",
  "extraFee": 50000,
  "staffNote": "Thiết kế hợp lệ"
}
Admin Customer APIs
Khách hàng: mã CUS + 6 số tự sinh, không xoá (chỉ khoá / mở), điểm không sửa tay, SĐT và email không trùng.

17.1. Danh sách khách hàng (phân trang ở server, cùng service với /staff/customers, mục 15.5)
GET /admin/customers?keyword=&status=active|blocked&type=online|counter&sort=code|name|createdAt|orders|spent|points,asc|desc&page=0&size=10
Role: ADMIN (STAFF dùng /staff/customers). keyword: mã, tên, SĐT, email. Mỗi dòng: customerCode, fullName, phone, email,
gender, dob, totalPoints, status, hasAccount (khách online), orderCount (hoá đơn không huỷ / hoàn), totalSpent (tổng
grand_total hoá đơn completed + paid), createdAt, updatedAt. Nhân viên: số liệu tính trên đơn online + hoá đơn cửa hàng mình.

17.2. Chi tiết khách hàng
GET /admin/customers/{customerId}   → { customer, addresses, vouchers (còn dùng được), couple }
GET /admin/customers/{customerId}/invoices?page=&size=   (hoá đơn của khách, mới nhất trước)
Role: ADMIN (STAFF: /staff/customers/..., trong phạm vi cửa hàng)

17.3. Thêm / sửa khách hàng
POST /admin/customers   { "fullName": "Lê Thị Quầy", "phone": "0912345678", "email": "", "gender": "female", "dob": "1999-05-20" }
PUT /admin/customers/{customerId}   (admin: họ tên, SĐT, email, giới tính, ngày sinh; staff: chỉ họ tên + SĐT)
Email của khách có tài khoản là email đăng nhập: không sửa ở đây (400).

17.4. Khóa / mở khách hàng (đồng bộ accounts.status)
PUT /admin/customers/{customerId}/status   { "status": "blocked" | "active" }
Role: ADMIN. Khách bị khoá không đăng nhập được.

Admin Staff APIs
Bảng liên quan: accounts, staff_profiles, invoices

18.1. Danh sách nhân viên (phân trang ở server)
GET /admin/staff?keyword=&status=true|false&position=&storeId=&sort=staffCode|fullName|createdAt,asc|desc&page=0&size=10
Role: ADMIN. Response: { items (= content), page, size, totalItems (= totalElements), totalPages }.

18.2. Tạo nhân viên (tạo luôn tài khoản vai trò staff)
POST /admin/staff
Role: ADMIN
Request:

JSON
{
  "email": "nv.moi@lovetee.com",
  "password": "123456",
  "confirmPassword": "123456",
  "storeId": 1,
  "fullName": "Ngô Văn Bán",
  "phone": "0912345678",
  "positionName": "Nhân viên bán hàng"
}
Mã nhân viên tự sinh NV + số (gửi staffCode / role bị bỏ qua). Cửa hàng bắt buộc và phải đang hoạt động.

18.3. Sửa nhân viên
PUT /admin/staff/{staffId}   (họ tên, SĐT, chức vụ, cửa hàng; email đăng nhập không đổi được → 400)
Role: ADMIN

18.4. Nghỉ việc / làm lại
PUT /admin/staff/{staffId}/status   { "isActive": false }
Role: ADMIN. Nghỉ việc khoá tài khoản (không đăng nhập, không bán tại quầy). 409 khi admin tự khoá
chính mình; làm lại cần cửa hàng đang hoạt động.

18.5. Chi tiết, mật khẩu, Excel
GET /admin/staff/{staffId}   → { staff, sales { invoiceCount, revenue, monthInvoiceCount, monthRevenue } }
POST /admin/staff/{staffId}/reset-password   { "newPassword": "abc123", "confirmPassword": "abc123" }
GET /admin/staff/export?... (xlsx), GET /admin/staff/import-template (xlsx mẫu), POST /admin/staff/import (multipart file)

Admin Voucher APIs

19.1. Danh sách voucher (phân trang ở server)
GET /admin/vouchers?keyword=&discountType=&isPublic=&isActive=&isCoupleOnly=&state=running|upcoming|expired&sort=code|startDate|endDate|usedCount,asc|desc&page=&size=
GET /admin/vouchers/stats   → { total, running, expiringSoon, totalUsed }
Role: ADMIN

19.2. Tạo voucher
POST /admin/vouchers
Role: ADMIN
Request:

JSON
{
  "code": "",
  "title": "Giảm 10% cho cặp đôi",
  "discountType": "percent",
  "discountValue": 10,
  "minInvoiceValue": 300000,
  "maxDiscountAmount": 100000,
  "usageLimit": 1000,
  "isCoupleOnly": true,
  "isPublic": false,
  "startDate": "2026-09-01T00:00:00",
  "endDate": "2026-12-31T23:59:59",
  "isActive": true
}
code: admin đặt (khách gõ mã) hoặc để trống → tự sinh VC000001; không sửa được sau khi tạo. percent: 1–100 và bắt buộc
maxDiscountAmount. endDate phải sau startDate.

19.3. Sửa voucher
PUT /admin/vouchers/{voucherId}
Role: ADMIN. Voucher đã có lượt dùng hoặc đã cấp cho khách: chỉ được gia hạn ngày kết thúc (không sớm hơn), tăng giới hạn
lượt dùng (0 = không giới hạn) hoặc bật/tắt; đổi bất kỳ trường nào khác → 409 kèm danh sách trường bị khoá.

19.4. Bật/tắt voucher
PUT /admin/vouchers/{voucherId}/status   { "isActive": false }
Role: ADMIN. Voucher đang là quà của cột mốc đang bật không tắt được (409).

19.5. Chi tiết và hoá đơn đã dùng
GET /admin/vouchers/{voucherId}   → { voucher, stats { issued, invoiceCount, totalDiscount } }
GET /admin/vouchers/{voucherId}/invoices?page=&size=
Role: ADMIN. invoiceCount / totalDiscount chỉ tính hoá đơn không huỷ / hoàn.

Admin Milestone APIs

20.1. Danh sách cột mốc (phân trang ở server)
GET /admin/milestones?keyword=&status=active|inactive&rewardType=voucher|points|gift&sort=days|code|name,asc|desc&page=&size=
GET /admin/milestones/{milestoneId}
GET /admin/milestones/{milestoneId}/couples?page=&size=   (cặp đôi đã đạt và trạng thái phần thưởng)
Role: ADMIN. Mã cột mốc milestone_code CM001 sinh tự động.

20.2. Tạo cột mốc
POST /admin/milestones
Role: ADMIN
Request:

JSON
{
  "milestoneName": "365 ngày yêu",
  "requiredDays": 365,
  "rewardType": "voucher",
  "voucherId": 1,
  "description": "Tặng voucher kỷ niệm 1 năm",
  "isActive": true
}
20.3. Sửa cột mốc
PUT /admin/milestones/{milestoneId}
Role: ADMIN. Cột mốc đã có cặp đôi đạt: không đổi được số ngày và phần thưởng (409), chỉ đổi tên / mô tả / bật tắt.

20.4. Bật/tắt cột mốc
PUT /admin/milestones/{milestoneId}/status
Role: ADMIN

File Upload APIs
Dùng cho ảnh sản phẩm, ảnh custom request.

21.1. Upload file chung
POST /files/upload
Role: CUSTOMER, STAFF, ADMIN
Content-Type: multipart/form-data
Fields:
Field   Bắt buộc
file    Có
folder  Không

Response:

JSON
{
  "success": true,
  "message": "Upload successfully",
  "data": {
    "url": "https://...",
    "fileName": "image.png",
    "contentType": "image/png",
    "size": 102400
  }
}
MVP Priority
Phase 1 - Cần code trước

Auth: register, login, me.

Product public: categories, products, product detail.

Cart.

Checkout tạo invoices.

Admin product.

Admin invoice.

Basic voucher validate.

Phase 2 - Tạo điểm nhấn LoveTee

Couple profile.

Milestone.

Customer voucher.

Custom request.

Phase 3 - Sau khi MVP ổn định

POS invoice.

Multi payment at POS.

Return/refund.

Review.

Payment gateway sandbox.

Suggested Backend Package Split
com.lovetee.api
auth
account
customer
staff
product
category
cart
checkout
invoice
payment
voucher
couple
custom
pos
dashboard
file
common

Mỗi module nên có:
controller
service
repository
entity
dto/request
dto/response
mapper

Mapping FE Pages -> APIs
Frontend page   API cần dùng
/ Home  GET /products, GET /categories, GET /milestones
/products   GET /products, GET /categories
/products/:id   GET /products/{productId}
/cart   GET /cart, POST /cart/items, PUT /cart/items/{id}, DELETE /cart/items/{id}
/checkout   POST /checkout/preview, POST /invoices, GET /me/addresses
/loveday    GET /me/couples, POST /couples, POST /couples/{id}/check-milestones, GET /me/vouchers
/admin  GET /admin/dashboard/summary, GET /admin/dashboard/revenue-chart
/admin/products GET/POST/PUT /admin/products, /discontinue-check, /status, /sales, variants, images, POST /admin/uploads/images
/admin/orders   GET /admin/invoices, GET /admin/invoices/{id}, PUT /admin/invoices/{id}/status
/admin/custom   GET /admin/custom-requests, PUT /admin/custom-requests/{id}/status
/admin/customers    GET /admin/customers, GET /admin/customers/{id}, /{id}/invoices, POST, PUT, PUT /admin/customers/{id}/status
/admin/inventory    GET /staff/inventory?storeId=, /staff/inventory/documents (GET, POST), /movements, /actors, /admin/stores (search, POST, PUT, status)
/staff/pos  GET /pos/products, GET /pos/variants/lookup, POST /pos/quote, POST /pos/invoices
/staff/invoices GET /staff/invoices, GET /staff/invoices/{id}, PUT /staff/invoices/{id}/status
/staff/inventory    GET /staff/inventory, /staff/inventory/documents (nhập kho, xuất kho, xuất huỷ), /staff/inventory/movements
/staff/customers    GET/POST /staff/customers, GET/PUT /staff/customers/{id}
/admin/vouchers GET/POST/PUT /admin/vouchers
/admin/milestones   GET/POST/PUT /admin/milestones