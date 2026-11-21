# Báo cáo phần Quốc Anh – Doanh thu, Hoá đơn, Bán tại quầy, Xuất nhập tồn, CRM cặp đôi

Cập nhật 31/10/2026. Backend: 314/314 test đạt.

## Cần làm khi pull về
Backup database, rồi chạy các migration còn thiếu theo thứ tự trước khi bật backend:
```
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/011_invoice_completed_at.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/012_pos_transfer.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/013_cost_price.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/014_couple_greetings.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/015_pos_returns.sql
```
Migration nào đã chạy rồi thì chạy lại cũng không sao (an toàn khi chạy nhiều lần).
Muốn có QR chuyển khoản ở quầy: Admin → Cài đặt → Cửa hàng, khai báo ngân hàng và số tài khoản nhận tiền.

---

## 1. Doanh thu (Tổng quan admin)
- Doanh thu tính theo **ngày hoàn thành đơn** (`invoices.completed_at`), không theo ngày đặt.
- **Doanh thu thuần** = tiền hàng + phí ship − giảm giá − hoàn tiền.
- Thẻ **Cặp đôi & Love Day**: doanh thu từ khách đang có cặp đôi, lượt dùng voucher Love Day.
- Bấm vào cột biểu đồ là mở các hoá đơn tạo nên cột đó.
- **Xuất Excel** 4 sheet: tổng quan, doanh thu theo kỳ, hoá đơn ghi nhận doanh thu (để đối soát), sản phẩm bán chạy.

## 2. Quản lý hoá đơn
- Trang admin và trang nhân viên **giống nhau**: mặc định **Kênh: Tất cả** (cả online lẫn tại quầy), có cột **Kênh**, lọc được Online / Tại quầy. Chỉ admin được hoàn tiền.
- Danh sách **tự cập nhật mỗi 10 giây**, hoá đơn mới có nhãn "Mới".
- Hoàn tiền một đơn đã hoàn thành thì hàng được cộng lại vào tồn.
- In hoá đơn cho đơn online (người nhận, địa chỉ, mã vận đơn, tiền thu hộ COD).

## 3. Bán tại quầy
- **Tab đơn** (Đơn 1 | Đơn 2 | +): phục vụ nhiều khách cùng lúc, mỗi tab có giỏ, khách và voucher riêng. Tải lại trang vẫn còn. Thanh toán xong thì tab tự đóng và chuyển sang đơn đang chờ.
- **Tìm khách**: gõ 1 ký tự là có gợi ý. Bấm vào ô tìm thì hiện 3 khách quen mua nhiều nhất.
- **Voucher**: hiện tất cả voucher đang chạy, voucher không dùng được thì ghi lý do. Hệ thống tự áp mã giảm nhiều nhất, mỗi đơn 1 voucher.
- **Thanh toán**: tiền mặt (tính tiền thừa), chuyển khoản, thẻ, **kết hợp** (phần còn thiếu tự điền vào cách tiếp theo). Có hỏi xác nhận trước khi chốt.
- **QR chuyển khoản** VietQR đúng số tiền và nội dung `LTQ…`. Ngân hàng báo tiền về là đơn tự chuyển sang đã thanh toán. Một lần chuyển khoản chỉ trả cho một hoá đơn. Có nút giả lập khi demo.
- Bố cục vừa một màn hình, có nút Phóng to. Thanh toán xong có nút Xem hoá đơn.

