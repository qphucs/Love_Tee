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
1.4. Auth header
Authorization: Bearer <access_token>

1.5. Role
Role    Ý nghĩa
GUEST   Chưa đăng nhập
CUSTOMER    Khách hàng
POS_STAFF   Nhân viên bán tại quầy
MANAGER Quản lý
ADMIN   Quản trị hệ thống

1.6. Trạng thái quan trọng
Nhóm    Giá trị
Account status  active, blocked, unverified, deleted
Invoice channel online, pos
Invoice status  pending, confirmed, processing, shipping, completed, cancelled, refunded
Payment status  unpaid, partial, paid, refunded
Payment transaction status  pending, success, failed, refunded
Payment method  cod, cash, bank_transfer, vnpay, momo, card_pos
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
2.3. Lấy thông tin tài khoản hiện tại
GET /me
Role: CUSTOMER, POS_STAFF, MANAGER, ADMIN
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
Role: CUSTOMER, POS_STAFF, MANAGER, ADMIN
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
Role: CUSTOMER, POS_STAFF, MANAGER, ADMIN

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
Bảng liên quan: categories, products, product_images, product_variants, product_bundles, bundle_items, store_inventories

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
4.4. Danh sách set đồ đôi
GET /product-bundles
Role: GUEST, CUSTOMER

4.5. Chi tiết set đồ đôi
GET /product-bundles/{bundleId}
Role: GUEST, CUSTOMER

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
        "bundleId": null,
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
Request cho set đồ đôi:

JSON
{
  "bundleId": 1,
  "quantity": 1
}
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
  "voucherCodes": ["COUPLE10"],
  "shippingFee": 30000
}
Response:

