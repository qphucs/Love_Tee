# LoveTee — Design Lock (Đỏ rượu × Kem)

Mọi giao diện (shop, quầy POS, admin; PC và mobile) dùng CHUNG bộ này. Không tự thêm màu, font hay kiểu nút mới.
Token nằm ở `frontend/src/index.css` (`@theme`). Component dùng chung nằm ở `frontend/src/components/ui`.

| Hạng mục | Khóa |
|---|---|
| Màu chính | **Đỏ rượu** `#790B13` (`primary-600`, `btn`): nút chính, nhấn, banner, footer. Hover `#5E0910` (`primary-700`) |
| Nền | **Kem** `#FFF0DC` (`cream`, `warm-100`) cho vùng nhấn. Nền trang `#FFF8EE` (`page`, `warm-50`). Thẻ, bảng nền trắng |
| Chữ | Nâu đỏ đậm `#2A1416` (`ink`, `gray-900`). Chữ phụ `gray-500` / `warm-500` |
| Giá | Đỏ tươi `#B3121D` (`price`), chỉ dùng cho giá và giảm giá |
| Trạng thái | `success` xanh lá dịu, `warning` hổ phách, `danger` đỏ, `info` nâu cacao. Không dùng xanh dương, hồng, tím |
| Admin / POS | Nền kem nhạt, sidebar trắng, mục đang chọn nền `primary-50` chữ đỏ, nút chính đỏ, bảng trắng |
| Font | Tiêu đề lớn (h1, h2, `.font-display`) **Oswald** 600. Thân bài **Be Vietnam Pro** 400–600 |
| Bo góc | Nút, ô nhập 10px (`rounded-lg`). Thẻ, khung 12px (`rounded-xl`). Chip, avatar bo tròn |
| Viền / bóng | Viền 1px `warm-200`. Bóng rất nhẹ, chỉ cho thẻ và menu nổi |
| Chuyển động | Chỉ đổi màu và mờ dần 150ms. Không nhấc, lún, nảy, scale. Tôn trọng `prefers-reduced-motion` |
| Bố cục | Nội dung tối đa 1280px, căn giữa. Khoảng cách bội số 4/8px. Mobile 1 cột, vùng chạm ≥ 40px |
| Ngôn ngữ | Tiếng Việt, giọng thân thiện, ngắn, xưng "bạn" |
