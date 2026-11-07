-- =====================================================================
-- LoveTee - demo data for Custom Couple T-shirt (structure v2)
--
-- Inserts only missing rows (safe to run more than once). Do NOT run on production data.
-- Requires the v6 structure (new install script, or migrations 002 to 006: roles admin / staff, one shop and one stock).
--
-- Accounts (password 123456):
--   custom.anh@lovetee.demo  (customer)   custom.hai@lovetee.demo (customer) -> couple "Anh & Hải"
--   custom.manager@lovetee.demo (admin)   custom.pos@lovetee.demo  (staff)
-- 3 customisable products (T-shirt, hoodie, polo), colours Đen/Trắng/Hồng/Navy, sizes S-XL, 30 in stock each from one
-- stock receipt (minus the shirts of the demo invoices that are already confirmed or later), written in the stock
-- ledger like the backend does (database/checks/stock_invariant.sql stays at 0 rows).
-- 10 custom requests (mostly couple sets) covering every status, with histories and linked invoices.
-- =====================================================================

USE CouplesClothingDB_Reviewed;
GO
-- Filtered indexes need QUOTED_IDENTIFIER ON (default in SSMS, off in sqlcmd without -I).
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

-- BCrypt of '123456' (same as backend/src/main/resources/data.sql)
DECLARE @passwordHash VARCHAR(255) = '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK';

-- ---------------------------------------------------------------- accounts & profiles
INSERT INTO accounts (email, password_hash, role, status)
SELECT v.email, @passwordHash, v.role, 'active'
FROM (VALUES
    ('custom.anh@lovetee.demo', 'customer'),
    ('custom.hai@lovetee.demo', 'customer'),
    ('custom.manager@lovetee.demo', 'admin'),
    ('custom.pos@lovetee.demo', 'staff')
) AS v(email, role)
WHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.email = v.email);

INSERT INTO staff_profiles (account_id, staff_code, full_name, phone, position_name)
SELECT a.account_id, v.staff_code, v.full_name, v.phone, v.position_name
FROM (VALUES
    ('custom.manager@lovetee.demo', 'DEMO-MGR', N'Võ Quản Lý Custom', '0988000001', N'Quản lý xưởng in'),
    ('custom.pos@lovetee.demo', 'DEMO-POS', N'Đỗ Thu Ngân', '0988000002', N'Nhân viên bán hàng')
) AS v(email, staff_code, full_name, phone, position_name)
JOIN accounts a ON a.email = v.email
WHERE NOT EXISTS (SELECT 1 FROM staff_profiles s WHERE s.staff_code = v.staff_code);

INSERT INTO customer_profiles (account_id, customer_code, full_name, phone, email, gender, total_points)
SELECT a.account_id, v.customer_code, v.full_name, v.phone, v.email, v.gender, 0
FROM (VALUES
    ('custom.anh@lovetee.demo', 'CUSDEMO01', N'Trần Minh Anh', '0977000001', 'female'),
    ('custom.hai@lovetee.demo', 'CUSDEMO02', N'Lê Văn Hải', '0977000002', 'male')
) AS v(email, customer_code, full_name, phone, gender)
JOIN accounts a ON a.email = v.email
WHERE NOT EXISTS (SELECT 1 FROM customer_profiles c WHERE c.customer_code = v.customer_code);

DECLARE @anh INT = (SELECT customer_id FROM customer_profiles WHERE customer_code = 'CUSDEMO01');
DECLARE @hai INT = (SELECT customer_id FROM customer_profiles WHERE customer_code = 'CUSDEMO02');
DECLARE @adminAccount INT = (SELECT account_id FROM accounts WHERE email = 'custom.manager@lovetee.demo');
DECLARE @anhAccount INT = (SELECT account_id FROM accounts WHERE email = 'custom.anh@lovetee.demo');

