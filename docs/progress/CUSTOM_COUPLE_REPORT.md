# Báo cáo: Custom Couple T-shirt (mục 10 của spec)

Ngày: 07/10/2026 · Nhánh: `feature/auth-role-guard` · Phạm vi: DB + Backend + Frontend (khách hàng và admin).

## 1. Tóm tắt

- Khách hàng thiết kế áo đôi (2 áo) hoặc 1 áo trên mẫu cho phép custom: in/thêu chữ, in hình, chọn font, màu chữ, vị trí,
  xem demo vẽ bằng canvas, gửi yêu cầu kèm ảnh gốc và ảnh demo. Sửa, gửi lại khi shop yêu cầu chỉnh sửa, hủy, đặt hàng
  sau khi được duyệt (COD, nhập địa chỉ tay như giỏ hàng).
- Shop (admin/manager) tiếp nhận, duyệt kèm phí chốt (0 - 2.000.000 ₫), yêu cầu chỉnh sửa, từ chối, bắt đầu in (chỉ khi
  đơn đã xác nhận), hoàn thành. pos_staff chỉ xem. Bảng phí custom sửa được (admin/manager).
- Đơn hàng: API chính thức `PUT /admin/invoices/{id}/status` với luồng pending → confirmed → processing → shipping →
  completed, hủy từ pending/confirmed (bắt buộc lý do), trừ/hoàn kho tại kho tổng, ghi `invoice_histories`, báo cho
  khách, COD hoàn thành thì ghi nhận đã thanh toán. Trang Đơn hàng admin viết lại với dữ liệu thật.
- Thông báo trong app (`notifications`) cho khách và nhân viên, chuông thông báo ở header cửa hàng và admin.
- Yêu cầu đã duyệt quá hạn báo giá (14 ngày) tự chuyển `expired` (job chạy mỗi giờ).

## 2. Kết quả kiểm thử

| Hạng mục | Kết quả |
| --- | --- |
| `mvn -DskipTests compile` | OK |
| `mvn test` | 73/73 pass (`CustomRequestStatusPolicyTest`, `CustomFeeCalculatorTest`, `CustomRequestValidatorTest`, `InvoiceStatusPolicyTest`, `InvoiceStockServiceTest`) |
| `npm run build` | OK (cảnh báo kích thước bundle > 500 kB có từ trước) |
| `npx oxlint` | 0 lỗi; cảnh báo `set-state-in-effect` theo kiểu gọi API trong effect của cả dự án, 3 import thừa có từ trước (`LoveDay.jsx`, `CreateVoucherModal.jsx`) |
| Script E2E API (66 bước, DB test) | 66/66 pass (chạy ở phiên trước, trước 2 sửa nhỏ ở mục 9) |
| Hồi quy giỏ hàng → đặt hàng → admin hủy đơn | OK |
| Migration 002 | Đã thử trên DB v1 có dữ liệu cũ (chuyển đúng 4 dòng, chạy lần 2 không lỗi) và trường hợp dữ liệu xấu (dừng, giữ cột cũ) |
| Script cài mới v2 + seed demo | Đã thử trên DB trống: 34 bảng, 10 yêu cầu demo đủ 9 trạng thái; seed chạy 2 lần không nhân đôi dữ liệu, không trừ kho 2 lần |

Thử trên trình duyệt (frontend cổng 3000 → backend test cổng 8081, DB `LoveTee_E2E_Fresh`):

- Khách: khách vãng lai mở `/custom/4` bị chuyển sang đăng nhập rồi quay lại; thiết kế 2 áo (in + thêu), demo canvas
  hiển thị đúng tiếng Việt và font, giá dự kiến đúng bảng phí; cảnh báo khi rời trang chưa gửi; gửi yêu cầu (ảnh demo PNG
  được lưu); sửa yêu cầu + tải ảnh (ảnh < 300 px bị chặn, phí "chữ + hình" 60.000 ₫), ảnh demo cũ bị xóa khỏi ổ đĩa;
  gửi lại yêu cầu "Cần chỉnh sửa" (revision_count tăng); hủy yêu cầu; đặt hàng từ yêu cầu đã duyệt (thiếu địa chỉ bị
  chặn, tổng 578.000 ₫ gồm phí ship 30.000 ₫); xem `/orders` → `/orders/:id`; khách tự hủy đơn chờ xác nhận (bắt buộc lý
  do) và yêu cầu custom vẫn "Đã duyệt", đặt lại được; thông báo: bấm vào mở đúng trang, số chưa đọc giảm.
