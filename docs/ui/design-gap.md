# Khoảng lệch giao diện shop so với bản thiết kế

Nguồn chuẩn: `LoveTee-design-source.zip` (các file `Shop-*.dc.html`), khung 1440px. Ảnh sau khi sửa nằm ở `docs/ui/after-match/`.
Trạng thái: **Trước** = lệch ghi lại trước khi sửa · **Sau** = kết quả sau khi sửa (cập nhật ở cuối mỗi mục).

## Chung (token, bo góc)

| Khối | Thiết kế | Hiện tại (trước) | Sửa ở |
|---|---|---|---|
| Bo góc | Card 18px, nút/ô nhập 14px, chip 999px, swatch 5–10px | Quy tắc chung trong `index.css` ép mọi phần tử vuông góc (`border-radius: 0 !important`), nút 14px | `index.css`: lớp `.round-ui` bỏ quy tắc vuông cho các trang shop đã có thiết kế |
| Bóng card | `0 1px 2px rgba(17,17,17,.04), 0 10px 28px -14px rgba(17,17,17,.12)` | `shadow-btn-sm`, `shadow-soft`, `shadow-sm` lẫn lộn | token `--shadow-card` |
| Nền ô chip / tìm kiếm | `#f3f2f1` | `warm-50`, trắng có viền | token `--color-fill` |
| Giá tiền | `#c8102e` | `primary-600` (đã là `#c8102e`), trang giỏ dùng `pink-600` | token `--color-price` |
| Nút chính | 44px, bo 14px, `#d7192d`, bóng đỏ | `btn-primary` có viền 2px, nhảy lên khi hover, nhiều nơi bo tròn hết cỡ | lớp `.ds-btn` |
| Màu chữ nav/chip | `#383735` | `warm-700` (cùng giá trị) | dùng `warm-700` |

## 1. Header (`layouts/Header.jsx`)

| Khối | Thiết kế | Trước |
|---|---|---|
| Khung | Cao 72px (padding 16px 40px), nền trắng, viền dưới 1px `#efeeed` | Viền `warm-200`, padding 14px |
| Logo | `♥ LoveTee`, 22px, đậm 800, trái tim đỏ, không khẩu hiệu | Icon trái tim 36px + chữ 24px + dòng "Wear love. Share love." |
| Menu | Bên trái sau logo (cách 24px), cách nhau 22px, 14px/600, mục chọn đỏ `#d7192d`, không gạch chân | Menu giữa, gạch chân đỏ, có icon nhà |
| Tìm kiếm | 280×40px, bo 14px, nền `#f3f2f1` | 256px, bo tròn hết cỡ, có viền |
| Giỏ hàng | Ô vuông 40px, bo 12px, nền `#f3f2f1`, hiện số món; ở trang giỏ nền đỏ chữ trắng | Icon + chấm số nhỏ |
| Đăng nhập | Nút đỏ cao 40px "Đăng nhập" | Link chữ + nút "Đăng ký" bo tròn |
| Đã đăng nhập | Tên khách 14px/600 | Avatar + tên + mũi tên |

## 2. Footer (`layouts/Footer.jsx`)

Bản thiết kế **không có footer**. Giữ nguyên footer hiện tại, không tự thiết kế.

## 3. Trang chủ (`pages/Home.jsx`)

| Khối | Thiết kế | Trước |
|---|---|---|
| Hero | 2 khối riêng: card chữ (padding 48px, tag đỏ nhạt, tiêu đề 52px/800, 2 nút) + ảnh bo 18px, tỉ lệ 1.15fr/1fr, cao tối thiểu 380px | Một banner gradient, carousel 3 slide có mũi tên và chấm, ảnh mờ dần |
| Tiêu đề sản phẩm | Trái: nhãn đỏ uppercase 12px + "Sản phẩm nổi bật" 26px; phải: chip lọc 36px | Căn giữa, có đường kẻ hai bên; chip viền bên dưới; link "Xem tất cả" |
| Lưới sản phẩm | 4 cột, gap 16px | 5 cột, mỗi thẻ kèm nút "Thêm vào giỏ" bên dưới |
| Voucher | 4 thẻ bo 18px, xen kẽ nền đen / đỏ, chữ trắng, mã monospace ở đáy | Khối gradient tối lớn, đồng hồ "Flash Deals", thẻ kính mờ, nút "Chép" |
| Studio custom | Không có | Khối gradient hồng + danh sách tính năng |
| Love Day | Card trắng: tag + tiêu đề 24px + mô tả bên trái, nút đỏ bên phải | Khối gradient đỏ + thẻ đếm 365 ngày |