## 4. Sản phẩm, xuất nhập tồn, giá vốn
- Đổi tên "Kho hàng" thành **Quản lý xuất nhập tồn**, bỏ chữ "kho" trên giao diện (Số tồn, Phiếu xuất nhập, Nhập hàng…).
- **Giá nhập**: phiếu nhập hàng bắt buộc nhập giá cho từng dòng.
- **Giá vốn** = bình quân gia quyền các lần nhập: (tồn trước × giá vốn cũ + số nhập × giá nhập) / (tồn trước + số nhập).
- **Chặn bán dưới giá vốn**: lưu giá bán thấp hơn giá vốn sẽ hiện hộp hỏi "Bán dưới giá vốn?". Admin phải xác nhận mới lưu được (dùng khi xả hàng, hàng lỗi).
- Danh sách sản phẩm có cột **Giá vốn / Lãi**. Sản phẩm chưa có giá vốn thì có nút **Nhập hàng**, mở phiếu nhập điền sẵn sản phẩm đó.
- Đổi tên "Giá bán gốc" thành **Giá bán chung** (giá mặc định cho mọi size và màu). Từng biến thể có thể đặt **giá riêng**, để trống thì lấy giá chung. Dưới ô giá có ghi chú giá chung đang áp cho bao nhiêu biến thể.
- Bảng Số tồn mặc định đưa sản phẩm mới tạo lên đầu.
- **Phí ship đơn online theo khu vực và cân nặng** (shop ở Hà Nội, đổi bằng `lovetee.shipping.shop-province-code`): cùng tỉnh 20.000 ₫, cùng miền 30.000 ₫, khác miền 40.000 ₫, chưa chọn địa chỉ tạm tính 30.000 ₫; 500 g đầu đã gồm trong giá, sau đó cộng 5.000 ₫ mỗi 500 g; miễn phí cho đơn từ 499.000 ₫. Trang thanh toán tính lại khi đổi địa chỉ và ghi rõ "Liên miền · 0,9 kg".
- Đổi chữ "Mọi …" thành "Tất cả …" trên toàn web.

## 5. CRM cặp đôi (điểm khác biệt của LoveTee)
Mục tiêu: nhân viên biết khách **đang yêu ai, yêu bao lâu, sắp tới ngày kỷ niệm nào** để chăm sóc như người quen.
- **Quản lý khách hàng**: cột **Cặp đôi** (❤ tên người yêu · số ngày yêu), lọc Đang yêu / Độc thân, sắp xếp theo số ngày yêu. Chi tiết khách có số ngày yêu, ngày kỷ niệm, **mốc sắp tới**, size khách hay mua, size người yêu hay mua. Bấm tên người yêu để mở hồ sơ người đó.
- **Tại quầy**: chọn khách là hiện "❤ Đang yêu Trần Đức Huy · 1.010 ngày" và mốc tiếp theo. Nếu còn 7 ngày trở xuống thì nhắc nhân viên chúc mừng và gợi ý set áo đôi. Khi chọn size, size khách hay mua và size người ấy hay mua được đánh dấu.
- **Mốc tiếp theo** = mốc Love Milestone gần nhất chưa đạt, hoặc **ngày tròn năm yêu** nếu ngày đó đến trước (hoặc đã qua hết các mốc).
- **Chi tiết cặp đôi (admin)**: phần "Thấu hiểu cặp đôi" gồm mốc sắp tới, chi tiêu của hai người từ khi yêu, size từng người, và **dòng thời gian** (ghép đôi → các mốc đạt được → các đơn đã mua).
- **Lịch kỷ niệm** (Love Milestone → tab Lịch kỷ niệm): các cặp sắp tới mốc trong 7 / 30 / 90 ngày. Nút **Gửi lời chúc** có lời chúc soạn sẵn (sửa được), có thể **tặng kèm voucher** dùng chung cho cặp. Cả hai khách nhận thông báo. **Mỗi mốc chỉ gửi một lần** để không làm phiền khách. Lịch sử lưu ở bảng `couple_greetings` (migration 014).
- Nguyên tắc: shop **không tự ghép đôi** hai khách, vì cặp đôi dùng chung điểm và voucher nên hai người phải tự đồng ý trên web.