- Admin (manager): mở thẳng qua `?id=`; thẻ thống kê lọc được; tiếp nhận; duyệt (phí điền sẵn, chặn > 2.000.000 ₫, hạn báo
  giá hiển thị); yêu cầu chỉnh sửa (bắt buộc lý do, gợi ý nhanh); từ chối (lý do + ô xác nhận); "Bắt đầu in" bị khóa kèm
  lý do khi chưa có đơn xác nhận, mở khi đơn đã xác nhận; bắt đầu in → hoàn thành; Bảng phí: sửa, kiểm tra rỗng, lưu.
- Admin Đơn hàng: xác nhận (kho 30 → 29 cho từng SKU), xử lý → giao → hoàn thành (hóa đơn `paid`, giao dịch COD
  `success` có `paid_at`); hủy đơn đã xác nhận (bắt buộc lý do, hoàn kho 29 → 30, yêu cầu custom liên quan giữ nguyên,
  khách nhận thông báo `invoice_status`).
- pos_staff: thấy danh sách và chi tiết, không có nút thao tác, không thấy link và bị chặn ở Bảng phí.

## 3. Danh sách file

### Database

| File | Mô tả |
| --- | --- |
| `database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` | Script cài mới v2, khớp cấu trúc sau migration 002 (4 bảng mới, cột mới, bỏ cột cũ của `custom_requests`) |
| `database/migrations/002_custom_couple.sql` | Migration v1 → v2 (chép từ bản người dùng đã chạy, bỏ dòng SELECT debug, thêm `SET QUOTED_IDENTIFIER ON`) |
| `database/migrations/README.md` | Thứ tự chạy, lưu ý an toàn, lệnh sqlcmd (`-f 65001` bắt buộc cho tiếng Việt) |
| `database/seed_custom_demo.sql` | Dữ liệu demo (tài khoản, 3 sản phẩm custom, 10 yêu cầu đủ trạng thái, 3 hóa đơn), chạy lại an toàn |
| `database/ERD_Love_Tee.html` | ERD cập nhật: 34 bảng, thêm `custom_request_items`, `custom_request_histories`, `custom_fee_rules`, `notifications` |

### Backend — module mới

