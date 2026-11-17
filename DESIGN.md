# LoveTee — Design Lock (Gen Z · Đen · Trắng khói · Đỏ)

Mọi giao diện (shop, quầy, admin; PC và mobile) dùng CHUNG bộ này. Không tự thêm màu/font/kiểu nút mới.
Token nằm ở `frontend/src/index.css` (`@theme`).

| Hạng mục | Khóa |
|---|---|
| Bảng màu | **Đen** `#111111` (chữ, viền) · **Trắng khói** `#f7f7f6` (nền) · **Đỏ** `#d7192d` (nhấn duy nhất, nút chính, giá/giảm giá) · **Xám** `warm-*` (chữ phụ, đường kẻ) · **Trắng** `#fff` (card). Cấm vàng, hồng |
| Mood | Cá tính, nổi bật, streetwear — hợp hoodie, sweater, khoác denim |
| Style | Không viền nút và khung sản phẩm; bóng mềm (nút chính đổ bóng đỏ nhẹ, card bóng xám nhẹ), bo 14–22px |
| Nút | Primary = nền đỏ + chữ trắng, không viền. Outline / secondary = nền xám nhạt, không viền. Hover nhấc 2px, bấm thì lún |
| Font | Be Vietnam Pro duy nhất. Tiêu đề 800, thân 400–600. Không serif |
| Motion | 200ms, easing nảy `--ease-pop`; chỉ nhấc/lún/scale nhỏ; tôn trọng `prefers-reduced-motion` |
| Bố cục | Shop: lưới thoáng, card viền đen; Admin/quầy: sidebar thu gọn được, bảng gọn. Mobile: 1 cột, chạm ≥ 40px |
| Ngôn ngữ | Tiếng Việt, giọng thân thiện, ngắn, xưng "bạn" |