IF NOT EXISTS (SELECT 1 FROM couples WHERE couple_name = N'Anh & Hải')
BEGIN
    IF COL_LENGTH('dbo.couples', 'paired_at') IS NULL
        INSERT INTO couples (owner_customer_id, partner_customer_id, couple_name, anniversary_date, shared_points, status)
        VALUES (@anh, @hai, N'Anh & Hải', '2023-02-14', 0, 'active');
    ELSE
        -- v3 (migration 003_love_day): an active couple has its pairing time
        EXEC sp_executesql N'INSERT INTO couples (owner_customer_id, partner_customer_id, couple_name, anniversary_date,
                shared_points, status, created_at, updated_at, invited_phone, invited_customer_id, invite_expires_at, paired_at)
            VALUES (@anh, @hai, N''Anh & Hải'', ''2023-02-14'', 0, ''active'', ''2023-02-14 18:30:00'', ''2023-02-14 19:00:00'',
                ''0977000002'', @hai, ''2023-02-21 18:30:00'', ''2023-02-14 19:00:00'')',
            N'@anh INT, @hai INT', @anh = @anh, @hai = @hai;
END
DECLARE @couple INT = (SELECT couple_id FROM couples WHERE couple_name = N'Anh & Hải');

-- ---------------------------------------------------------------- products & stock
IF NOT EXISTS (SELECT 1 FROM categories WHERE slug = 'ao-cap-custom')
    INSERT INTO categories (category_name, slug, parent_id, is_active) VALUES (N'Áo Cặp Custom', 'ao-cap-custom', NULL, 1);
DECLARE @category INT = (SELECT category_id FROM categories WHERE slug = 'ao-cap-custom');

INSERT INTO products (category_id, product_name, slug, description, price_base, allow_customization, is_active)
SELECT @category, v.name, v.slug, v.description, v.price, 1, 1
FROM (VALUES
    (N'Áo Thun Couple Custom', 'ao-thun-couple-custom', N'Cotton 100%, in hoặc thêu tên, ngày kỷ niệm theo yêu cầu.', 199000),
    (N'Hoodie Couple Custom', 'hoodie-couple-custom', N'Nỉ bông dày, thêu chữ tinh tế cho các cặp đôi.', 399000),
    (N'Polo Couple Custom', 'polo-couple-custom', N'Vải cá sấu thoáng mát, thêu ngực trái theo yêu cầu.', 299000)
) AS v(name, slug, description, price)
WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.slug = v.slug);

INSERT INTO product_images (product_id, image_url, is_thumbnail, display_order)
SELECT p.product_id, v.url, 1, 0
FROM (VALUES
    ('ao-thun-couple-custom', 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800'),
    ('hoodie-couple-custom', 'https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=800'),
    ('polo-couple-custom', 'https://images.unsplash.com/photo-1586363104862-3a5e2ab60d99?w=800')
) AS v(slug, url)
JOIN products p ON p.slug = v.slug
WHERE NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = p.product_id);

-- 4 colours x 4 sizes per product, SKU = prefix-colour-size
INSERT INTO product_variants (product_id, sku, gender, size, color, weight_g)
SELECT p.product_id, CONCAT(pr.prefix, '-', c.code, '-', s.size), 'unisex', s.size, c.name, pr.weight
FROM (VALUES ('ao-thun-couple-custom', 'CTEE', 250), ('hoodie-couple-custom', 'CHOOD', 600), ('polo-couple-custom', 'CPOLO', 300))
     AS pr(slug, prefix, weight)
JOIN products p ON p.slug = pr.slug
CROSS JOIN (VALUES ('BLK', N'Đen'), ('WHT', N'Trắng'), ('PNK', N'Hồng'), ('NVY', N'Navy')) AS c(code, name)
CROSS JOIN (VALUES ('S'), ('M'), ('L'), ('XL')) AS s(size)
WHERE NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.sku = CONCAT(pr.prefix, '-', c.code, '-', s.size));

-- stock: one receipt (PN) of 30 for every demo SKU that has no stock row yet
DECLARE @newSkus TABLE (variant_id INT PRIMARY KEY);
INSERT INTO @newSkus (variant_id)
SELECT v.variant_id
FROM product_variants v
WHERE (v.sku LIKE 'CTEE-%' OR v.sku LIKE 'CHOOD-%' OR v.sku LIKE 'CPOLO-%')
  AND NOT EXISTS (SELECT 1 FROM inventories i WHERE i.variant_id = v.variant_id);