| File | Mô tả |
| --- | --- |
| `custom/config/CustomProperties.java` | Cấu hình `lovetee.custom.*` (hạn báo giá, giới hạn ảnh/chữ, phí tối đa, ship, thư mục upload) |
| `custom/entity/CustomRequest.java`, `CustomRequestItem.java`, `CustomRequestHistory.java`, `CustomFeeRule.java` | Entity các bảng custom |
| `custom/entity/CustomRequestStatus.java`, `CustomType.java`, `CustomPlacement.java`, `CustomFont.java`, `CustomTextColor.java`, `CustomFeeRuleKey.java`, `CustomEnumConverters.java` | Enum + converter mã chữ thường trong DB |
| `custom/repository/CustomRequestRepository.java`, `CustomRequestHistoryRepository.java`, `CustomFeeRuleRepository.java` | Truy vấn (khóa dòng, mã REQ tăng dần, thống kê, yêu cầu hết hạn) |
| `custom/dto/request/*` (5 file) | Payload tạo/sửa (multipart), hủy, đặt hàng, đổi trạng thái admin, sửa phí |
| `custom/dto/response/*` (9 file) | Chi tiết (kèm `allowedActions`, `printingBlockedReason`), tóm tắt, lịch sử, options, preview đặt hàng, thống kê, phí |
| `custom/mapper/CustomRequestMapper.java` | Entity → DTO, nạp khách/cặp đôi/hóa đơn theo lô |
| `custom/service/CustomRequestStatusPolicy.java` | Máy trạng thái thuần: hành động được phép theo vai trò, hết hạn, lý do chưa in được |
| `custom/service/CustomFeeCalculator.java` | Tính phí dự kiến từ `custom_fee_rules` |
| `custom/service/CustomRequestValidator.java` | Kiểm tra payload, lỗi theo trường `items[i].field` |
| `custom/service/ImageFileInspector.java` | Kiểm tra ảnh thật bằng magic bytes (JPEG/PNG/WebP), kích thước, dung lượng |
| `custom/service/RequestCodeGenerator.java` | Mã `REQyyyyMMdd####` không trùng (khóa UPDLOCK) |
| `custom/service/CustomRequestWorkflow.java` | Ghi lịch sử + gửi thông báo cho mỗi lần đổi trạng thái |
| `custom/service/UploadedFileCleanup.java` | Xóa file sau commit / khi rollback |
| `custom/service/CustomRequestService.java` | Nghiệp vụ khách: options, tạo, sửa/gửi lại, hủy, danh sách, chi tiết, lịch sử |
| `custom/service/AdminCustomRequestService.java` | Nghiệp vụ shop: tìm kiếm, thống kê, đổi trạng thái, bảng phí |
| `custom/service/CustomInvoiceService.java` | Xem trước và tạo hóa đơn từ yêu cầu đã duyệt |
| `custom/service/CustomRequestExpiryService.java`, `CustomRequestExpiryJob.java` | Chuyển yêu cầu quá hạn báo giá sang `expired` (mỗi giờ) |
| `custom/controller/CustomRequestController.java`, `AdminCustomRequestController.java` | API khách và admin (thay controller rỗng cũ `custom/CustomRequestController.java` đã xóa) |
| `notification/entity/*`, `repository/NotificationRepository.java`, `dto/response/NotificationResponse.java`, `mapper/NotificationMapper.java` | Bảng `notifications` |
| `notification/service/NotificationService.java` | Gửi cho 1 tài khoản / cho manager+admin đang hoạt động, đọc, đánh dấu đã đọc |
| `notification/controller/NotificationController.java` | `/api/v1/me/notifications` |
| `common/storage/StorageService.java`, `LocalStorageService.java` | Lưu file vào `uploads/{folder}/{yyyy}/{MM}/{uuid}.{ext}`, chống path traversal |
| `config/WebConfig.java` | Phục vụ `/uploads/**` từ thư mục upload |
| `common/exception/ConflictException.java`, `PayloadTooLargeException.java` | Lỗi 409, 413 |
| `common/response/FieldErrorResponse.java` | Lỗi theo trường `{field, message}` |
| `common/util/MoneyFormat.java` | Định dạng tiền VNĐ cho nội dung thông báo |

### Backend — module hóa đơn (checkout)

| File | Mô tả |
| --- | --- |
| `checkout/AdminInvoiceController.java` | `GET /admin/invoices`, `GET /admin/invoices/{id}`, `PUT /admin/invoices/{id}/status` |
| `checkout/entity/InvoiceHistory.java`, `InvoiceStatus.java` | Bảng `invoice_histories`, enum trạng thái + nhãn |
| `checkout/repository/InvoiceHistoryRepository.java` | Lịch sử theo hóa đơn |
| `checkout/service/InvoiceStatusPolicy.java` | Chuyển trạng thái hợp lệ (thuần, có unit test) |
| `checkout/service/InvoiceStatusService.java` | Đổi trạng thái (khóa hóa đơn, kho, COD, lịch sử, thông báo) dùng chung cho admin và khách hủy |
| `checkout/service/InvoiceStockService.java` | Trừ/hoàn kho tại kho tổng, khóa dòng theo thứ tự variant |
| `checkout/service/InvoiceCodeGenerator.java` | Mã `INVyyyyMMdd####` không trùng |
| `checkout/service/ShippingFeePolicy.java` | Phí ship 30.000 ₫, miễn phí từ 499.000 ₫ (dùng chung giỏ hàng và custom) |
| `checkout/service/AdminInvoiceService.java` | Tìm kiếm, chi tiết + trạng thái kế tiếp, đổi trạng thái |
| `checkout/dto/AdminInvoice*.java`, `InvoiceStatusUpdateRequest.java`, `InvoiceHistoryResponse.java`, `CustomRequestInvoiceDraft.java`, `InvoiceTotals.java` | DTO tương ứng |