JSON
{
  "success": true,
  "message": "OK",
  "data": {
    "subtotalAmount": 598000,
    "customizationFee": 0,
    "discountAmount": 59800,
    "shippingFee": 30000,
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
Role: CUSTOMER, POS_STAFF, MANAGER, ADMIN
Request:

JSON
{
  "invoiceId": 1,
  "amount": 300000,
  "providerTransactionId": "BANK-REF-001",
  "transactionNote": "Khách chuyển khoản tại quầy"
}
7.3. POS thu tiền nhiều hình thức
POST /pos/invoices/{invoiceId}/payments
Role: POS_STAFF, MANAGER, ADMIN
Request:

JSON
{
  "payments": [
    {
      "paymentMethod": "cash",
      "amount": 200000,
      "cashGiven": 200000,
      "changeAmount": 0
    },
    {
      "paymentMethod": "bank_transfer",
      "amount": 300000,
      "providerTransactionId": "QR-TRANSFER-001"
    }
  ]
}
Response:

JSON
{
  "success": true,
  "message": "Payment recorded",
  "data": {
    "invoiceId": 1,
    "grandTotal": 500000,
    "paidAmount": 500000,
    "paymentStatus": "paid"
  }
}
Logic backend:

Tạo nhiều dòng trong payment_transactions.

Chỉ tính các dòng có status = success.

Nếu tổng thanh toán thành công = 0: payment_status = unpaid.

Nếu tổng thanh toán thành công < grand_total: payment_status = partial.

Nếu tổng thanh toán thành công >= grand_total: payment_status = paid.

7.4. Cập nhật trạng thái giao dịch
PUT /payment-transactions/{paymentTransactionId}/status
Role: MANAGER, ADMIN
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
Role: CUSTOMER, POS_STAFF, MANAGER, ADMIN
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

10.1. Voucher của tôi
GET /me/vouchers
Role: CUSTOMER
Query:
?status=available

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
Role: MANAGER, ADMIN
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
Role: MANAGER, ADMIN

Admin Product APIs
Bảng liên quan: categories, products, product_images, product_variants, store_inventories

12.1. Admin danh sách sản phẩm
GET /admin/products
Role: MANAGER, ADMIN

12.2. Thêm sản phẩm
POST /admin/products
Role: MANAGER, ADMIN
Request:

JSON
{
  "categoryId": 1,
  "productName": "Áo thun Love Tee",
  "slug": "ao-thun-love-tee",
  "description": "Áo thun cặp đôi",
  "priceBase": 299000,
  "allowCustomization": true,
  "isActive": true
}
12.3. Sửa sản phẩm
PUT /admin/products/{productId}
Role: MANAGER, ADMIN

12.4. Ẩn/xóa mềm sản phẩm
DELETE /admin/products/{productId}
Role: MANAGER, ADMIN

12.5. Thêm ảnh sản phẩm
POST /admin/products/{productId}/images
Role: MANAGER, ADMIN
Content-Type: multipart/form-data

12.6. Thêm biến thể sản phẩm
POST /admin/products/{productId}/variants
Role: MANAGER, ADMIN
Request:

JSON
{
  "sku": "TEE-BLK-M",
  "barcode": "893000000001",
  "gender": "unisex",
  "size": "M",
  "color": "black",
  "priceOverride": 299000,
  "weightG": 300,
  "isActive": true
}
12.7. Sửa biến thể
PUT /admin/product-variants/{variantId}
Role: MANAGER, ADMIN

12.8. Cập nhật tồn kho
PUT /admin/inventories
Role: MANAGER, ADMIN
Request:

JSON
{
  "storeId": 1,
  "variantId": 1,
  "stockQuantity": 50,
  "shelfLocation": "A1-02"
}
Admin Category APIs

13.1. Thêm danh mục
POST /admin/categories
Role: MANAGER, ADMIN
Request:

JSON
{
  "categoryName": "Áo thun",
  "slug": "ao-thun",
  "parentId": null,
  "isActive": true
}
13.2. Sửa danh mục
PUT /admin/categories/{categoryId}
Role: MANAGER, ADMIN

13.3. Xóa/ẩn danh mục
DELETE /admin/categories/{categoryId}
Role: MANAGER, ADMIN

Admin Invoice APIs
Bảng liên quan: invoices, invoice_details, invoice_histories, payment_transactions

14.1. Danh sách hóa đơn
GET /admin/invoices
Role: POS_STAFF, MANAGER, ADMIN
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
GET /admin/invoices/{invoiceId}
Role: POS_STAFF, MANAGER, ADMIN

14.3. Cập nhật trạng thái hóa đơn
PUT /admin/invoices/{invoiceId}/status
Role: POS_STAFF, MANAGER, ADMIN
Request:

JSON
{
  "invoiceStatus": "confirmed",
  "note": "Đã xác nhận với khách"
}
14.4. Cập nhật thông tin vận chuyển
PUT /admin/invoices/{invoiceId}/shipping
Role: POS_STAFF, MANAGER, ADMIN
Request:

JSON
{
  "shippingStatus": "shipping",
  "carrierName": "GHN",
  "trackingCode": "GHN123456"
}
POS APIs
Bảng liên quan: stores, staff_profiles, pos_shifts, invoices, invoice_details, payment_transactions

15.1. Mở ca bán hàng
POST /pos/shifts/open
Role: POS_STAFF, MANAGER, ADMIN
Request:

JSON
{
  "storeId": 1,
  "initialCash": 1000000,
  "note": "Ca sáng"
}
15.2. Đóng ca bán hàng
PUT /pos/shifts/{shiftId}/close
Role: POS_STAFF, MANAGER, ADMIN
Request:

JSON
{
  "actualCash": 3500000,
  "note": "Đóng ca"
}
15.3. Tạo hóa đơn tại quầy
POST /pos/invoices
Role: POS_STAFF, MANAGER, ADMIN
Request:

JSON
{
  "shiftId": 1,
  "storeId": 1,
  "customerPhone": "0912345678",
  "buyerName": "Nguyễn Văn A",
  "buyerPhone": "0912345678",
  "items": [
    {
      "variantId": 1,
      "quantity": 1
    }
  ],
  "voucherCodes": [],
  "note": "Khách mua tại quầy"
}
Response:

JSON
{
  "success": true,
  "message": "Create POS invoice successfully",
  "data": {
    "invoiceId": 10,
    "invoiceCode": "POS202609270001",
    "grandTotal": 500000,
    "paymentStatus": "unpaid"
  }
}
15.4. Tìm khách bằng số điện thoại
GET /pos/customers/search
Role: POS_STAFF, MANAGER, ADMIN
Query:
?phone=0912345678

Admin Custom Request APIs

16.1. Danh sách yêu cầu custom
GET /admin/custom-requests
Role: POS_STAFF, MANAGER, ADMIN
Query:
?status=submitted&page=0&size=20

16.2. Cập nhật trạng thái custom
PUT /admin/custom-requests/{customRequestId}/status
Role: MANAGER, ADMIN
Request:

JSON
{
  "status": "approved",
  "extraFee": 50000,
  "staffNote": "Thiết kế hợp lệ"
}
Admin Customer APIs

17.1. Danh sách khách hàng
GET /admin/customers
Role: MANAGER, ADMIN
Query:
?keyword=nguyen&status=active&page=0&size=20

17.2. Chi tiết khách hàng
GET /admin/customers/{customerId}
Role: MANAGER, ADMIN

17.3. Khóa/mở khách hàng
PUT /admin/customers/{customerId}/status
Role: MANAGER, ADMIN
Request:

JSON
{
  "status": "blocked"
}
Admin Staff APIs
Bảng liên quan: accounts, staff_profiles

18.1. Danh sách nhân viên
GET /admin/staff
Role: ADMIN

18.2. Tạo tài khoản nhân viên
POST /admin/staff
Role: ADMIN
Request:

JSON
{
  "email": "staff@lovetee.vn",
  "password": "12345678",
  "role": "pos_staff",
  "storeId": 1,
  "fullName": "Trần Văn Staff",
  "phone": "0900000000",
  "positionName": "Nhân viên bán hàng"
}
18.3. Sửa nhân viên
PUT /admin/staff/{staffId}
Role: ADMIN

18.4. Khóa/mở tài khoản nhân viên
PUT /admin/staff/{staffId}/status
Role: ADMIN

Admin Voucher APIs

19.1. Danh sách voucher
GET /admin/vouchers
Role: MANAGER, ADMIN

19.2. Tạo voucher
POST /admin/vouchers
Role: MANAGER, ADMIN
Request:

JSON
{
  "code": "COUPLE10",
  "title": "Giảm 10% cho cặp đôi",
  "discountType": "percent",
  "discountValue": 10,
  "minInvoiceValue": 300000,
  "maxDiscountAmount": 100000,
  "usageLimit": 1000,
  "isCoupleOnly": true,
  "startDate": "2026-09-01T00:00:00",
  "endDate": "2026-12-31T23:59:59",
  "isActive": true
}
19.3. Sửa voucher
PUT /admin/vouchers/{voucherId}
Role: MANAGER, ADMIN

19.4. Bật/tắt voucher
PUT /admin/vouchers/{voucherId}/status
Role: MANAGER, ADMIN
Request:

JSON
{
  "isActive": false
}
Admin Milestone APIs

20.1. Danh sách milestone
GET /admin/milestones
Role: MANAGER, ADMIN

20.2. Tạo milestone
POST /admin/milestones
Role: MANAGER, ADMIN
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
20.3. Sửa milestone
PUT /admin/milestones/{milestoneId}
Role: MANAGER, ADMIN

20.4. Bật/tắt milestone
PUT /admin/milestones/{milestoneId}/status
Role: MANAGER, ADMIN

File Upload APIs
Dùng cho ảnh sản phẩm, ảnh custom request.

21.1. Upload file chung
POST /files/upload
Role: CUSTOMER, POS_STAFF, MANAGER, ADMIN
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

POS shift.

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
/admin/products GET/POST/PUT/DELETE /admin/products, variants, inventories
/admin/orders   GET /admin/invoices, GET /admin/invoices/{id}, PUT /admin/invoices/{id}/status
/admin/custom   GET /admin/custom-requests, PUT /admin/custom-requests/{id}/status
/admin/customers    GET /admin/customers, GET /admin/customers/{id}
/admin/vouchers GET/POST/PUT /admin/vouchers
/admin/milestones   GET/POST/PUT /admin/milestones