IF EXISTS (SELECT 1 FROM @newSkus)
BEGIN
    INSERT INTO stock_documents (document_type, supplier_name, note, created_by_account_id)
    VALUES ('import', N'Xưởng demo', N'Nhập hàng demo custom', @adminAccount);
    DECLARE @receiptId INT = SCOPE_IDENTITY();
    INSERT INTO inventories (variant_id, stock_quantity, shelf_location)
    SELECT variant_id, 30, N'Kệ Custom' FROM @newSkus;
    INSERT INTO stock_movements (variant_id, change_qty, qty_after, type, reason, created_by_account_id, document_id)
    SELECT variant_id, 30, 30, 'import', N'Nhập hàng demo custom', @adminAccount, @receiptId FROM @newSkus;
END

-- ---------------------------------------------------------------- custom requests
-- quote dates of the "approved" demos are relative to today so they stay orderable for a while
DECLARE @requests TABLE (
    code VARCHAR(50), status VARCHAR(30), product_slug VARCHAR(200), customer_id INT, created_at DATETIME2,
    updated_at DATETIME2, customer_note NVARCHAR(1000), staff_note NVARCHAR(1000), estimated_fee DECIMAL(15,2),
    extra_fee DECIMAL(15,2), revision_count INT, handled BIT, approved_at DATETIME2, quote_expires_at DATETIME2);

INSERT INTO @requests VALUES
 ('REQ202610010001', 'submitted',         'ao-thun-couple-custom', @anh, '2026-10-01 09:15', '2026-10-01 09:15', N'Giao trước 14/2 giúp mình nhé', NULL, 110000, 0, 0, 0, NULL, NULL),
 ('REQ202610010002', 'reviewing',         'hoodie-couple-custom',  @anh, '2026-10-01 14:30', '2026-10-02 08:00', NULL, NULL, 160000, 0, 0, 1, NULL, NULL),
 ('REQ202610020001', 'revision_required', 'ao-thun-couple-custom', @hai, '2026-10-02 10:00', '2026-10-02 16:20', NULL, N'Chữ quá dài so với vị trí ngực trái, vui lòng rút gọn còn tối đa 10 ký tự', 60000, 0, 0, 1, NULL, NULL),
 ('REQ202610020002', 'approved',          'polo-couple-custom',    @anh, '2026-10-02 11:00', DATEADD(day, -1, SYSDATETIME()), NULL, N'Mẫu đẹp, shop sẽ thêu chỉ trắng', 160000, 150000, 0, 1, DATEADD(day, -1, SYSDATETIME()), DATEADD(day, 13, SYSDATETIME())),
 ('REQ202610030001', 'approved',          'ao-thun-couple-custom', @hai, '2026-10-03 08:45', '2026-10-04 10:00', NULL, NULL, 80000, 90000, 0, 1, DATEADD(day, -2, SYSDATETIME()), DATEADD(day, 12, SYSDATETIME())),
 ('REQ202610030002', 'printing',          'hoodie-couple-custom',  @anh, '2026-10-03 13:00', '2026-10-05 09:00', NULL, NULL, 160000, 140000, 1, 1, '2026-10-04 09:00', '2026-10-18 09:00'),
 ('REQ202610040001', 'completed',         'ao-thun-couple-custom', @anh, '2026-10-04 07:30', '2026-10-06 17:00', N'Quà kỷ niệm 1000 ngày', NULL, 110000, 140000, 0, 1, '2026-10-04 10:00', '2026-10-18 10:00'),
 ('REQ202610040002', 'rejected',          'polo-couple-custom',    @hai, '2026-10-04 15:00', '2026-10-05 08:30', NULL, N'Hình in có logo thương hiệu khác, shop không thể in', 110000, 0, 0, 1, NULL, NULL),
 ('REQ202610040003', 'cancelled',         'ao-thun-couple-custom', @hai, '2026-10-04 16:00', '2026-10-04 18:00', NULL, NULL, 60000, 0, 0, 0, NULL, NULL),
 ('REQ202610050001', 'expired',           'ao-thun-couple-custom', @anh, '2026-09-15 10:00', '2026-09-30 00:05', NULL, NULL, 60000, 60000, 0, 1, '2026-09-15 15:00', '2026-09-29 15:00');

INSERT INTO custom_requests (customer_id, couple_id, product_id, request_code, customer_note, staff_note, extra_fee,
                             status, created_at, updated_at, estimated_fee, revision_count, handled_by_account_id,
                             approved_at, quote_expires_at)