### Backend — test

`src/test/java/com/lovetee/custom/service/{CustomRequestStatusPolicyTest, CustomFeeCalculatorTest, CustomRequestValidatorTest}.java`,
`src/test/java/com/lovetee/checkout/service/{InvoiceStatusPolicyTest, InvoiceStockServiceTest}.java`.

### Frontend

| File | Mô tả |
| --- | --- |
| `services/customRequestApi.js` | API custom khách + admin, dựng `FormData` (dùng `apiClient` fetch, không axios) |
| `services/notificationApi.js` | API thông báo |
| `utils/customRequestConstants.js`, `formatDate.js`, `invoiceStatus.js`, `notificationLinks.js` | Nhãn/màu trạng thái, định dạng ngày, link từ thông báo |
| `components/custom/shirtRendering.js`, `CustomShirtPreview.jsx`, `previewItem.js` | Vẽ áo + chữ/hình bằng canvas, xuất PNG demo |
| `components/custom/CustomStatusBadge.jsx`, `CustomStatusTimeline.jsx` | Huy hiệu + dòng thời gian yêu cầu |
| `components/shared/NotificationBell.jsx`, `InvoiceTimeline.jsx`, `MoneyText.jsx` | Chuông thông báo, lịch sử đơn, hiển thị tiền |
| `hooks/useCustomRequestForm.js`, `useCustomRequest.js`, `useNotifications.js` | State form thiết kế, chi tiết yêu cầu, thông báo (poll, dừng khi tab ẩn) |
| `pages/custom/CustomDesigner.jsx`, `designer/ShirtFields.jsx`, `designer/customFormRules.js` | Trang thiết kế `/custom/:productId` (tạo/sửa) |
| `pages/custom/MyCustomRequests.jsx`, `CustomRequestDetail.jsx`, `CustomCheckout.jsx` | Danh sách, chi tiết, đặt hàng yêu cầu custom |
| `pages/Notifications.jsx`, `pages/InvoiceDetail.jsx` | Trang thông báo (khách + admin), chi tiết đơn của khách `/orders/:invoiceId` |
| `pages/admin/CustomRequests.jsx`, `admin/custom/CustomRequestPanel.jsx`, `admin/custom/CustomActionModals.jsx` | Trang admin Yêu cầu Custom (bỏ mockData) |
| `pages/admin/CustomFeeRules.jsx` | Trang Bảng phí custom |
| `pages/admin/Invoices.jsx` | Trang Đơn hàng admin viết lại: lọc, phân trang, drawer chi tiết, chuyển trạng thái, lịch sử |

## 4. Thay đổi ở module khác (cần team review)

