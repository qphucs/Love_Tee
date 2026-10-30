-- =====================================================================
-- LoveTee migration 010 - Size and colour catalogue ("Size & màu sắc" in Quản lý sản phẩm)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 009 (structure v9)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v10
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. product_sizes: the sizes the admin can pick for a product (S, M, L, XL, XXL, Free + the admin's own).
--      Never deleted: is_active = 0 hides a size from the product form, existing variants keep it.
--   2. product_colors: the same for colours, with the colour code (#RRGGBB) the shop shows as a swatch.
--   3. Fills both with the usual presets and with every size / colour already used by a product variant, so nothing
--      that exists today is missing from the lists.
-- product_variants keeps storing the size and colour as text (the SKU is built from them); the lists only decide what
-- the admin can choose. A name cannot be renamed after it was created, like the SKU it ends up in.
-- =====================================================================

USE CouplesClothingDB_Reviewed;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET NUMERIC_ROUNDABORT OFF;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

PRINT N'[0] checks';
IF OBJECT_ID('dbo.custom_inquiries') IS NULL OR OBJECT_ID('dbo.product_variants') IS NULL
BEGIN
    RAISERROR(N'Migration 010 dừng, chưa thay đổi gì: database chưa ở cấu trúc v9. Hãy chạy migrations/009_custom_inquiry.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

-- ---------------------------------------------------------------------
-- 1. product_sizes
-- ---------------------------------------------------------------------
PRINT N'[1] product_sizes';
IF OBJECT_ID('dbo.product_sizes') IS NULL
BEGIN
    CREATE TABLE dbo.product_sizes (
        size_id INT IDENTITY(1,1) CONSTRAINT PK_product_sizes PRIMARY KEY,
        size_name VARCHAR(10) NOT NULL,
        display_order INT NOT NULL CONSTRAINT DF_product_sizes_display_order DEFAULT 0,
        is_active BIT NOT NULL CONSTRAINT DF_product_sizes_is_active DEFAULT 1,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_product_sizes_created_at DEFAULT SYSDATETIME(),
        updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_product_sizes_updated_at DEFAULT SYSDATETIME(),
        CONSTRAINT CK_product_sizes_name CHECK (LEN(LTRIM(RTRIM(size_name))) > 0),
        CONSTRAINT CK_product_sizes_display_order CHECK (display_order >= 0)
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_product_sizes_name' AND object_id = OBJECT_ID('dbo.product_sizes'))
    CREATE UNIQUE INDEX UX_product_sizes_name ON dbo.product_sizes(size_name);
GO

-- ---------------------------------------------------------------------
-- 2. product_colors
-- ---------------------------------------------------------------------
PRINT N'[2] product_colors';
IF OBJECT_ID('dbo.product_colors') IS NULL
BEGIN
    CREATE TABLE dbo.product_colors (
        color_id INT IDENTITY(1,1) CONSTRAINT PK_product_colors PRIMARY KEY,
        color_name NVARCHAR(50) NOT NULL,
        hex_code VARCHAR(7) NOT NULL,              -- #RRGGBB, the swatch shown in the shop
        display_order INT NOT NULL CONSTRAINT DF_product_colors_display_order DEFAULT 0,
        is_active BIT NOT NULL CONSTRAINT DF_product_colors_is_active DEFAULT 1,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_product_colors_created_at DEFAULT SYSDATETIME(),
        updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_product_colors_updated_at DEFAULT SYSDATETIME(),
        CONSTRAINT CK_product_colors_name CHECK (LEN(LTRIM(RTRIM(color_name))) > 0),
        CONSTRAINT CK_product_colors_hex CHECK (hex_code LIKE '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'),
        CONSTRAINT CK_product_colors_display_order CHECK (display_order >= 0)
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_product_colors_name' AND object_id = OBJECT_ID('dbo.product_colors'))
    CREATE UNIQUE INDEX UX_product_colors_name ON dbo.product_colors(color_name);
GO

-- ---------------------------------------------------------------------
-- 3. Presets, then every size / colour a variant already uses
-- ---------------------------------------------------------------------
PRINT N'[3] presets and the values already in use';
INSERT INTO dbo.product_sizes (size_name, display_order)
SELECT p.size_name, p.display_order
FROM (VALUES ('S', 1), ('M', 2), ('L', 3), ('XL', 4), ('XXL', 5), ('Free', 6)) AS p(size_name, display_order)
WHERE NOT EXISTS (SELECT 1 FROM dbo.product_sizes s WHERE s.size_name = p.size_name);

INSERT INTO dbo.product_colors (color_name, hex_code, display_order)
SELECT p.color_name, p.hex_code, p.display_order
FROM (VALUES (N'Trắng', '#FFFFFF', 1), (N'Đen', '#111827', 2), (N'Hồng', '#FBCFE8', 3), (N'Đỏ', '#E11D48', 4),
             (N'Xanh', '#3B82F6', 5), (N'Vàng', '#FACC15', 6)) AS p(color_name, hex_code, display_order)
WHERE NOT EXISTS (SELECT 1 FROM dbo.product_colors c WHERE c.color_name = p.color_name);

-- sizes used by variants but not in the list yet: after the presets, in alphabetical order
INSERT INTO dbo.product_sizes (size_name, display_order)
SELECT used.size_name, 100 + ROW_NUMBER() OVER (ORDER BY used.size_name)
FROM (SELECT DISTINCT LTRIM(RTRIM(size)) AS size_name FROM dbo.product_variants WHERE LTRIM(RTRIM(size)) <> '') AS used
WHERE NOT EXISTS (SELECT 1 FROM dbo.product_sizes s WHERE s.size_name = used.size_name);

-- colours used by variants but not in the list yet: a known name (or a known first word: "Hồng pastel" is pink) gets its
-- colour like the shop did before, the others a neutral grey the admin can fix
INSERT INTO dbo.product_colors (color_name, hex_code, display_order)
SELECT used.color_name,
       CASE k.first_word
           WHEN N'trắng' THEN '#FFFFFF' WHEN N'white' THEN '#FFFFFF' WHEN N'trang' THEN '#FFFFFF'
           WHEN N'đen' THEN '#111827' WHEN N'black' THEN '#111827' WHEN N'den' THEN '#111827'
           WHEN N'hồng' THEN '#FBCFE8' WHEN N'pink' THEN '#FBCFE8' WHEN N'hong' THEN '#FBCFE8'
           WHEN N'đỏ' THEN '#E11D48' WHEN N'red' THEN '#E11D48' WHEN N'do' THEN '#E11D48'
           WHEN N'xanh' THEN '#3B82F6' WHEN N'blue' THEN '#3B82F6'
           WHEN N'navy' THEN '#1E3A8A'
           WHEN N'xám' THEN '#9CA3AF' WHEN N'gray' THEN '#9CA3AF' WHEN N'grey' THEN '#9CA3AF'
           WHEN N'tím' THEN '#8B5CF6' WHEN N'purple' THEN '#8B5CF6'
           WHEN N'vàng' THEN '#FACC15' WHEN N'yellow' THEN '#FACC15'
           WHEN N'green' THEN '#22C55E'
           WHEN N'beige' THEN '#E7DCC6' WHEN N'be' THEN '#E7DCC6'
           WHEN N'nâu' THEN '#92400E' WHEN N'brown' THEN '#92400E'
           WHEN N'wood' THEN '#B07A4F'
           ELSE '#D1D5DB'
       END,
       100 + ROW_NUMBER() OVER (ORDER BY used.color_name)
FROM (SELECT DISTINCT LTRIM(RTRIM(color)) AS color_name FROM dbo.product_variants WHERE LTRIM(RTRIM(color)) <> '') AS used
CROSS APPLY (SELECT LEFT(LOWER(used.color_name), CHARINDEX(N' ', LOWER(used.color_name) + N' ') - 1) AS first_word) AS k
WHERE NOT EXISTS (SELECT 1 FROM dbo.product_colors c WHERE c.color_name = used.color_name);
GO

SET NOEXEC OFF;
GO
IF OBJECT_ID('dbo.product_colors') IS NULL OR OBJECT_ID('dbo.product_sizes') IS NULL
    PRINT N'Migration 010 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 010 finished.';
GO