SELECT r.customer_id, @couple, p.product_id, r.code, r.customer_note, r.staff_note, r.extra_fee, r.status, r.created_at,
       r.updated_at, r.estimated_fee, r.revision_count, CASE WHEN r.handled = 1 THEN @adminAccount END,
       r.approved_at, r.quote_expires_at
FROM @requests r
JOIN products p ON p.slug = r.product_slug
WHERE NOT EXISTS (SELECT 1 FROM custom_requests c WHERE c.request_code = r.code);

-- shirts (sku decides product, colour and size)
INSERT INTO custom_request_items (custom_request_id, display_order, wearer_label, variant_id, custom_type, placement,
                                  text_content, font_style, text_color, estimated_item_fee)
SELECT c.custom_request_id, v.display_order, v.wearer_label, pv.variant_id, v.custom_type, v.placement,
       v.text_content, v.font_style, v.text_color, v.fee
FROM (VALUES
    ('REQ202610010001', 1, N'Anh', 'CTEE-PNK-M',  'print',      'front_center', N'Hải 14.02.2023', 'pacifico',         '#FFFFFF', 30000),
    ('REQ202610010001', 2, N'Em',  'CTEE-NVY-L',  'embroidery', 'chest_left',   N'Trà',            'dancing_script',   '#F9A8D4', 80000),
    ('REQ202610010002', 1, N'Anh', 'CHOOD-BLK-L', 'embroidery', 'chest_left',   N'Forever',        'playfair_display', '#FFFFFF', 80000),
    ('REQ202610010002', 2, N'Em',  'CHOOD-WHT-M', 'embroidery', 'chest_left',   N'Always',         'playfair_display', '#111111', 80000),
    ('REQ202610020001', 1, N'Hải', 'CTEE-WHT-L',  'print',      'chest_left',   N'Mãi mãi bên nhau nhé em yêu', 'be_vietnam_pro', '#E11D48', 30000),
    ('REQ202610020001', 2, N'Trà', 'CTEE-PNK-S',  'print',      'chest_left',   N'Mãi mãi bên nhau nhé anh yêu', 'be_vietnam_pro', '#1E3A8A', 30000),
    ('REQ202610020002', 1, N'Anh', 'CPOLO-NVY-L', 'embroidery', 'chest_left',   N'A ♥ H',          'lobster',          '#FFFFFF', 80000),
    ('REQ202610020002', 2, N'Em',  'CPOLO-WHT-M', 'embroidery', 'chest_left',   N'H ♥ A',          'lobster',          '#1E3A8A', 80000),
    ('REQ202610030001', 1, N'Hải', 'CTEE-BLK-L',  'print',      'back_center',  N'Player 1',       'be_vietnam_pro',   '#FFFFFF', 40000),
    ('REQ202610030001', 2, N'Trà', 'CTEE-WHT-S',  'print',      'back_center',  N'Player 2',       'be_vietnam_pro',   '#111111', 40000),
    ('REQ202610030002', 1, N'Anh', 'CHOOD-NVY-XL','embroidery', 'front_center', N'Mr.',            'pacifico',         '#FFFFFF', 80000),
    ('REQ202610030002', 2, N'Em',  'CHOOD-PNK-M', 'embroidery', 'front_center', N'Mrs.',           'pacifico',         '#FFFFFF', 80000),
    ('REQ202610040001', 1, N'Anh', 'CTEE-BLK-M',  'print',      'front_center', N'1000 ngày yêu',  'dancing_script',   '#F9A8D4', 30000),
    ('REQ202610040001', 2, N'Em',  'CTEE-PNK-S',  'embroidery', 'chest_left',   N'1000 days',      'dancing_script',   '#E11D48', 80000),
    ('REQ202610040002', 1, N'Hải', 'CPOLO-BLK-L', 'print',      'front_center', N'Just do it',     'be_vietnam_pro',   '#FFFFFF', 30000),
    ('REQ202610040002', 2, N'Trà', 'CPOLO-PNK-S', 'embroidery', 'chest_left',   N'Love',           'lobster',          '#FFFFFF', 80000),
    ('REQ202610040003', 1, N'Hải', 'CTEE-NVY-M',  'print',      'front_center', N'Team Hải',       'lobster',          '#FFFFFF', 30000),
    ('REQ202610040003', 2, N'Trà', 'CTEE-PNK-M',  'print',      'front_center', N'Team Trà',       'lobster',          '#FFFFFF', 30000),
    ('REQ202610050001', 1, N'Anh', 'CTEE-WHT-M',  'print',      'front_center', N'Since 2023',     'playfair_display', '#111111', 30000),
    ('REQ202610050001', 2, N'Em',  'CTEE-BLK-S',  'print',      'front_center', N'Since 2023',     'playfair_display', '#FFFFFF', 30000)
) AS v(code, display_order, wearer_label, sku, custom_type, placement, text_content, font_style, text_color, fee)
JOIN custom_requests c ON c.request_code = v.code
JOIN product_variants pv ON pv.sku = v.sku
WHERE NOT EXISTS (SELECT 1 FROM custom_request_items i
                  WHERE i.custom_request_id = c.custom_request_id AND i.display_order = v.display_order);