| File | Thay đổi | Ảnh hưởng |
| --- | --- | --- |
| `LoveTeeApplication.java` | `@EnableScheduling`, `@ConfigurationPropertiesScan`, `TimeZone.setDefault(Asia/Ho_Chi_Minh)` | Giờ JVM cố định theo VN cho mọi module |
| `application.yml` | `spring.jackson.time-zone`, `hibernate.default_batch_fetch_size: 50`, multipart 5 MB/file, 20 MB/request, `server.tomcat.max-swallow-size: 25MB`, khối `lovetee.custom.*` | Giới hạn multipart áp dụng cả cho import Excel nhân viên |
| `security/SecurityConfig.java` | Public: `GET /custom-requests/options`, `GET /uploads/**`; `PUT /admin/custom-requests/*/status` và `/admin/custom-fee-rules/**` chỉ ADMIN/MANAGER; `/me/notifications/**` và `GET /custom-requests/{id}`, `/{id}/histories` cho mọi tài khoản đăng nhập | Các rule cũ giữ nguyên thứ tự |
| `common/exception/GlobalExceptionHandler.java` | Thêm 409, 413 (kể cả `MaxUploadSizeExceeded`), 404 cho tài nguyên tĩnh, thiếu part multipart, body sai định dạng, lỗi validate có `fieldErrors` theo đường dẫn, log lỗi 500 | Lỗi validate các module khác giờ có thêm `fieldErrors` |
| `common/response/ErrorResponse.java` | Trường `fieldErrors` (ẩn khi rỗng), overload `error(message, errors, fieldErrors)` | Tương thích ngược |
| `common/exception/BadRequestException.java` | Constructor kèm `fieldErrors` | Tương thích ngược |
| `account/AccountRepository.java` | `findByRoleInAndStatus(roles, status)` | Lấy manager/admin để gửi thông báo |
| `customer/repository/CustomerProfileRepository.java` | `findForUpdate(customerId)` (khóa ghi) | Chống vượt giới hạn 5 yêu cầu mở khi gửi đồng thời |
| `store/StoreInventoryRepository.java` | `findForUpdate(storeId, variantId)` | Trừ kho không bị trừ 2 lần |
| `product/service/ProductMapper.java` | `thumbnailUrlOf(Product)` public | Ảnh đại diện trong yêu cầu custom |
| `couple/repository/CoupleRepository.java`, `couple/CoupleController.java`, `couple/dto/CoupleResponse.java` | `findAllOfCustomer`; `GET /me/couples` trả dữ liệu thật (trước trả `null`) | Gợi ý tên từ hồ sơ cặp đôi |
| `checkout/entity/Invoice.java` | Trường `coupleId` | |
| `checkout/entity/InvoiceDetail.java` | `customRequestId`, `customRequestItemId` | |
| `checkout/entity/PaymentTransaction.java` | `paidAt` | |
| `checkout/repository/InvoiceRepository.java` | `JpaSpecificationExecutor`, `findForUpdate`, `findMaxCodeNumber(prefix)` | |
| `checkout/service/InvoiceService.java` | Mã hóa đơn tuần tự `INVyyyyMMdd####` (trước là hậu tố lấy từ giờ hệ thống, có thể trùng), ghi lịch sử khi tạo đơn từ giỏ, `createInvoiceFromCustomRequest`, `calculateTotals`, `cancelMyInvoice` thêm `accountId` và đi qua `InvoiceStatusService` | Khách hủy đơn giờ bắt buộc lý do; hủy đơn đã xác nhận hoàn kho |
| `checkout/service/CheckoutService.java` | Phí ship lấy từ `ShippingFeePolicy` | Cùng giá trị cũ (30.000 ₫ / miễn phí từ 499.000 ₫) |
| `checkout/dto/InvoiceDetailResponse.java`, `InvoiceItemResponse.java` | `updatedAt`, `histories`; `customRequestId`, `customRequestItemId` | Chỉ thêm trường |
| `checkout/CheckoutController.java` | Truyền `accountId` khi khách hủy đơn | |
| `dashboard/AdminController.java` | Bỏ 3 route stub `/admin/invoices*` (chuyển sang `AdminInvoiceController`) | `AdminService.getInvoices()` / `AdminRepository.getInvoices()` không còn ai gọi |
| `.gitignore` | `uploads/`, `backend/uploads/` | |
| Frontend `app/App.jsx`, `routes/AppRoutes.jsx` | Chuyển sang data router (`createBrowserRouter` + `RouterProvider`) để dùng `useBlocker`; thêm route custom, thông báo, chi tiết đơn, Bảng phí | Route cũ giữ nguyên |
| Frontend `services/apiClient.js` | `ApiError` có `fieldErrors`; export `API_ORIGIN`, `assetUrl()` | |
| Frontend `services/adminApi.js`, `coupleApi.js`, `voucherApi.js` | `adminInvoiceApi`, `getMyCouples`, `getAvailable(subtotal, coupleId)` | |
| Frontend `components/ui/Modal.jsx` | Modal dùng chung: focus trap, Esc, footer, kích thước | |
| Frontend `layouts/Header.jsx`, `AdminLayout.jsx`, `AdminSidebar.jsx`, `adminMenu.js` | Chuông thông báo, menu "Yêu cầu custom của tôi" / "Thông báo", mục con "Bảng phí custom" | Header thu gọn khoảng cách để không tràn ngang ở ~770 px |
| Frontend `components/ui/ProductCard.jsx`, `pages/ProductDetail.jsx` | Nút "Custom mẫu này" cho sản phẩm `allowCustomization` | |
| Frontend `pages/MyOrders.jsx` | Link sang `/orders/:invoiceId`; nhãn trạng thái lấy từ `INVOICE_STATUS` | Sửa lỗi cũ: đơn "Đang xử lý" hiện nhầm "Chờ xác nhận" |

