# Kịch bản demo LoveTee

> Bản đầy đủ để bảo vệ (30 phút, có lời nói mẫu, chuẩn bị, dự phòng, hỏi đáp): **docs/Kich-ban-demo-bao-ve-LoveTee.docx**.

## Chuẩn bị trước buổi demo (5 phút)
- (Nếu muốn dữ liệu sạch như mới) nạp lại `database/seed_realistic.sql` theo hướng dẫn trong `database/README.md`, rồi khởi động lại backend.
- Chạy `start.bat` → 1. Đợi backend báo "Started", mở http://localhost:5173.
- Mật khẩu mọi tài khoản đều là 123456.
  - Admin: admin@lovetee.com.
  - Nhân viên: pos1@lovetee.com (Lê Thu Ngân, ca sáng ngày thường), pos2@lovetee.com (Trịnh Văn Bán, ca chiều ngày thường),
    pos3@lovetee.com (Phạm Ngọc Hân) và pos4@lovetee.com (Đỗ Minh Quân) làm cuối tuần.
  - Khách: cus1@gmail.com (Trọng Anh) và cus2@gmail.com (Thu Hiền), đang là cặp "Anh & Hiền".
  - Khách Love Day: love.tuan / love.vy / love.minh / love.lan / love.khoa @lovetee.demo.
- Chạy `database/seed_love_day_reset.sql` để cặp "Tuấn & Vy" còn đúng 3 phút nữa đạt mốc 100 ngày.
- Xếp lịch cho pos1 ca đang diễn ra hôm nay, để có thể mở ca ngay lúc demo.
- Mở sẵn 2–3 trình duyệt hoặc cửa sổ ẩn danh: admin, nhân viên, khách.

## 1. Bán hàng online (khách: cus1, admin)
1. Khách vào trang chủ, lọc Áo cặp / Áo đơn, xem chi tiết: ảnh theo màu, chọn size/màu, thấy tồn kho.
   - Sản phẩm: Áo thun / Áo hoodie / Áo sweater LoveTee Heart (mua lẻ hoặc mua cặp giá rẻ hơn), Áo thun trơn in tên theo yêu cầu.
   - Đơn từ 800k dùng mã TANGGAU được tặng kèm Gấu bông LoveTee.
2. Thêm vào giỏ, sang Checkout:
   - chọn địa chỉ (tỉnh/phường mới 2 cấp), phí ship tính theo khoảng cách;
   - áp voucher (voucher chỉ dùng cho đơn đầu hoặc chỉ một kênh sẽ bị từ chối kèm lý do).
3. Thanh toán bằng một trong hai cách:
   - **Ví LoveTee**: số dư trừ ngay.
   - **Chuyển khoản**: hiện QR SePay, hàng được giữ 30 phút; quét QR chuyển thật thì đơn tự chuyển "Đã thanh toán".
   - Đặt xong, khách nhận mail **thiệp cảm ơn** kèm tóm tắt đơn (chuyển khoản: nhận sau khi tiền về). Cần đặt MAIL_* (README).
   - Trang Đăng nhập / Đăng ký có nút **Tiếp tục với Google** (cần GOOGLE_CLIENT_ID).
4. Admin vào Quản lý hóa đơn, xác nhận đơn, chuyển Đang giao rồi Hoàn tất. Khách nhận thông báo từng bước.
5. **Hoàn/huỷ**:
   - khách huỷ đơn đã trả tiền thì chọn hoàn về ví hoặc về ngân hàng;
   - đơn đã giao thì được gửi yêu cầu trả hàng trong 7 ngày; admin duyệt ở "Ví & giao dịch → Yêu cầu trả hàng";
   - hoàn về ngân hàng: admin thấy khung thông tin chuyển khoản, chuyển xong bấm xác nhận.
6. Nạp ví: khách vào Ví → Nạp, quét QR chuyển thật, số dư cộng tự động. Rút tiền về tài khoản ngân hàng đã xác minh.
- Điểm nhấn: không cho đặt quá tồn kho, tiền hoàn không vượt số đã trả, mọi giao dịch ví có sổ cái.

## 2. Bán hàng tại quầy (nhân viên: pos1, admin)
1. pos1 đăng nhập vào màn Bán hàng tại quầy, bấm **Mở ca**.
   - Màn mở ca hiện ca được xếp. Nếu không có lịch thì báo lý do và không cho mở.
   - Nhập tiền đầu ca.
2. Tạo đơn: quét mã hoặc tìm sản phẩm, chọn màu/size. Có thể giữ nhiều hoá đơn chờ cùng lúc.
3. **Bắt buộc chọn khách**:
   - tìm theo SĐT; khách mới thì bấm "Thêm khách hàng" (tên + SĐT);
   - chưa chọn khách thì nút Thanh toán bị khoá.
