// Phân hệ, mô tả nghiệp vụ và nơi dùng trên giao diện của từng bảng.
// Cấu trúc (cột, kiểu, khóa, ràng buộc) KHÔNG viết ở đây: lấy thẳng từ SQL Server.
const LEGACY = "<b>Bảng của ERD gốc, vẫn giữ trong CSDL.</b> ";

module.exports = {
  clusters: [
    ["USERS", "Khách Hàng & Tài Khoản", "#3b82f6", ["accounts", "customer_profiles", "customer_addresses", "love_id_changes", "notifications"]],
    ["COUPLE", "Cặp Đôi & Love Day", "#f43f5e", ["couples", "milestones", "couple_milestone_rewards", "couple_greetings", "couple_point_logs", "couple_wishlists"]],
    ["PROMO", "Voucher, Khuyến Mãi & Minigame", "#f59e0b", ["vouchers", "customer_vouchers", "promotions", "promotion_products", "card_flip_plays"]],
    ["CATALOG", "Sản Phẩm & Danh Mục", "#10b981", ["categories", "products", "product_variants", "product_images", "product_colors", "product_sizes", "product_bundles", "bundle_items"]],
    ["INVENTORY", "Kho Hàng", "#14b8a6", ["inventories", "stock_documents", "stock_movements"]],
    ["SALES", "Giỏ Hàng, Hóa Đơn & Thanh Toán", "#06b6d4", ["cart_items", "invoices", "invoice_details", "invoice_vouchers", "payment_transactions", "invoice_histories", "invoice_refunds"]],
    ["POS", "Bán Tại Quầy & Ca", "#6366f1", ["pos_shifts", "pos_cash_movements", "pos_sale_holds", "pos_transfer_requests"]],
    ["AFTER_SALES", "Đổi Trả & Đánh Giá", "#ef4444", ["return_requests", "return_request_lines", "return_request_images", "pos_returns", "pos_return_lines", "invoice_returns", "invoice_return_items", "reviews", "review_images"]],
    ["WALLET", "Ví LoveTee", "#e11d48", ["wallet_transactions", "wallet_topups", "wallet_withdrawals", "customer_bank_accounts", "payment_webhook_events"]],
    ["CUSTOM", "Áo Custom", "#ec4899", ["custom_inquiries", "custom_inquiry_images", "custom_samples", "custom_requests", "custom_request_items", "custom_request_histories", "custom_fee_rules"]],
    ["STAFF", "Nhân Viên, Cửa Hàng & Chấm Công", "#8b5cf6", ["store_settings", "staff_profiles", "work_shift_templates", "work_schedules", "timesheet_adjustments"]],
  ],

  // Bảng của ERD gốc còn trong CSDL nhưng ứng dụng hiện tại không dùng nữa.
  legacy: ["product_bundles", "bundle_items", "couple_wishlists", "custom_requests", "custom_request_items", "custom_request_histories", "custom_fee_rules", "invoice_returns", "invoice_return_items"],

  // Mô tả viết lại (thay mô tả cũ đã lỗi thời) hoặc mới cho bảng thêm sau.
  docs: {
    customer_profiles: {
      desc: "Hồ sơ khách hàng, quan hệ 1-1 với accounts (khách do shop tạo tại quầy hoặc ở trang admin có `account_id` NULL). Mã khách, họ tên, SĐT, email, ảnh đại diện.<br><br><b>Luồng hoạt động:</b> Là người mua trên hóa đơn, chủ giỏ hàng, chủ ví. `love_id` (LT-XXXXXX) dùng để mời ghép đôi; `wallet_balance` là số dư Ví LoveTee, luôn bằng tổng `wallet_transactions.amount`. Cột `total_points` có từ thiết kế gốc, hiện chỉ hiển thị, không có nghiệp vụ cộng điểm cá nhân (điểm thưởng nằm ở `couples.shared_points`).",
      ui: "Tài khoản của tôi > Hồ sơ; Admin: Khách & cặp đôi > Khách hàng",
    },
    invoice_histories: {
      desc: "Nhật ký đổi trạng thái của hóa đơn và ai đổi.<br><br><b>Luồng hoạt động:</b> Mỗi lần trạng thái đơn đổi (admin xác nhận, giao hàng, hoàn tất, hủy, thanh toán qua webhook...) ghi một dòng; `updated_by_account_id` NULL nghĩa là hệ thống. Dùng để truy vết khi có khiếu nại.",
      ui: "Timeline tiến trình trong chi tiết hóa đơn",
    },
    accounts: {
      desc: "Bảng tài khoản chung cho toàn hệ thống (đăng nhập, mật khẩu, vai trò customer / staff / admin).<br><br><b>Luồng hoạt động:</b> Đăng ký tạo một dòng ở đây trước, rồi tạo hồ sơ ở `customer_profiles` hoặc `staff_profiles`. Đăng nhập Google lưu mã cố định `google_sub` (không trùng); tài khoản tạo bằng Google có `has_password` = 0 cho tới khi khách tự đặt mật khẩu. Đổi mật khẩu ghi `password_changed_at`, token cũ hết hiệu lực.",
      ui: "Đăng nhập / Đăng ký (kể cả Google); Tài khoản của tôi > Đổi mật khẩu",
    },
    couples: {
      desc: "Cặp đôi (Love Day), liên kết 2 khách hàng. Một khách có tối đa 1 cặp đang yêu và 1 lời mời đang gửi.<br><br><b>Luồng hoạt động:</b> A (owner) tìm và mời B bằng <b>ID LoveTee</b> -> dòng pending, hạn 7 ngày. B chấp nhận -> active, `partner_customer_id` = B, `paired_at` = lúc chấp nhận; số ngày yêu đếm từ `paired_at`. Từ chối -> declined, A hủy -> cancelled, quá hạn -> expired, rời cặp -> archived + `ended_at` (bộ đếm dừng). Ghép lại là một dòng mới. Admin được sửa ngày bắt đầu yêu (`paired_at`, không sau mốc quà đã đạt). `couple_photo_url`: ảnh chung của cặp. Cột `invited_phone` là lời mời bằng SĐT kiểu cũ, giữ cho dữ liệu cũ.",
      ui: "Trang Love Day (/loveday); Admin: Cặp đôi đang yêu (chi tiết cặp: sửa ngày bắt đầu yêu)",
    },
    couple_point_logs: {
      desc: "Sổ cộng / trừ điểm chung của cặp đôi.<br><br><b>Luồng hoạt động:</b> Khi cặp nhận quà cột mốc loại điểm, hệ thống ghi một dòng ở đây và cộng `couples.shared_points` trong cùng giao dịch, nên `shared_points` luôn bằng tổng `points_change`.",
      ui: "Trang Love Day (điểm chung của cặp)",
    },
    couple_wishlists: {
      desc: LEGACY + "Danh sách sản phẩm yêu thích chung của cặp đôi theo thiết kế ban đầu. Ứng dụng hiện tại không dùng bảng này: nút tim trên thẻ sản phẩm chỉ lưu trong trình duyệt của khách.",
      ui: "Không có giao diện dùng bảng này",
    },
    staff_profiles: {
      desc: "Hồ sơ nhân viên, quan hệ 1-1 bắt buộc với accounts. Mọi nhân viên làm ở cửa hàng duy nhất; admin cũng có hồ sơ nhân viên để mở ca và bán tại quầy.<br><br><b>Luồng hoạt động:</b> `staff_id` gắn vào hóa đơn quầy, ca bán hàng, lịch làm. `hourly_wage` là lương theo giờ admin đặt ở Bảng công, dùng để tính thành tiền.",
      ui: "Admin: Nhân sự > Nhân viên; Bảng công (đặt lương/giờ)",
    },
    pos_shifts: {
      desc: "Ca bán hàng tại quầy (mở ca / chốt ca). Mỗi nhân viên tối đa một ca đang mở.<br><br><b>Luồng hoạt động:</b> Chỉ mở được ca cho lịch làm đã duyệt hôm nay (`schedule_id`), từ 15 phút trước giờ bắt đầu. Đầu ca nhập tiền trong két (`initial_cash`). Hóa đơn và phiếu trả trong ca gắn `shift_id`. Chốt ca: tiền phải có = đầu ca + tiền mặt bán − tiền mặt hoàn + thu − chi (`expected_cash`), so với tiền đếm thực tế (`actual_cash`). Ca còn mở 2 giờ sau giờ kết thúc lịch thì báo admin một lần (`overdue_notified_at`).",
      ui: "Nhân viên: Ca bán hàng (mở / chốt ca); Admin: Bán hàng > Lịch sử ca",
    },
    categories: {
      desc: "Cây danh mục sản phẩm (cha - con qua `parent_id`). Mã danh mục là cột tính toán.<br><br><b>Luồng hoạt động:</b> Phân loại sản phẩm, hiển thị menu và bộ lọc ở cửa hàng. Danh mục ẩn `qua-tang-he-thong` chứa các món quà tặng. Cột `image_url` còn trong bảng nhưng giao diện không còn dùng ảnh danh mục.",
      ui: "Admin: Danh mục; menu và bộ lọc ở trang Sản phẩm",
    },
    products: {
      desc: "Sản phẩm gốc: tên (không trùng, so qua `product_name_key`), giá gốc, danh mục.<br><br><b>Luồng hoạt động:</b> Biến thể (size/màu) nằm ở `product_variants`. `allow_pair` + `pair_price`: giá khi mua theo cặp. `is_gift` = 1: món quà tặng 0đ, không bán, chỉ đi kèm voucher quà. Ngừng kinh doanh = `is_active` 0, giữ nguyên tồn kho. Giảm giá theo đợt nằm ở `promotions`; các cột `sale_*` là cách giảm giá cũ, đã chuyển sang `promotions` và không còn dùng.",
      ui: "Admin: Sản phẩm; Cửa hàng và Chi tiết sản phẩm",
    },
    product_images: {
      desc: "Album ảnh của sản phẩm: ảnh bìa (`is_thumbnail`), thứ tự hiển thị, ảnh theo màu (`color_id`).<br><br><b>Luồng hoạt động:</b> Trang chi tiết lấy ảnh theo `product_id`; khi khách chọn màu thì ưu tiên ảnh của màu đó. Gỡ ảnh = `is_active` 0.",
      ui: "Gallery ảnh trang Chi tiết sản phẩm; Admin: Sản phẩm > Ảnh",
    },
    product_variants: {
      desc: "Biến thể sản phẩm (SKU) theo giới tính, size, màu; có giá riêng (`price_override`), giá nhập (`cost_price`), khối lượng.<br><br><b>Luồng hoạt động:</b> Đây là thứ thực sự được bán: giỏ hàng, hóa đơn, tồn kho đều theo `variant_id`. Tại quầy, nhân viên quét mã in trên tem, chính là `sku`. Cột `barcode` có từ thiết kế gốc nhưng không còn dùng (không chỗ nào ghi vào).",
      ui: "Chọn size / màu khi mua; POS: quét mã SKU; Admin: Sản phẩm > Biến thể",
    },
    stock_documents: {
      desc: "Phiếu kho: nhập kho, xuất kho, kiểm kê điều chỉnh, xuất hủy. Mã phiếu là cột tính toán.<br><br><b>Luồng hoạt động:</b> Lập phiếu ở Kho hàng > Phiếu kho; phiếu và mọi dòng `stock_movements` của nó (mang `document_id`) ghi trong cùng một giao dịch. `declared_quantity`: tổng số lượng khai trên phiếu để đối chiếu.",
      ui: "Admin: Sản phẩm & kho > Quản lý xuất nhập tồn",
    },
    stock_movements: {
      desc: "Sổ kho: mỗi lần `inventories.stock_quantity` thay đổi ghi đúng một dòng trong cùng giao dịch (nhập, xuất, kiểm kê, xuất hủy, ngừng kinh doanh, bán quầy, đơn online, hoàn kho khi hủy, trả hàng tại quầy). `unit_cost`: giá nhập của lần nhập kho.<br><br>Bất biến: stock_quantity = SUM(change_qty) theo variant_id (kiểm tra bằng database/checks/stock_invariant.sql).",
      ui: "Admin: Quản lý xuất nhập tồn (lịch sử); Sản phẩm > Lịch sử kho",
    },
    product_bundles: {
      desc: LEGACY + "Combo / set đồ cặp có giá riêng theo thiết kế ban đầu. Ứng dụng hiện tại bán lẻ từng món (mua cặp dùng `products.pair_price`), không còn bán combo; bảng không có dữ liệu.",
      ui: "Không có giao diện dùng bảng này",
    },
    bundle_items: {
      desc: LEGACY + "Các món thành phần của một combo (`product_bundles`). Không còn dùng, không có dữ liệu.",
      ui: "Không có giao diện dùng bảng này",
    },
    cart_items: {
      desc: "Giỏ hàng của khách, mỗi dòng là một biến thể và số lượng.<br><br><b>Luồng hoạt động:</b> Thanh toán thành công thì các dòng được chuyển thành `invoice_details` và xóa khỏi giỏ. `pair_group_id` nhóm hai dòng của một lần mua theo cặp. Cột `bundle_id` (combo) còn theo thiết kế gốc nhưng không còn dùng.",
      ui: "Trang Giỏ hàng",
    },
    custom_requests: {
      desc: LEGACY + "Yêu cầu thiết kế áo custom theo luồng cũ (báo giá, duyệt, in). Đã được thay bằng form gửi ý tưởng `custom_inquiries`; bảng giữ dữ liệu cũ, hóa đơn cũ vẫn tham chiếu qua `invoice_details.custom_request_id`.",
      ui: "Không còn giao diện tạo mới (chỉ còn nhãn Custom trên hóa đơn cũ)",
    },
    custom_request_items: {
      desc: LEGACY + "Từng áo (tối đa 2) của một yêu cầu custom kiểu cũ: biến thể, kiểu in/thêu, vị trí, chữ, ảnh. Giữ cho dữ liệu cũ.",
      ui: "Không còn giao diện",
    },
    custom_request_histories: {
      desc: LEGACY + "Lịch sử đổi trạng thái của yêu cầu custom kiểu cũ. Giữ cho dữ liệu cũ.",
      ui: "Không còn giao diện",
    },
    custom_fee_rules: {
      desc: LEGACY + "Bảng phí custom kiểu cũ (in chữ, in hình, thêu...). Luồng custom hiện tại báo giá thủ công qua Zalo nên không dùng bảng này.",
      ui: "Không còn giao diện",
    },
    vouchers: {
      desc: "Mã giảm giá: giảm %, giảm tiền, miễn phí ship hoặc tặng quà; kênh áp dụng (`channel`: tất cả / online / tại quầy), đơn tối thiểu, giới hạn lượt, chỉ cho cặp đôi, chỉ đơn đầu tiên.<br><br><b>Luồng hoạt động:</b> `is_public` = 1: khách nào cũng nhập được (mỗi khách 1 lần). Voucher riêng được phát vào `customer_vouchers`. Voucher quà gắn món quà `gift_variant_id` × `gift_quantity`; voucher miễn ship chỉ dùng online.",
      ui: "Admin: Khuyến mãi > Voucher; khách: Ví voucher, chọn voucher khi thanh toán; POS: nhập mã",
    },
    invoices: {
      desc: "Hóa đơn chung cho đơn online và bán tại quầy. Lưu bản chụp người mua / người nhận để giữ đúng lịch sử.<br><br><b>Luồng hoạt động:</b> Đơn online: pending -> admin xác nhận (confirmed) -> processing -> shipping -> completed; hủy -> cancelled; hoàn tiền -> refunded. Đơn quầy hoàn tất ngay khi thanh toán. `payment_expires_at`: hạn trả tiền đơn chuyển khoản; `shipping_distance_m` / `shipping_duration_s` / `shipping_source`: phí ship tính theo khoảng cách; `completed_at`: mốc tính hạn đổi trả; `thank_you_mail_sent_at`: chống gửi trùng mail cảm ơn.",
      ui: "Admin: Quản lý hóa đơn; POS; khách: Đơn mua của tôi",
    },
    invoice_details: {
      desc: "Từng dòng hàng của hóa đơn, có bản chụp tên, SKU, tùy chọn để giữ đúng lịch sử dù sản phẩm sửa sau này.<br><br><b>Luồng hoạt động:</b> Chép tên / giá / SKU tại lúc đặt. `original_unit_price`: giá trước khuyến mãi; `is_gift` = 1: dòng quà 0đ do voucher quà thêm vào. `pair_group_id`: hai dòng của một lần mua theo cặp. `bundle_id`, `custom_request_id`, `custom_request_item_id` là tham chiếu của các luồng cũ, giữ cho hóa đơn cũ.",
      ui: "Chi tiết hóa đơn (Admin, POS, khách)",
    },
    payment_transactions: {
      desc: "Các lần thanh toán của một hóa đơn (một hóa đơn có thể trả nhiều phần).<br><br><b>Luồng hoạt động:</b> Mỗi lần trả tiền (tiền mặt, chuyển khoản, ví LoveTee, COD, hàng đổi trả...) tạo một dòng; tổng các dòng `success` bằng `grand_total` thì hóa đơn là đã thanh toán. Tiền mặt tại quầy lưu tiền khách đưa và tiền thối. Các phương thức `vnpay`, `momo`, `card_pos` còn trong ràng buộc cho dữ liệu cũ.",
      ui: "Lịch sử thanh toán trong chi tiết hóa đơn",
    },
    payment_webhook_events: {
      desc: "Mọi giao dịch chuyển khoản cổng thanh toán (SePay / demo) báo về, ghi đúng một lần theo (provider, provider_transaction_id).<br><br><b>Luồng hoạt động:</b> Khớp lệnh nạp ví (`topup_id`) hoặc lệnh chuyển khoản tại quầy (`pos_transfer_id`); gửi lại cùng mã giao dịch không cộng tiền lần hai. Tiền không khớp lệnh nào (`unmatched`, sai số tiền, về trễ) chờ admin xử lý: cộng vào ví khách, ghi nhận chuyển trả ngân hàng hoặc ghi chú (`resolution*`).",
      ui: "Admin: Ví & giao dịch > Nạp & chuyển khoản > Chuyển khoản nhận",
    },
    reviews: {
      desc: "Đánh giá sao và nhận xét, chỉ cho đơn đã hoàn tất (mua thật, qua `invoice_id`).<br><br><b>Luồng hoạt động:</b> Mỗi khách đánh giá một sản phẩm một lần trong một hóa đơn. Khách sửa được trong 30 ngày (`updated_at`). Ảnh đính kèm ở `review_images`.",
      ui: "Chi tiết sản phẩm > Đánh giá; Đơn mua của tôi > Đánh giá; Admin: Đánh giá sản phẩm",
    },
    invoice_returns: {
      desc: LEGACY + "Phiếu đổi / trả hàng theo thiết kế ban đầu. Đã được thay bằng `return_requests` (yêu cầu) và `pos_returns` (phiếu trả thực hiện); bảng không có dữ liệu.",
      ui: "Không có giao diện dùng bảng này",
    },
    invoice_return_items: {
      desc: LEGACY + "Chi tiết món của `invoice_returns`. Đã được thay bằng `return_request_lines` và `pos_return_lines`; không có dữ liệu.",
      ui: "Không có giao diện dùng bảng này",
    },

    // ---------------- bảng thêm sau ERD gốc ----------------
    card_flip_plays: {
      desc: "Lượt chơi minigame \"Gắp gấu\" (trước là lật thẻ) của khách.<br><br><b>Luồng hoạt động:</b> Mỗi khách 3 lượt miễn phí mỗi ngày (theo giờ Việt Nam; UNIQUE khách + ngày + `play_no`). Kết quả: trượt (`miss`), voucher giảm tiền hoặc voucher quà; trúng thì phát một `customer_vouchers` (hạn 7 ngày, dùng một lần) trong cùng giao dịch.",
      ui: "Trang Minigame (/minigame)",
    },
    couple_greetings: {
      desc: "Lời chúc kỷ niệm shop gửi cho cặp đôi trước một dịp sắp tới (cột mốc ngày yêu hoặc tròn năm).<br><br><b>Luồng hoạt động:</b> Admin chọn cặp ở Lịch kỷ niệm, viết lời chúc, có thể tặng kèm voucher (`customer_voucher_id`). Cả hai người nhận thông báo. Lịch hiển thị cặp nào đã được chúc cho dịp sắp tới.",
      ui: "Admin: Love Milestone > Lịch kỷ niệm",
    },
    custom_inquiries: {
      desc: "Ý tưởng áo custom khách gửi (mã LTC + số, cột tính toán): số lượng (đơn / cặp / nhóm), size, màu áo, kiểu in/thêu, ngày cần, mô tả, SĐT + Zalo, mẫu tham khảo.<br><br><b>Luồng hoạt động:</b> pending -> admin nhận (accepted) hoặc hủy có lý do (cancelled), ghi người xử lý. Shop liên hệ báo giá qua Zalo. `client_token` chống gửi trùng một form hai lần.",
      ui: "Trang Áo custom (Gửi ý tưởng); Tài khoản của tôi > Yêu cầu custom; Admin: Yêu cầu custom",
    },
    custom_inquiry_images: {
      desc: "Ảnh tham khảo khách đính kèm khi gửi ý tưởng custom. File lưu riêng tư (không công khai), chỉ khách đó và admin xem được.",
      ui: "Form Gửi ý tưởng; Admin: chi tiết yêu cầu custom",
    },
    custom_samples: {
      desc: "\"Mẫu khách đã làm\" hiển thị ở trang custom để khách tham khảo. Admin thêm / ẩn (không xóa); khách chọn một mẫu thì yêu cầu lưu bản chụp tên và ảnh mẫu.",
      ui: "Trang Áo custom (Mẫu đã làm); Admin: Yêu cầu custom > Mẫu khách đã làm",
    },
    product_colors: {
      desc: "Danh mục màu admin được chọn khi tạo biến thể, kèm mã màu #RRGGBB để hiện ô màu.<br><br><b>Luồng hoạt động:</b> Không xóa, `is_active` 0 để ẩn khỏi form. `product_variants` vẫn lưu màu dạng chữ (SKU dựng từ đó); ảnh sản phẩm theo màu tham chiếu `color_id`.",
      ui: "Admin: Sản phẩm & kho > Size & màu sắc",
    },
    product_sizes: {
      desc: "Danh mục size admin được chọn khi tạo biến thể (S, M, L, XL, XXL, Free...). Không xóa, `is_active` 0 để ẩn; biến thể cũ vẫn giữ size của nó.",
      ui: "Admin: Sản phẩm & kho > Size & màu sắc",
    },
    promotions: {
      desc: "Chương trình giảm giá theo đợt (mã KM + số, cột tính toán): một mức giảm 1-90%, thời gian bắt đầu - kết thúc, bật / tắt.<br><br><b>Luồng hoạt động:</b> Giá sau khuyến mãi = giá gốc × (100 − %) / 100, làm tròn 1.000đ; voucher vẫn áp dụng thêm trên giá đó. Một sản phẩm chỉ thuộc một chương trình đang bật tại một thời điểm.",
      ui: "Admin: Khuyến mãi > Chương trình giảm giá; giá gạch ngang ở cửa hàng và POS",
    },
    promotion_products: {
      desc: "Sản phẩm thuộc một chương trình giảm giá (bảng nối nhiều - nhiều, khóa chính kép promotion_id + product_id).",
      ui: "Admin: Khuyến mãi > Chương trình giảm giá > chọn sản phẩm",
    },
    invoice_refunds: {
      desc: "Phiếu hoàn tiền của một hóa đơn (mã LTHT + số): hủy đơn đã trả trước, hoàn tiền khi trả hàng.<br><br><b>Luồng hoạt động:</b> Hoàn vào Ví LoveTee (xong ngay), tiền mặt, hoặc chuyển khoản: phiếu pending chờ shop chuyển tay về tài khoản đã xác minh của khách (lưu bản chụp ngân hàng), xong thì nhập mã giao dịch (mỗi mã dùng một lần) -> completed.",
      ui: "Admin: Ví & giao dịch > Hoàn tiền & trả hàng > Hoàn tiền đơn; khách: chi tiết đơn",
    },
    pos_cash_movements: {
      desc: "Thu / chi tiền mặt trong ca không gắn hóa đơn (tiền ship, mua túi, đồ dùng, thêm tiền lẻ).<br><br><b>Luồng hoạt động:</b> `in` cộng vào két, `out` trừ khỏi két, số tiền luôn dương, bắt buộc lý do và người ghi. Được tính vào tiền phải có khi chốt ca; ca đã đóng thì không ghi thêm.",
      ui: "Nhân viên: Ca bán hàng > Thu / chi trong ca",
    },
    pos_sale_holds: {
      desc: "Hạn 30 phút cho mỗi đơn đang bán (tab) tại quầy của một nhân viên, giữ trên server.<br><br><b>Luồng hoạt động:</b> Quá hạn thì không thanh toán được cho tới khi nhân viên gia hạn (`extended_count`). `closed_at` ghi khi đơn đã thanh toán / đóng. Không giữ tồn kho, chỉ giới hạn thời gian thao tác.",
      ui: "POS: Bán hàng tại quầy (các tab đơn đang bán)",
    },
    pos_transfer_requests: {
      desc: "Lệnh chuyển khoản tại quầy (mã LTQ + số, cột tính toán).<br><br><b>Luồng hoạt động:</b> Thu ngân chọn \"Chuyển khoản\", màn hình hiện VietQR đúng số tiền và nội dung là mã lệnh. Webhook cổng thanh toán báo tiền về -> paid, màn hình quầy tự xác nhận. Một lệnh đã trả chỉ dùng cho đúng một hóa đơn (`invoice_id`), nên một lần chuyển không trả hai đơn.",
      ui: "POS: Thanh toán > Chuyển khoản (QR)",
    },
    pos_returns: {
      desc: "Phiếu trả / đổi hàng đã thực hiện (mã TH + số), dùng chung cho hóa đơn quầy và đơn online.<br><br><b>Luồng hoạt động:</b> `returned_value` = giá trị hàng trả (đã trừ phần giảm giá); `refund_amount` = tiền trả lại khách (tiền mặt từ két ca, chuyển khoản, hoặc ví); `exchange_invoice_id` = hóa đơn hàng đổi. Đơn online: `shift_id` NULL, có thể hoàn phí ship (`shipping_refund`) khi lỗi do shop, gắn phiếu hoàn tiền `refund_id`.",
      ui: "POS: Đổi hàng tại quầy; Admin: Ví & giao dịch > Hoàn tiền & trả hàng > Trả hàng",
    },
    pos_return_lines: {
      desc: "Từng dòng hàng của phiếu trả: dòng hóa đơn gốc, biến thể, số lượng trả và giá trị của số lượng đó. Hàng trả về được cộng lại kho (`stock_movements` loại pos_return), hàng lỗi xuất hủy.",
      ui: "Chi tiết phiếu đổi / trả",
    },
    return_requests: {
      desc: "Yêu cầu trả / đổi hàng (mã yêu cầu là cột tính toán), kênh online hoặc tại quầy.<br><br><b>Luồng hoạt động:</b> <b>Online:</b> khách gửi trong hạn đổi trả (lý do, ảnh, cách hoàn tiền) -> admin duyệt hoặc từ chối -> nhận hàng thì admin ghi phiếu trả (`return_id` -> `pos_returns`) -> completed. <b>Tại quầy:</b> nhân viên có ca lập yêu cầu (hàng trả, hàng đổi `exchange_items`) -> admin duyệt -> nhân viên có ca hoàn tất. Mỗi hóa đơn chỉ một yêu cầu đang mở.",
      ui: "Khách: Đơn mua > Yêu cầu trả hàng; POS: Đổi hàng tại quầy; Admin: Ví & giao dịch > Hoàn tiền & trả hàng > Trả hàng",
    },
    return_request_lines: {
      desc: "Các món trong yêu cầu trả hàng: dòng hóa đơn, số lượng, số lượng bị lỗi (`defective`).",
      ui: "Chi tiết yêu cầu đổi trả",
    },
    return_request_images: {
      desc: "Ảnh chứng minh đính kèm yêu cầu trả hàng (file lưu riêng tư).",
      ui: "Form yêu cầu trả hàng; Admin: chi tiết yêu cầu",
    },
    review_images: {
      desc: "Ảnh kèm đánh giá, tối đa 5 ảnh đang dùng mỗi đánh giá.<br><br><b>Luồng hoạt động:</b> Khách gỡ ảnh = `is_active` 0 (`removed_at`); admin ẩn ảnh vi phạm = `is_hidden` 1 (ghi người ẩn). Không xóa cứng dòng nào.",
      ui: "Chi tiết sản phẩm > Đánh giá; Admin: Đánh giá sản phẩm",
    },
    work_shift_templates: {
      desc: "Ca mẫu (vd Ca sáng 08:00-16:00, Ca chiều 14:00-22:00) để xếp lịch nhanh. Sửa ca mẫu không đổi giờ của lịch đã xếp.",
      ui: "Admin: Nhân sự > Lịch làm (ca mẫu)",
    },
    work_schedules: {
      desc: "Lịch làm của nhân viên: ngày, ca, giờ bắt đầu - kết thúc (chép từ ca mẫu).<br><br><b>Luồng hoạt động:</b> Chỉ admin xếp lịch (approved ngay) và chép lịch cả tuần; nhân viên không tự đăng ký. Một nhân viên không có hai ca trùng giờ trong một ngày. Ca bán hàng (`pos_shifts.schedule_id`) chỉ mở được cho lịch đã duyệt hôm nay. Cột `source` và trạng thái pending/rejected còn cho dữ liệu đăng ký ca kiểu cũ.",
      ui: "Admin: Nhân sự > Lịch làm; Nhân viên: Lịch làm của tôi",
    },
    timesheet_adjustments: {
      desc: "Chỉnh công thủ công của admin: cộng / trừ số phút cho một nhân viên vào một ngày, kèm lý do.<br><br><b>Luồng hoạt động:</b> Bảng công = giờ thực làm theo ca bán hàng (tính trong giờ lịch) + tổng phút chỉnh; ngày công tính thêm phút chỉnh ÷ 480. Thành tiền = giờ tính lương × `staff_profiles.hourly_wage`. Admin xóa được lần chỉnh nhập sai.",
      ui: "Admin: Nhân sự > Bảng công > nút Sửa (Chỉnh công)",
    },
  },
};