## 5. API mới

Khách hàng (`/api/v1`):

| Method | Path | Ghi chú |
| --- | --- | --- |
| GET | `/custom-requests/options` | Public: sản phẩm, biến thể, phí, font, màu, giới hạn |
| POST | `/custom-requests` | multipart: `data` (JSON), `item1Image`, `item2Image`, `item1Preview`, `item2Preview` |
| PUT | `/custom-requests/{id}` | Sửa (submitted) / gửi lại (revision_required, expired), cùng định dạng |
| PUT | `/custom-requests/{id}/cancel` | `{ reason? }` |
| GET | `/me/custom-requests?status=&page=&size=` | |
| GET | `/custom-requests/{id}`, `/custom-requests/{id}/histories` | Khách chỉ xem của mình (404 nếu không phải), nhân viên xem tất cả |
| POST | `/custom-requests/{id}/checkout-preview`, `/custom-requests/{id}/invoice` | Đặt hàng COD |
| GET/PUT | `/me/notifications`, `/me/notifications/unread-count`, `/me/notifications/{id}/read`, `/me/notifications/read-all` | |
| PUT | `/me/invoices/{id}/cancel` | Có từ trước, nay bắt buộc lý do và đi qua cùng service với admin |

Admin (`/api/v1/admin`):

| Method | Path | Quyền |
| --- | --- | --- |
| GET | `/custom-requests?status=&keyword=&fromDate=&toDate=&queue=&page=&size=` | admin, manager, pos_staff |
| GET | `/custom-requests/stats` | admin, manager, pos_staff |
| PUT | `/custom-requests/{id}/status` | admin, manager |
| GET / PUT | `/custom-fee-rules`, `/custom-fee-rules/{ruleId}` | admin, manager |
| GET | `/invoices?keyword=&customerPhone=&invoiceStatus=&paymentStatus=&invoiceChannel=&fromDate=&toDate=&page=&size=` | admin, manager, pos_staff |
| GET | `/invoices/{id}` | admin, manager, pos_staff |
| PUT | `/invoices/{id}/status` body `{ invoiceStatus, note }` | admin, manager, pos_staff |

## 6. Hướng dẫn chạy

1. **Database**
   - DB đang dùng (`CouplesClothingDB_Reviewed`) đã chạy migration 002: không cần chạy lại.
   - Cài mới: chạy `database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` (đã là v2), không chạy 002 nữa.
   - Dữ liệu demo (tùy chọn, không chạy trên dữ liệu thật): `database/seed_custom_demo.sql`.
   - Dùng sqlcmd thì luôn thêm `-f 65001`, nếu không tiếng Việt bị lưu sai:
     ```bash
     sqlcmd -S localhost -U sa -P <password> -C -f 65001 -i database/seed_custom_demo.sql
     ```
     SSMS đọc UTF-8 đúng, không cần làm gì thêm.
2. **Backend**: `cd backend && mvn spring-boot:run`. Ảnh custom lưu ở `backend/uploads/` (cấu hình
   `lovetee.custom.upload-dir`, đã bỏ qua trong git). Job hết hạn báo giá chạy sau 60 giây rồi mỗi giờ
   (`lovetee.custom.expiry-job.initial-delay-ms`, `lovetee.custom.expiry-job.interval-ms`).
