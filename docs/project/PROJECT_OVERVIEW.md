LoveTee Project Overview

1. Giới thiệu dự án
   LoveTee là website thương mại điện tử bán áo cặp đôi, áo custom và hệ thống Love Day reward. Điểm khác biệt của LoveTee là khách hàng có thể tạo hồ sơ cặp đôi, đếm số ngày yêu, đặt mốc kỷ niệm và nhận voucher/phần thưởng.
2. Mục tiêu sản phẩm
   2.1. Mục tiêu MVP
   MVP cần đảm bảo người dùng có thể:

* Đăng ký, đăng nhập, quản lý hồ sơ.
* Xem danh sách sản phẩm.
* Xem chi tiết sản phẩm, chọn size/màu.
* Thêm sản phẩm vào giỏ hàng.
* Checkout và tạo hóa đơn.
* Theo dõi trạng thái hóa đơn.
* Admin quản lý sản phẩm, khách hàng, hóa đơn, voucher.
  2.2. Mục tiêu MVP+
  Sau khi MVP ổn định, bổ sung:
* Yêu cầu custom áo: in chữ, in hình, ghi chú thiết kế.
* Hồ sơ cặp đôi.
* Đếm ngày yêu.
* Love milestone.
* Voucher theo milestone.
  2.3. Mục tiêu giai đoạn sau
* POS bán tại quầy.
* Ca làm việc POS.
* Thanh toán nhiều hình thức cho một hóa đơn.
* Đổi trả/hoàn tiền.
* Review sản phẩm.
* Thanh toán VNPay/MoMo sandbox.
* AI gợi ý thiết kế áo.

3. Tech stack
   Thành phần	Công nghệ
   Frontend	React + Vite
   Backend	Spring Boot Java 21
   Database	SQL Server
   API	REST API
   Auth	JWT
   Source control	Git + GitHub

4. Cấu trúc repo
   lovetee/
   frontend/
   backend/
   database/
   docs/
   README.md
   .gitignore
   4.1. frontend
   Chứa giao diện người dùng và admin.
   frontend/src/
   app/
   assets/
   components/
   layouts/
   pages/
   routes/
   services/
   stores/
   utils/
   4.2. backend
   Chứa REST API Spring Boot.
   backend/src/main/java/com/lovetee/
   auth/
   account/
   customer/
   staff/
   product/
   category/
   cart/
   checkout/
   invoice/
   payment/
   voucher/
   couple/
   custom/
   pos/
   dashboard/
   file/
   common/
   config/
   security/
   4.3. database
   Chứa file SQL Server và DBML về ERD.
   4.4. docs
   Chứa API contract, quy trình làm việc nhóm và tài liệu dự án.

5. Các module chính
   Module	Mô tả	Mức độ
   Auth & Account	Đăng ký, đăng nhập, JWT, hồ sơ cá nhân	MVP
   Product	Sản phẩm, danh mục, biến thể, hình ảnh	MVP
   Cart	Giỏ hàng, thêm/xóa/sửa số lượng	MVP
   Checkout	Xem trước thanh toán, tạo hóa đơn	MVP
   Invoice	Hóa đơn, chi tiết hóa đơn, lịch sử trạng thái	MVP
   Payment	Giao dịch thanh toán	MVP/MVP+
   Admin	Quản lý sản phẩm, hóa đơn, khách hàng, voucher	MVP
   Custom Request	Yêu cầu in/thêu/custom áo	MVP+
   Couple	Hồ sơ cặp đôi, ngày yêu	MVP+
   Love Milestone	Mốc ngày yêu và phần thưởng	MVP+
   POS	Bán tại quầy, ca làm việc, thanh toán tách nhiều hình thức	Phase 2
   Review/Return	Đánh giá, đổi trả/hoàn tiền	Phase 2

6. Database core
   Database đã được chỉnh theo feedback giáo viên:

* Tách accounts, customer_profiles, staff_profiles.
* Dùng invoices, invoice_details thay cho logic đơn hàng chung chung.
* Lưu snapshot người nhận trong invoices.
* Lưu snapshot sản phẩm trong invoice_details.
* Dùng payment_transactions để một hóa đơn có thể thanh toán nhiều hình thức.

7. Luồng nghiệp vụ chính
   7.1. Mua hàng online
8. Khách đăng nhập.
9. Xem sản phẩm.
10. Chọn variant size/màu.
11. Thêm vào giỏ hàng.
12. Chọn địa chỉ nhận hàng.
13. Áp voucher nếu có.
14. Preview checkout.
15. Tạo hóa đơn.
16. Admin xác nhận hóa đơn.
17. Cập nhật trạng thái giao hàng.
    7.2. Custom áo
18. Khách chọn sản phẩm có custom.
19. Gửi yêu cầu custom: chữ, hình, vị trí in, ghi chú.
20. Admin xem yêu cầu.
21. Admin duyệt, yêu cầu sửa, từ chối hoặc chuyển in.
22. Yêu cầu hoàn thành.
    7.3. Love Day Reward
23. Khách tạo hồ sơ cặp đôi.
24. Hệ thống tính số ngày yêu từ anniversary_date.
25. Khi đạt milestone, hệ thống tạo reward.
26. Khách claim voucher.
27. Voucher có thể áp dụng khi checkout.
    7.4. POS thanh toán nhiều hình thức
    Một hóa đơn tại quầy có thể có nhiều dòng thanh toán:

* Tiền mặt 200.000.
* Chuyển khoản 300.000.
  Tất cả được lưu trong payment_transactions và liên kết về cùng một invoice_id.

8. Thứ tự triển khai khuyến nghị
   Phase 1 - Nền code trước
9. Auth & Account.
10. Product & Category.
11. Cart.
12. Checkout & Invoice.
13. Admin Product.
14. Admin Invoice.
15. Voucher basic.
    Phase 2 - Tạo bản sắc LoveTee
16. Couple profile.
17. Love milestone.
18. Customer voucher.
19. Custom request.
    Phase 3 - Nâng cao
20. POS.
21. Payment gateway.
22. Return/refund.
23. Review.
24. AI custom suggestion.
25. Tài liệu liên quan

* docs/api/LoveTee_API_Contract_v1.md
* database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql
* database/LoveTee_ERD_dbdiagram_Format.dbml
* docs/project/TEAM_WORKFLOW.md
* docs/project/BRANCHING_STRATEGY.md