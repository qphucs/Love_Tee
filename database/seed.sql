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

-- Seed Stores
INSERT INTO stores (store_name, store_code, address, is_warehouse, is_active) VALUES 
(N'Kho chính', 'KHO-01', N'123 CMT8, Q10, HCM', 1, 1);

-- Seed Inventories
INSERT INTO store_inventories (store_id, variant_id, stock_quantity) VALUES 
(1, 1, 100),
(1, 2, 50),
(1, 3, 200),
(1, 4, 150);