## 5b. Bán tại quầy (bổ sung)
- **Mở ca / chốt ca**: mở ca phải đếm tiền đầu ca. Chốt ca đếm két theo mệnh giá, hệ thống so với tiền phải có = đầu ca + tiền mặt thu − tiền mặt hoàn khách; lệch thì bắt ghi lý do. In phiếu chốt ca. Trang **Lịch sử ca** (nhân viên xem ca mình, admin xem tất cả, ca lệch tô đỏ). Còn đơn chưa thanh toán ở các tab thì không cho chốt ca.
- **Đổi / trả tại quầy** (migration 015): hoá đơn tại quầy đã hoàn thành, trong 7 ngày. Trả từng món / số lượng; tiền hoàn = giá đã trừ phần giảm giá; hàng trả cộng lại tồn; tiền mặt hoàn trừ vào két ca đang mở. Đổi size / màu: tạo hoá đơn mới trả trước bằng hàng khách trả, khách bù thêm hoặc shop hoàn phần chênh. Hoá đơn đã có phiếu trả thì không hoàn cả hoá đơn nữa.
- **Hoá đơn in có lời chúc cặp đôi**: "Chúc Thư & Huy sắp tròn 3 năm yêu! Còn 5 ngày nữa." (mốc trong 30 ngày) hoặc "Cảm ơn … ngày bên nhau".

## 6. Kiểm thử
- Test mới: doanh thu theo kỳ, xuất Excel, hoàn tiền trả hàng về tồn, QR chuyển khoản, giá vốn bình quân và chặn bán dưới giá vốn, phiếu nhập bắt buộc giá nhập, mốc tiếp theo của cặp đôi (3 trường hợp).
- Đã chạy thử trên trình duyệt: bán tại quầy với 2 tab và thanh toán tiền mặt, tìm khách, danh sách khách đang yêu, lịch kỷ niệm (gửi lời chúc kèm voucher, gửi lần 2 bị chặn), chi tiết cặp đôi.

## 7. Nguồn tham khảo (nghiệp vụ)
| Phần | Tham khảo |
|---|---|
| Bán tại quầy: tab đơn, thanh toán kết hợp, khách quen, tự áp khuyến mãi | Phần mềm bán hàng KiotViet, Sapo POS |
| Voucher: hiện mã không dùng được kèm lý do, chọn mã giảm nhiều nhất | Trang thanh toán của Shopee, Lazada |
| QR chuyển khoản đúng số tiền, đối soát theo nội dung chuyển khoản | Chuẩn VietQR (NAPAS), dịch vụ tạo ảnh `img.vietqr.io` |
| Giá vốn bình quân gia quyền | Chuẩn mực kế toán Việt Nam số 02 – Hàng tồn kho (phương pháp bình quân gia quyền) |
| Doanh thu thuần (trừ giảm giá, hàng bán bị trả lại), ghi nhận khi hoàn thành giao dịch | Chuẩn mực kế toán Việt Nam số 14 – Doanh thu và thu nhập khác |
| Đếm ngày yêu, mốc kỷ niệm của cặp đôi | Các ứng dụng đếm ngày yêu như Between, Been Together |
| Chăm sóc khách theo dịp đặc biệt (chúc mừng + tặng ưu đãi đúng ngày) | Chương trình khách hàng thân thiết, ví dụ quà sinh nhật của Starbucks Rewards |
| API v2 trả lỗi dạng Problem Details | Chuẩn RFC 9457 (trước đây là RFC 7807) |

## 8. Còn lại / đề xuất tiếp
- **Chốt ca thu ngân**: mở ca nhập tiền đầu ca, cuối ca đếm két và so với số hệ thống, in phiếu chốt ca, admin xem lịch sử ca (backend đã có sẵn phần lớn).
- Đổi / trả hàng một phần tại quầy.
- Gửi lời mời ghép đôi giúp khách tại quầy (khách xác nhận trên web).
- Tách nhỏ file JS frontend (bản build 1,3 MB, nên tải từng trang khi cần).

Đã xử lý thêm: script tạo database chính đã có v13 + v14 (chạy thử trên database trống: đạt); build frontend bản
production đạt; lịch kỷ niệm ghi rõ thành viên không có tài khoản để nhân viên gọi điện thay vì gửi thông báo.
