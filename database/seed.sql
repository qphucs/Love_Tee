-- Seed Categories
INSERT INTO categories (category_name, slug, is_active) VALUES 
(N'Áo thun nam', 'ao-thun-nam', 1),
(N'Áo thun nữ', 'ao-thun-nu', 1),
(N'Áo thun cặp', 'ao-thun-cap', 1);

-- Seed Products
INSERT INTO products (category_id, product_name, slug, description, price_base, allow_customization, is_active) VALUES 
(1, N'Áo thun nam basic', 'ao-thun-nam-basic', N'Áo thun nam basic cổ tròn', 250000, 1, 1),
(2, N'Áo thun nữ croptop', 'ao-thun-nu-croptop', N'Áo thun nữ croptop', 200000, 1, 1),
(3, N'Áo thun cặp LoveTee', 'ao-thun-cap-lovetee', N'Áo thun cặp in hình LoveTee', 450000, 1, 1);

-- Seed Images
INSERT INTO product_images (product_id, image_url, is_thumbnail, display_order) VALUES 
(1, 'https://picsum.photos/400/400?1', 1, 1),
(2, 'https://picsum.photos/400/400?2', 1, 1),
(3, 'https://picsum.photos/400/400?3', 1, 1);

-- Seed Variants
INSERT INTO product_variants (product_id, sku, barcode, gender, size, color, price_override, weight_g, is_active) VALUES 
(1, 'TEE-NAM-M-BLK', '893000000001', 'male', 'M', 'black', NULL, 200, 1),
(1, 'TEE-NAM-L-BLK', '893000000002', 'male', 'L', 'black', NULL, 200, 1),
(2, 'TEE-NU-S-WHT', '893000000003', 'female', 'S', 'white', NULL, 150, 1),
(3, 'TEE-CAP-M-WHT', '893000000004', 'unisex', 'M', 'white', NULL, 300, 1);

-- Shop information (the install script already inserts the one row; this only fills it in)
UPDATE store_settings SET store_name = N'LoveTee', address = N'123 CMT8, Q10, HCM' WHERE store_settings_id = 1;

-- Seed stock: one stock receipt (PN) written in the stock ledger, as the backend does.
-- Needs an admin account (created by the backend's data.sql or by hand); skipped otherwise.
DECLARE @admin INT = (SELECT TOP 1 account_id FROM accounts WHERE role = 'admin' ORDER BY account_id);
IF @admin IS NOT NULL
BEGIN
    INSERT INTO stock_documents (document_type, supplier_name, note, created_by_account_id)
    VALUES ('import', N'Kho chính', N'Tồn đầu kỳ', @admin);
    DECLARE @receipt INT = SCOPE_IDENTITY();
    INSERT INTO inventories (variant_id, stock_quantity) VALUES (1, 100), (2, 50), (3, 200), (4, 150);
    INSERT INTO stock_movements (variant_id, change_qty, qty_after, type, reason, created_by_account_id, document_id)
    SELECT variant_id, stock_quantity, stock_quantity, 'import', N'Tồn đầu kỳ', @admin, @receipt FROM inventories
    WHERE variant_id IN (1, 2, 3, 4);
END