-- timelines (by = 'C' customer of the request, 'M' admin (custom.manager), NULL system)
INSERT INTO custom_request_histories (custom_request_id, status_from, status_to, changed_by_account_id, note, created_at)
SELECT c.custom_request_id, v.status_from, v.status_to,
       CASE v.actor WHEN 'M' THEN @adminAccount WHEN 'C' THEN cp.account_id END, v.note, v.created_at
FROM (VALUES
    ('REQ202610010001', NULL, 'submitted', 'C', N'Khách gửi yêu cầu', '2026-10-01 09:15'),
    ('REQ202610010002', NULL, 'submitted', 'C', N'Khách gửi yêu cầu', '2026-10-01 14:30'),
    ('REQ202610010002', 'submitted', 'reviewing', 'M', NULL, '2026-10-02 08:00'),
    ('REQ202610020001', NULL, 'submitted', 'C', N'Khách gửi yêu cầu', '2026-10-02 10:00'),
    ('REQ202610020001', 'submitted', 'revision_required', 'M', N'Chữ quá dài so với vị trí ngực trái, vui lòng rút gọn còn tối đa 10 ký tự', '2026-10-02 16:20'),
    ('REQ202610020002', NULL, 'submitted', 'C', N'Khách gửi yêu cầu', '2026-10-02 11:00'),
    ('REQ202610020002', 'submitted', 'approved', 'M', N'Phí chốt 150.000 ₫. Mẫu đẹp, shop sẽ thêu chỉ trắng', '2026-10-03 09:00'),
    ('REQ202610030001', NULL, 'submitted', 'C', N'Khách gửi yêu cầu', '2026-10-03 08:45'),
    ('REQ202610030001', 'submitted', 'approved', 'M', N'Phí chốt 90.000 ₫', '2026-10-03 15:00'),
    ('REQ202610030001', 'approved', 'approved', 'C', N'Khách đã đặt hàng INV202610040001', '2026-10-04 10:00'),
    ('REQ202610030002', NULL, 'submitted', 'C', N'Khách gửi yêu cầu', '2026-10-03 13:00'),
    ('REQ202610030002', 'submitted', 'revision_required', 'M', N'Vui lòng chọn màu chữ khác cho áo hồng', '2026-10-03 16:00'),
    ('REQ202610030002', 'revision_required', 'submitted', 'C', N'Khách sửa và gửi lại yêu cầu', '2026-10-03 20:00'),
    ('REQ202610030002', 'submitted', 'approved', 'M', N'Phí chốt 140.000 ₫', '2026-10-04 09:00'),
    ('REQ202610030002', 'approved', 'approved', 'C', N'Khách đã đặt hàng INV202610040002', '2026-10-04 11:00'),
    ('REQ202610030002', 'approved', 'printing', 'M', NULL, '2026-10-05 09:00'),
    ('REQ202610040001', NULL, 'submitted', 'C', N'Khách gửi yêu cầu', '2026-10-04 07:30'),
    ('REQ202610040001', 'submitted', 'approved', 'M', N'Phí chốt 140.000 ₫', '2026-10-04 10:00'),
    ('REQ202610040001', 'approved', 'approved', 'C', N'Khách đã đặt hàng INV202610040003', '2026-10-04 12:00'),
    ('REQ202610040001', 'approved', 'printing', 'M', NULL, '2026-10-05 08:00'),
    ('REQ202610040001', 'printing', 'completed', 'M', NULL, '2026-10-06 17:00'),
    ('REQ202610040002', NULL, 'submitted', 'C', N'Khách gửi yêu cầu', '2026-10-04 15:00'),
    ('REQ202610040002', 'submitted', 'rejected', 'M', N'Hình in có logo thương hiệu khác, shop không thể in', '2026-10-05 08:30'),
    ('REQ202610040003', NULL, 'submitted', 'C', N'Khách gửi yêu cầu', '2026-10-04 16:00'),
    ('REQ202610040003', 'submitted', 'cancelled', 'C', N'Khách hủy: Đổi ý chọn mẫu khác', '2026-10-04 18:00'),
    ('REQ202610050001', NULL, 'submitted', 'C', N'Khách gửi yêu cầu', '2026-09-15 10:00'),
    ('REQ202610050001', 'submitted', 'approved', 'M', N'Phí chốt 60.000 ₫', '2026-09-15 15:00'),
    ('REQ202610050001', 'approved', 'expired', NULL, N'Báo giá hết hạn, khách chưa đặt hàng', '2026-09-30 00:05')
) AS v(code, status_from, status_to, actor, note, created_at)
JOIN custom_requests c ON c.request_code = v.code
JOIN customer_profiles cp ON cp.customer_id = c.customer_id
WHERE NOT EXISTS (SELECT 1 FROM custom_request_histories h WHERE h.custom_request_id = c.custom_request_id);

