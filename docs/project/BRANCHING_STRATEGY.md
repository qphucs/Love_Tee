main: nhánh ổn định để nộp/demo.
develop: nhánh ghép code chung.
feature/auth-user: Auth + account + customer profile.
feature/product: Product + category + variant + inventory.
feature/cart-checkout: Cart + checkout.
feature/invoice-payment: Invoice + payment transaction.
feature/couple-love-day: Couple profile + milestone + voucher reward.
feature/custom-request: Custom request.
feature/admin: Admin dashboard + admin pages.

Quy tắc làm việc:

* Mỗi thành viên tạo branch riêng từ develop.
* Không push trực tiếp vào main.
* Mỗi tính năng tạo Pull Request vào develop.
* Trước khi merge phải chạy:

  * Frontend: npm install, npm run build
  * Backend: mvn test