3. **Frontend**: `cd frontend && npm install && npm run dev` (mặc định gọi `http://localhost:8080/api/v1`, đổi bằng
   `VITE_API_BASE_URL`).

## 7. Tài khoản test (mật khẩu `123456`)

| Tài khoản | Vai trò | Nguồn |
| --- | --- | --- |
| `custom.anh@lovetee.demo` | Khách (CUSDEMO01), cặp đôi "Anh & Hải" | `seed_custom_demo.sql` |
| `custom.hai@lovetee.demo` | Khách (CUSDEMO02) | `seed_custom_demo.sql` |
| `custom.manager@lovetee.demo` | manager (duyệt, báo giá, in, bảng phí) | `seed_custom_demo.sql` |
| `custom.pos@lovetee.demo` | pos_staff (chỉ xem yêu cầu custom; đổi trạng thái đơn) | `seed_custom_demo.sql` |
| `admin@lovetee.com`, `manager@lovetee.com`, `pos1@lovetee.com`, `cus1@gmail.com`, `cus2@gmail.com` | Tài khoản có sẵn từ giai đoạn 1 | `backend/src/main/resources/data.sql` |

Sản phẩm demo: `ao-thun-couple-custom`, `hoodie-couple-custom`, `polo-couple-custom` (4 màu × 4 size, 30 áo mỗi SKU
tại kho tổng, trừ các áo của hóa đơn demo đã xác nhận).

## 8. Giới hạn đã biết / lệch so với spec

- Đặt hàng custom chỉ hỗ trợ COD; địa chỉ nhập tay như giỏ hàng (không có sổ địa chỉ `/me/addresses`) — theo quyết định đã chốt.
- Hủy hóa đơn không hoàn lại voucher đã dùng (chưa có nghiệp vụ hoàn voucher ở module voucher).
- Trừ/hoàn kho chỉ tính theo `invoice_details.variant_id`; combo (bundle) chưa được xử lý kho.
- Font không có trong danh sách 5 font (ví dụ "Arial" từ dữ liệu cũ đã migrate) hiển thị bằng font mặc định.
- Thông báo dùng polling (mỗi 30 giây, dừng khi tab ẩn), chưa có WebSocket.
- Mã hóa đơn từ giỏ hàng đổi sang tuần tự theo ngày (trước là hậu tố theo giờ hệ thống, có thể trùng).
- `ManualOrderDrawer.jsx` (tạo đơn thủ công, dữ liệu mock) được giữ lại nhưng đã ẩn khỏi trang Đơn hàng cho tới khi có POS.
- Trang admin Yêu cầu Custom ở màn hình < 1024 px hiển thị danh sách hoặc chi tiết (một cột); từ 1024 px trở lên hai cột.

## 9. Sửa thêm trong lần kiểm thử trình duyệt

- Nút lưu ở trang sửa: "Lưu thay đổi" khi yêu cầu đang chờ duyệt, "Lưu và gửi lại yêu cầu" khi shop yêu cầu chỉnh sửa / hết hạn.
- `PUT /admin/custom-fee-rules/{id}` trả `updatedAt` mới (trước đó trễ một lần lưu).
- `printingBlockedReason` chỉ trả cho admin/manager; pos_staff không còn thấy nút "Bắt đầu in" bị khóa.
- Seed demo trừ kho cho các hóa đơn demo đã xác nhận trở đi (trước đó hủy đơn demo sẽ cộng dư kho).
- Header thu gọn để chuông thông báo không làm tràn ngang; trang thiết kế xuống dòng phần chọn số áo ở màn hình hẹp;
  thêm `aria-label` cho các nút chọn size, kiểu in/thêu và font.

## 10. Môi trường test còn lại trên máy

DB test do Claude tạo, chưa xóa (chờ xác nhận): `LoveTee_E2E_Fresh`, `LoveTee_E2E_Migrate`, `LoveTee_E2E_MigrateStop`.
DB `CouplesClothingDB_Reviewed` chỉ được đọc để so sánh cấu trúc, không chạy script nào lên đó.