4. Thanh toán bằng tiền mặt (nhập tiền khách đưa, máy tính tiền thối) hoặc chuyển khoản QR, rồi in hoá đơn.
5. **Đổi/trả tại quầy**: Thao tác → Đổi / trả hàng.
   - Nhân viên nhập mã hoá đơn, chọn món, tick "hàng lỗi" nếu có, ghi lý do, chọn hoàn tiền mặt hoặc chuyển khoản (hoặc đổi sang món khác), rồi bấm "Gửi admin duyệt".
   - Admin duyệt ở "Ví & giao dịch → Yêu cầu trả hàng", lọc "Tại quầy".
   - Nhân viên mở "Yêu cầu của tôi", bấm **Hoàn tất**. Lúc này mới nhập kho; tiền mặt trừ vào két, đổi hàng thì in hoá đơn đổi.
   - Cho xem 2 điểm chặt: bấm Hoàn tất trước khi duyệt bị chặn; hàng lỗi không quay lại kho bán.
   - Cho xem thêm: một đơn **online** cũng mang ra quầy trả được, bằng chuyển khoản.
6. **Đóng ca**: nhập tiền đếm được, máy so với tiền phải có và ghi chênh lệch. Admin xem ở "Lịch sử ca".

## 3. Cặp đôi (khách: love.*, cus1/cus2, admin)
1. love.minh mời love.lan ghép đôi bằng ID LoveTee (LT-xxxxxx). Lan thấy lời mời, chấp nhận hoặc từ chối.
2. Vào trang Love Day của cặp "Anh & Hiền":
   - số ngày yêu;
   - ảnh chung và hồ sơ cặp đôi;
   - các mốc kỷ niệm (Love Milestone) đã đạt hoặc sắp đạt.
3. Cặp "Tuấn & Vy": đợi 3 phút, đạt mốc 100 ngày.
   - Hệ thống tự gửi thông báo và quà (voucher hoặc điểm).
   - Admin xem ở "Cặp đôi → Love Milestone", bấm "đã trao quà" cho quà hiện vật.
4. Minigame: lật thẻ nhận voucher, gắp gấu (3 lượt miễn phí mỗi ngày).
5. Áo đôi Custom:
   - khách gửi ý tưởng (ảnh tham khảo, số lượng, size, ngày cần);
   - admin tiếp nhận ở "Yêu cầu custom";
   - khách xem "Mẫu khách đã làm".
6. Admin: danh sách "Cặp đôi đang yêu", cấu hình mốc và quà.

## 4. Quản lý lịch làm (admin, pos1, pos2)
1. Admin vào "Quản lý người dùng → Lịch làm".
   - Có 2 ca mẫu: Ca sáng 08–16 và Ca chiều 14–22, chồng nhau 2 tiếng để bàn giao. Sửa được giờ ở khung "Ca trong ngày".
   - Xếp ca bằng cách bấm "+" trên lưới nhân viên × ngày.
   - Bấm "Chép lịch tuần trước".
2. pos2 vào "Lịch làm của tôi", đăng ký ca ngày mai, trạng thái "Chờ duyệt". Admin thấy trong mục chờ duyệt, bấm Duyệt hoặc Từ chối (từ chối phải ghi lý do).
3. Các điểm chặt:
   - xếp trùng giờ hoặc xếp ngày đã qua đều bị chặn;
   - nhân viên không có ca thì không mở ca bán hàng được, chỉ mở sớm tối đa 15 phút trước giờ vào ca.
4. Admin vào "Bảng công", chọn tuần hoặc tháng. Mỗi nhân viên có:
   - giờ theo lịch, giờ làm thật, số lần đi muộn / về sớm / vắng;
   - lương = giờ công × lương/giờ;
   - bấm mở chi tiết từng ngày.
5. Bấm "Chỉnh công" để cộng hoặc trừ phút, bắt buộc ghi lý do. Bấm "Xuất Excel".
6. Ca để quá giờ 2 tiếng mà chưa đóng thì admin nhận thông báo.

## 5. Quản lý sản phẩm (admin)
1. "Size & màu sắc": thêm size, thêm màu kèm mã màu.
2. Thêm sản phẩm:
   - danh mục, giá bán, giá sale;
   - tạo biến thể size × màu (SKU tự sinh), ảnh chung và ảnh theo từng màu;
   - nhập tồn đầu ngay trên trang sản phẩm.
   - Điểm chặt: tên trùng bị chặn; giá bán thấp hơn giá vốn phải xác nhận.
3. "Quản lý xuất nhập tồn":
   - phiếu nhập: nhập giá nhập, giá vốn tự tính bình quân;
   - kiểm kê, xuất huỷ, xuất hàng;
   - báo cáo xuất nhập tồn đọc từ sổ kho.
4. Ngừng bán một sản phẩm: sản phẩm ẩn khỏi trang khách, dữ liệu cũ vẫn giữ (xoá mềm).
5. Khuyến mãi: chương trình giảm giá theo %, voucher (giảm tiền, freeship, quà tặng), quà tặng kèm.
6. Đánh giá sản phẩm: khách đã mua (đơn hoàn thành, món chưa trả hết) mới được đánh giá, kèm tối đa 5 ảnh (JPG/PNG/WEBP, 5MB mỗi ảnh).
   - Khách: "Đơn mua" → mở đơn hoàn thành → "Đánh giá" / "Sửa đánh giá" (sửa được trong 30 ngày kể từ lúc gửi).
   - Trang sản phẩm: bấm "Có hình ảnh" để lọc, bấm ảnh để xem lớn; đánh giá đã sửa có chữ "Đã chỉnh sửa".
   - Admin: "Quản lý sản phẩm → Đánh giá sản phẩm", lọc "Có hình ảnh", ẩn cả đánh giá hoặc chỉ ẩn một ảnh vi phạm.

