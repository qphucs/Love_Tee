# Báo cáo phần Quốc Anh – Doanh thu, Hoá đơn, Bán tại quầy

## Cần làm khi pull về
Chạy 2 migration trước khi bật backend:
```
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/011_invoice_completed_at.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/012_pos_transfer.sql
```
Muốn có QR chuyển khoản ở quầy: Admin → Cài đặt → Cửa hàng, khai báo ngân hàng + số tài khoản nhận tiền.

## Doanh thu (Dashboard admin)
- Doanh thu tính theo **ngày hoàn thành đơn** (cột `invoices.completed_at`), không theo ngày đặt.
- **Doanh thu thuần**: tiền hàng + phí ship − giảm giá − hoàn tiền.
- Thẻ **Cặp đôi & Love Day**: doanh thu của khách có cặp đôi, lượt dùng voucher Love Day.
- Bấm cột biểu đồ → mở danh sách hoá đơn tạo nên cột đó (lọc theo ngày hoàn thành).
- **Xuất Excel** 4 sheet: tổng quan, doanh thu theo kỳ, hoá đơn ghi nhận doanh thu (để đối soát), sản phẩm bán chạy.

## Hoá đơn
- Hoàn tiền đơn đã hoàn thành thì trả hàng về kho.
- In hoá đơn cho đơn online (người nhận, địa chỉ, mã vận đơn, số tiền thu hộ COD).
- Bộ lọc theo kênh: admin mặc định Online, nhân viên mặc định Tại quầy; kênh Tại quầy chỉ hiện trạng thái hợp lệ.

## Bán tại quầy
- **Hoá đơn chờ**: giữ đơn của khách đang chọn lâu, thanh toán cho khách sau trước, mở lại được.
- Chọn voucher từ danh sách (đủ voucher đang chạy, có lý do nếu chưa dùng được), tự áp mã giảm nhiều nhất, mỗi đơn 1 voucher giảm giá.
- Gợi ý 3 khách quen mua nhiều nhất khi bấm ô tìm khách.
- Chọn phương thức trước khi thanh toán. Tiền mặt: nhập tiền khách đưa, tính tiền thừa. Chuyển khoản / thẻ: phải xác nhận đã nhận tiền. Hỏi "Bạn có chắc chắn muốn thanh toán?".
- **QR chuyển khoản**: mã VietQR đúng số tiền, tiền về (webhook) thì màn quầy tự báo đã nhận; một lần chuyển khoản chỉ trả một hoá đơn; có nút giả lập khi chạy demo.
- Bố cục vừa một màn hình, nút Phóng to; thanh toán xong có nút Xem hoá đơn.

## Khác
- Đổi tên "Kho hàng" thành "Quản lý xuất nhập tồn".
- Test: thêm test doanh thu, xuất Excel, hoàn tiền trả kho, QR chuyển khoản. Toàn bộ 306 test backend đạt.