-- ---------------------------------------------------------------- invoices of ordered requests
INSERT INTO invoices (invoice_code, invoice_channel, customer_id, couple_id, buyer_name, buyer_phone, receiver_name,
                      receiver_phone, receiver_full_address, subtotal_amount, customization_fee, discount_amount,
                      shipping_fee, grand_total, invoice_status, payment_status, shipping_status, created_at, updated_at)
SELECT v.invoice_code, 'online', c.customer_id, c.couple_id, cp.full_name, cp.phone, cp.full_name, cp.phone,
       N'12 Nguyễn Trãi, Thanh Xuân, Hà Nội', v.subtotal, c.extra_fee, 0, v.shipping,
       v.subtotal + c.extra_fee + v.shipping, v.invoice_status, v.payment_status, v.shipping_status, v.created_at, v.created_at
FROM (VALUES
    ('REQ202610030001', 'INV202610040001', 398000, 30000, 'pending',   'unpaid', 'pending',   '2026-10-04 10:00'),
    ('REQ202610030002', 'INV202610040002', 798000, 0,     'confirmed', 'unpaid', 'pending',   '2026-10-04 11:00'),
    ('REQ202610040001', 'INV202610040003', 398000, 30000, 'completed', 'paid',   'delivered', '2026-10-04 12:00')
) AS v(code, invoice_code, subtotal, shipping, invoice_status, payment_status, shipping_status, created_at)
JOIN custom_requests c ON c.request_code = v.code
JOIN customer_profiles cp ON cp.customer_id = c.customer_id
WHERE NOT EXISTS (SELECT 1 FROM invoices i WHERE i.invoice_code = v.invoice_code);

UPDATE c SET c.invoice_id = i.invoice_id
FROM custom_requests c
JOIN (VALUES ('REQ202610030001', 'INV202610040001'), ('REQ202610030002', 'INV202610040002'),
             ('REQ202610040001', 'INV202610040003')) AS v(code, invoice_code) ON v.code = c.request_code
JOIN invoices i ON i.invoice_code = v.invoice_code
WHERE c.invoice_id IS NULL;

DECLARE @newLines TABLE (invoice_id INT, variant_id INT, quantity INT);

INSERT INTO invoice_details (invoice_id, variant_id, custom_request_id, custom_request_item_id, product_name_snapshot,
                             sku_snapshot, option_snapshot, quantity, unit_price, line_total)
OUTPUT inserted.invoice_id, inserted.variant_id, inserted.quantity INTO @newLines
SELECT i.invoice_id, it.variant_id, c.custom_request_id, it.item_id, N'Áo custom - ' + p.product_name, pv.sku,
       LEFT(CONCAT(c.request_code, ' #', it.display_order, ' ', it.wearer_label, ' | Size ', pv.size, ' | Màu ', pv.color,
                   ' | ', CASE it.custom_type WHEN 'print' THEN N'In' ELSE N'Thêu' END,
                   ' | Chữ: "', it.text_content, '"'), 255),
       1, COALESCE(pv.price_override, p.price_base), COALESCE(pv.price_override, p.price_base)
