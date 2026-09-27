LoveTee Team Workflow

1. Mục tiêu workflow

Tài liệu này giúp team LoveTee làm việc chung trên GitHub mà không ghi đè code nhau, không làm hỏng nhánh ổn định và dễ quản lý tiến độ từng module.

2. Nguyên tắc chung

- Không code trực tiếp trên main.

- Không code trực tiếp trên develop nếu không phải trưởng nhóm hoặc người được phân công merge.

- Mỗi thành viên tạo branch riêng từ develop.

- Mỗi task nên có branch riêng.

- Làm xong thì tạo Pull Request về develop.

- Trước khi merge phải build được frontend/backend.

3. Ý nghĩa các branch

Branch  Ý nghĩa

main    Bản ổn định để demo/nộp

develop Bản đang phát triển chung

feature/... Nhánh tính năng của từng thành viên

fix/... Nhánh sửa lỗi

docs/...    Nhánh sửa tài liệu

4. Branch đề xuất cho 7 thành viên

Thành viên  Branch  Phạm vi

Thành viên 1    feature/auth-user   Auth, account, customer profile

Thành viên 2    feature/product Product, category, variant, inventory

Thành viên 3    feature/cart-checkout   Cart, checkout preview

Thành viên 4    feature/invoice-payment Invoice, invoice detail, payment transaction

Thành viên 5    feature/couple-love-day Couple, milestone, customer voucher

Thành viên 6    feature/custom-request  Custom request, upload ảnh custom

Thành viên 7    feature/admin   Admin dashboard, admin UI/API integration

5. Luồng làm việc mỗi ngày

5.1. Lấy code mới nhất

git checkout develop

git pull origin develop

5.2. Tạo branch riêng

git checkout -b feature/product

5.3. Code và commit

git add .

git commit -m "feat: implement product list api"

5.4. Đẩy branch lên GitHub

git push origin feature/product

5.5. Tạo Pull Request

Tạo Pull Request trên GitHub:

feature/product -> develop

Người review xem code, comment nếu cần sửa. Khi ổn thì merge vào develop.

6. Quy tắc commit message

Dùng format:

type: short description

Loại commit:

Type    Khi nào dùng    Ví dụ

feat    Thêm tính năng  feat: add product list api

fix Sửa lỗi fix: correct invoice route

docs    Sửa tài liệu    docs: update api contract

chore   Cấu hình, cleanup   chore: update gitignore

refactor    Refactor code   refactor: split product service

test    Thêm/sửa test   test: add auth service test

7. Quy tắc Pull Request

Mỗi PR cần có:

- Mô tả ngắn gọn đã làm gì.

- Ảnh chụp màn hình nếu sửa UI.

- API endpoint liên quan nếu sửa backend.

- Cách test.

- Nói rõ có thay đổi database hay không.

Mẫu PR:

**## Nội dung**

- Thêm API danh sách sản phẩm

- Thêm ProductService và ProductController

**## Cách test**

- Chạy `mvn test`

- Gọi `GET /api/v1/products`

**## Ảnh hưởng**

- Không thay đổi database

8. Quy tắc trước khi merge

Frontend:

cd frontend

npm install

npm run build

Backend:

cd backend

mvn test

Nếu build/test lỗi thì không merge.

9. Quy tắc làm frontend

- Không gọi fetch trực tiếp trong page.

- Tất cả API call đặt trong frontend/src/services.

- Page chỉ gọi service.

- Component dùng lại đặt trong components.

- Layout đặt trong layouts.

- Format tiền dùng chung trong utils/formatCurrency.js.

- Các route protected/admin phải đi qua ProtectedRoute hoặc AdminRoute khi auth sẵn sàng.

10. Quy tắc làm backend

- Mỗi module tách controller, service, repository, entity, dto.

- Controller không viết business logic dài.

- Service xử lý nghiệp vụ.

- Repository chỉ thao tác database.

- DTO request/response không trả trực tiếp entity nếu không cần.

- Mỗi response theo ApiResponse.

- Lỗi validate đi qua GlobalExceptionHandler.

Ví dụ module:

product/

controller/

service/

repository/

entity/

dto/

```
request/

response/
```

mapper/

11. Quy tắc database

- Không tự sửa DB tùy tiện nếu chưa báo team.

- Nếu sửa database phải cập nhật:

* SQL script trong database/

* API contract nếu ảnh hưởng request/response

* Entity backend

- Ưu tiên dùng tên đã chốt:

* accounts

* customer_profiles

* staff_profiles

* invoices

* invoice_details

* payment_transactions

12. Thứ tự code khuyến nghị

1. Backend Auth skeleton có logic JWT.

2. Backend Product API.

3. Frontend Product call API thật.

4. Cart API.

5. Checkout/Invoice API.

6. Admin Product.

7. Admin Invoice.

8. Voucher.

9. Couple/Love Day.

10. Custom Request.

13. Checklist trước khi push lên GitHub

Không được push các thư mục/file:

node_modules/

frontend/dist/

backend/target/

.env

Cần có:

.gitignore

README.md

frontend/.env.example

backend/src/main/resources/application-dev.yml

database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql

docs/api/LoveTee_API_Contract_v1.md

14. Cách xử lý conflict

Nếu bị conflict:

1. Bình tĩnh, không bấm merge bừa.

2. Kéo code mới từ develop.

3. Mở file conflict và giữ lại phần đúng.

4. Chạy build/test.

5. Commit lại.

Lệnh mẫu:

git checkout feature/product

git pull origin develop

Nếu không chắc, hỏi trưởng nhóm trước khi resolve.