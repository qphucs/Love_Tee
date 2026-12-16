# Hướng dẫn test luồng hoàn trả

## Chuẩn bị (một lần trên mỗi máy)

1. Sao lưu database, rồi chạy các migration `032` → `036` trong `database/migrations`.
2. Bật backend (cổng 8080) và frontend (cổng 5173).
3. Tài khoản test trong seed: `cus1@gmail.com` (khách), `admin@lovetee.com`, `pos1@lovetee.com` (quầy). Mật khẩu là mật khẩu test của seed.
4. **Chỉ dùng số tài khoản giả**, ví dụ Vietcombank `0011223344`.

Dùng hai trình duyệt (hoặc một cửa sổ ẩn danh) để đăng nhập khách và admin cùng lúc.

## 1. Khách liên kết tài khoản ngân hàng (cus1)

| Bấm ở đâu | Phải thấy |
|---|---|
| cus1: Tài khoản của tôi → Tài khoản ngân hàng → **Liên kết tài khoản** | Tài khoản hiện "chờ xác minh" |
| admin: Khách hàng → chọn cus1 → mục Tài khoản ngân hàng → nút **✓ Xác minh** (sau khi kiểm tra tên chủ tài khoản) | Trạng thái "đã xác minh" |
| cus1: tải lại trang Tài khoản ngân hàng | Thấy "đã xác minh", có thể nhận tiền rút |

## 2. Mua hàng và thanh toán (cus1, rồi admin)

1. cus1: chọn áo → giỏ hàng → đặt hàng, chọn **chuyển khoản**.
2. Ở chi tiết đơn, bấm **Giả lập đã chuyển khoản (demo)** → đơn "Đã thanh toán".
3. Muốn thử trả hàng thì admin vào Quản lý hóa đơn → **Chi tiết** → Xác nhận → Đang giao → Hoàn thành.

## 3. Huỷ đơn đã trả tiền (cus1)

1. Đặt và thanh toán một đơn (chưa giao).
2. cus1: chi tiết đơn → **Huỷ đơn** → chọn lý do → chọn **Ví** hoặc **Tài khoản ngân hàng**.

| Chọn | Phải thấy |
|---|---|
| Ví | Số dư ví tăng đúng số đã trả, phiếu hoàn "Đã hoàn" |
| Ngân hàng | Phiếu hoàn "Chờ shop chuyển khoản", ví không đổi |

## 4. Khách yêu cầu trả hàng

1. cus1: đơn đã "Hoàn thành" (trong 7 ngày) → **Yêu cầu trả hàng**.
2. Lý do "Hàng lỗi" mà không kèm ảnh → bị chặn. Kèm ảnh → "Chờ shop duyệt".
3. admin: Ví & giao dịch → **Yêu cầu trả hàng** → **Duyệt** (hoặc Từ chối kèm lý do).
4. admin: lọc "Đã duyệt" → **Nhận hàng & hoàn tiền**. Cửa sổ điền sẵn món, lý do, nơi nhận tiền.
5. Tick **Hàng lỗi** nếu áo hỏng. Tick **Lỗi do shop** nếu muốn hoàn cả phí ship.

| Kiểm tra | Kết quả đúng |
|---|---|
| Quản lý hóa đơn → Chi tiết | Mục "Đổi / trả" ghi phiếu `TH…`, số tiền đã trừ giảm giá |
| Tồn kho | Hàng tốt cộng lại; hàng lỗi ghi "xuất huỷ", tồn không tăng |
| cus1 → đơn hàng | Yêu cầu "Đã nhận hàng và hoàn tiền", có phiếu hoàn |
| Doanh thu | Trừ đúng giá trị hàng trả, theo ngày nhận trả |

Admin cũng trả hàng được mà không cần khách gửi yêu cầu: Chi tiết hóa đơn → **Trả hàng / hoàn tiền**.

## 5. Admin chuyển tiền về ngân hàng

1. Ví & giao dịch → **Hoàn tiền đơn hàng** → Chi tiết phiếu → xem đủ số tài khoản.
2. Bấm **Đã chuyển khoản**, nhập mã giao dịch giả, ví dụ `TEST-001`.

| Thử | Phải thấy |
|---|---|
| Mã mới | Phiếu "Đã hoàn", khách nhận thông báo kèm mã |
| Dùng lại `TEST-001` cho phiếu khác hoặc cho rút ví | Bị chặn "đã dùng cho một lần chuyển tiền khác" |

## 6. Trả hàng tại quầy (pos1)

1. Mở ca → bán một đơn tiền mặt → ghi lại mã hóa đơn.
2. **Thao tác → Đổi / trả** → nhập mã → chọn số lượng và lý do.

| Cách hoàn | Kết quả đúng |
|---|---|
| Tiền mặt | Tiền trong két của ca giảm |
| Chuyển khoản (nhập ngân hàng, số TK, tên) | Két không đổi, admin thấy phiếu chờ ở **Hoàn tiền đơn hàng** |

## 7. Rút tiền từ ví

1. cus1: Ví LoveTee → Rút tiền.
2. admin: **Duyệt**, rồi **Đã chuyển** kèm mã giao dịch. Nếu từ chối yêu cầu đã duyệt, phải tick "Tôi chưa chuyển khoản".

## Kiểm tra số liệu cuối cùng

Chạy `database/checks/stock_invariant.sql` và `database/checks/wallet_invariant.sql`: không có dòng nào trả về là đúng.

## Lưu ý

- Tiền chuyển khoản hoàn là **chuyển tay** ngoài hệ thống; web chỉ ghi mã giao dịch.
- Dùng SePay thật: đặt `SEPAY_ACCOUNT_NUMBER`, hoặc nhập tài khoản nhận tiền trong Cài đặt cửa hàng. Thiếu cả hai thì giao dịch bị từ chối.
- Xác minh tài khoản khách là thật: admin kiểm tra tên chủ tài khoản rồi bấm Xác minh, không còn nút giả lập ở trang khách.
- Database tạo mới từ seed dùng tài khoản giả. Muốn hiện QR thật thì nhập tài khoản shop trong Cài đặt.