## 4. Bộ sưu tập (`pages/ProductList.jsx`, `ProductFilterSidebar.jsx`, `ProductCard.jsx`)

| Khối | Thiết kế | Trước |
|---|---|---|
| Bố cục | Cột lọc 260px + nội dung, gap 24px, padding 24px 40px | Cột 288px, gap 32px, có breadcrumb |
| Bộ lọc | Card padding 20px; tiêu đề nhóm uppercase 12px, tracking .06em, `#6f6d6a`; mục danh mục cao 32px với chấm tròn 14px; giá là chip; màu là swatch 14px bo 5px; size là nút 36px bo 12px, chọn = đen | Tiêu đề "Bộ lọc tìm kiếm" có icon; radio; giá là danh sách + ô nhập; màu là ô viền 2 cột; size viền, chọn = đỏ |
| Đầu danh sách | Card: tiêu đề 24px + "Hiển thị N sản phẩm phù hợp"; nút sắp xếp dạng chip 40px | Card có viền, select viền, nút lưới/danh sách |
| Thẻ sản phẩm | Ảnh 4:3, padding 14px 16px 16px; dòng 1: danh mục 12px + tag đen "Custom được" (bo 8px, 11px); tên 15px/600; giá 16px/800 `#c8102e` + swatch 14px + size | Ảnh 4:5, tag trắng nổi trên ảnh, giá đậm, chấm màu tròn 16px, link "Custom mẫu này" |
| Phân trang | Card: "Hiển thị 1–6 trong 10 sản phẩm" + chip trang 34px, trang chọn đen | Thành phần `Pagination` dùng chung |

## 5. Chi tiết sản phẩm (`pages/ProductDetail.jsx`, `components/shared/VariantPicker.jsx`)

| Khối | Thiết kế | Trước |
|---|---|---|
| Breadcrumb | 13px `#6f6d6a`, padding 20px 40px 16px | 14px, margin 32px |
| Ảnh | Card padding 16px: ảnh 4:3 bo 14px + ảnh nhỏ 76px bo 14px, đang chọn có vòng đỏ 2px | Ảnh tỉ lệ đổi theo màn, ảnh nhỏ lưới 4–6 cột, viền |
| Thông tin | Card padding 26px: tag đỏ nhạt, tiêu đề 30px/800, giá 30px/800 + "SKU · Còn N sản phẩm" 12px, mô tả 14px | Không card; tồn kho màu xanh có icon; mô tả ở cuối trang |
| Chọn biến thể | Card padding 26px; "Màu sắc · Trắng"; swatch 30px bo 10px, chọn có vòng đỏ; size chia nhóm Nam / Nữ, nút 44px bo 12px, chọn = đen, hết hàng mờ gạch; số lượng trong khung `#f3f2f1` với nút 40px trắng | Swatch tròn 40px, size viền chọn đỏ nhạt, nhãn giới tính nhỏ dưới size |
| Nút | "Thêm vào giỏ" đỏ + "Mua ngay" đen, cao 52px, 15px; "Custom mẫu này" nền `#efeeed`; dòng nhắc đăng nhập 13px ở dưới | Nút 18px, "Custom" viền đỏ; dòng nhắc ở trên nút |

## 6. Giỏ hàng (`pages/Cart.jsx`)

| Khối | Thiết kế | Trước |
|---|---|---|
| Tiêu đề + bước | 30px/800 giữa; bước là ô 30px bo 10px, nhãn cùng hàng, nối bằng vạch 80×2px | Vòng tròn 40px, nhãn bên dưới |
| Freeship | Băng xanh `#e5f5ea` chữ `#166534`, bo 14px, 14px/600, không icon, không thanh tiến độ | Khung xanh có icon xe và thanh tiến độ |
| Danh sách | Card padding 8px 22px; dòng "Chọn tất cả (N) · Đã chọn x/y" + "Xóa tất cả"; mỗi món: ảnh 76px bo 14px, tên 15px/600, tag màu/size nền `#efeeed`; bên phải giá đỏ + bộ đếm nhỏ (ô 30px) | Ảnh 96×112, tag viền, giá đơn + thành tiền hồng, icon thùng rác |
| Tóm tắt | Card 380px padding 24px, sticky; ô mã giảm giá nền `#f7f7f6` bo 14px với chữ "Đã áp dụng" xanh; dòng 14px; tổng 24px/800 `#c8102e`; "Đã bao gồm VAT" căn phải; nút đỏ 52px | Màu hồng `pink-*`, ô nhập viền, nút đen "Áp dụng" |