FROM custom_requests c
JOIN invoices i ON i.invoice_id = c.invoice_id
JOIN custom_request_items it ON it.custom_request_id = c.custom_request_id
JOIN product_variants pv ON pv.variant_id = it.variant_id
JOIN products p ON p.product_id = c.product_id
WHERE c.request_code IN ('REQ202610030001', 'REQ202610030002', 'REQ202610040001')
  AND NOT EXISTS (SELECT 1 FROM invoice_details d WHERE d.custom_request_item_id = it.item_id);

-- Confirmed (and later) invoices have taken their shirts from the stock, as the backend does on confirmation: one
-- online_sale movement per invoice and SKU. Only lines inserted by this run are counted (no double deduction).
DECLARE @sold TABLE (invoice_id INT, variant_id INT, quantity INT);
INSERT INTO @sold (invoice_id, variant_id, quantity)
SELECT l.invoice_id, l.variant_id, SUM(l.quantity)
FROM @newLines l
JOIN invoices i ON i.invoice_id = l.invoice_id
WHERE i.invoice_status IN ('confirmed', 'processing', 'shipping', 'completed')
GROUP BY l.invoice_id, l.variant_id;

INSERT INTO stock_movements (variant_id, change_qty, qty_after, type, reason, invoice_id, created_by_account_id)
SELECT s.variant_id, -s.quantity,
       inv.stock_quantity - SUM(s.quantity) OVER (PARTITION BY s.variant_id ORDER BY s.invoice_id ROWS UNBOUNDED PRECEDING),
       'online_sale', N'Đơn demo đã xác nhận', s.invoice_id, @adminAccount
FROM @sold s
JOIN inventories inv ON inv.variant_id = s.variant_id;

UPDATE inv SET inv.stock_quantity = inv.stock_quantity - n.quantity, inv.updated_at = GETDATE()
FROM inventories inv
JOIN (SELECT variant_id, SUM(quantity) AS quantity FROM @sold GROUP BY variant_id) n ON n.variant_id = inv.variant_id;

INSERT INTO payment_transactions (invoice_id, payment_method, amount, status, paid_at, created_at)
SELECT i.invoice_id, 'cod', i.grand_total, CASE i.payment_status WHEN 'paid' THEN 'success' ELSE 'pending' END,
       CASE i.payment_status WHEN 'paid' THEN '2026-10-06 17:00' END, i.created_at
FROM invoices i
WHERE i.invoice_code IN ('INV202610040001', 'INV202610040002', 'INV202610040003')
  AND NOT EXISTS (SELECT 1 FROM payment_transactions t WHERE t.invoice_id = i.invoice_id);

INSERT INTO invoice_histories (invoice_id, status_from, status_to, updated_by_account_id, note, created_at)
SELECT i.invoice_id, v.status_from, v.status_to, CASE WHEN v.by_admin = 1 THEN @adminAccount END, v.note, v.created_at
FROM (VALUES
    ('INV202610040001', NULL, 'pending', 0, N'Tạo từ yêu cầu custom REQ202610030001', '2026-10-04 10:00'),
    ('INV202610040002', NULL, 'pending', 0, N'Tạo từ yêu cầu custom REQ202610030002', '2026-10-04 11:00'),
    ('INV202610040002', 'pending', 'confirmed', 1, N'Đã xác nhận với khách', '2026-10-04 15:00'),
    ('INV202610040003', NULL, 'pending', 0, N'Tạo từ yêu cầu custom REQ202610040001', '2026-10-04 12:00'),
    ('INV202610040003', 'pending', 'confirmed', 1, NULL, '2026-10-04 13:00'),
    ('INV202610040003', 'confirmed', 'processing', 1, NULL, '2026-10-05 08:00'),
    ('INV202610040003', 'processing', 'shipping', 1, NULL, '2026-10-06 08:00'),
    ('INV202610040003', 'shipping', 'completed', 1, NULL, '2026-10-06 17:00')
) AS v(invoice_code, status_from, status_to, by_admin, note, created_at)
JOIN invoices i ON i.invoice_code = v.invoice_code
WHERE NOT EXISTS (SELECT 1 FROM invoice_histories h WHERE h.invoice_id = i.invoice_id);

COMMIT TRANSACTION;
PRINT N'Custom demo data ready.';
GO
