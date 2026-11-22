# LoveTee — Design Lock (Nâu cacao · Kem · Nâu đất)

Mọi giao diện (shop, quầy, admin; PC và mobile) dùng CHUNG bộ này. Không tự thêm màu/font/kiểu nút mới.
Token nằm ở `frontend/src/index.css` (`@theme`).

| Hạng mục | Khóa |
|---|---|
| Bảng màu | **Nâu cacao** `#6b4c41` (nút chính, nhấn) · **Kem** `#faf6f1` (nền) · **Nâu đậm** `#3a2a24` (chữ, `ink`) · **Be / nâu đất** `warm-*` (viền, chữ phụ) · **Đỏ gạch** `#b3241c` (chỉ giá / giảm giá) · **Trắng** `#fff` (card). Cấm xanh, hồng |
| Mood | Cá tính, nổi bật, streetwear — hợp hoodie, sweater, khoác denim |
| Style | Không viền nút và khung sản phẩm; bóng mềm (nút chính đổ bóng nâu nhẹ, card bóng xám nhẹ), bo 14–22px |
| Nút | Primary = nền nâu cacao + chữ trắng, không viền. Outline / secondary = nền xám nhạt, không viền. Hover nhấc 2px, bấm thì lún |
| Font | Be Vietnam Pro duy nhất. Tiêu đề 800, thân 400–600. Không serif |
| Motion | 200ms, easing nảy `--ease-pop`; chỉ nhấc/lún/scale nhỏ; tôn trọng `prefers-reduced-motion` |
| Bố cục | Shop: lưới thoáng, card viền đen; Admin/quầy: sidebar thu gọn được, bảng gọn. Mobile: 1 cột, chạm ≥ 40px |
| Ngôn ngữ | Tiếng Việt, giọng thân thiện, ngắn, xưng "bạn" |
