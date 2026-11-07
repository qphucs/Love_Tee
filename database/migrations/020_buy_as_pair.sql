-- =====================================================================
-- LoveTee migration 020 - buy a product as a pair
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 019 (structure v19)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v20
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. products.allow_pair (default 0) and products.pair_price (NULL = 2 x price_base).
--   2. cart_items.pair_group_id: the two lines of one pair share it (IX_cart_items_pair_group).
--   3. invoice_details.pair_group_id: the two lines of one pair on an order ("Mua lại" puts the pair back in the cart).
-- The sets of the former stub (product_bundles, bundle_items, bundle_id) are not touched: nothing uses them any more.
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
IF COL_LENGTH('dbo.product_images', 'color_id') IS NULL
BEGIN
    RAISERROR(N'Migration 020 dừng, chưa thay đổi gì: database chưa có ảnh theo màu (v19). Hãy chạy migrations/019_stock_declared_and_color_images.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] products: allow_pair, pair_price';
IF COL_LENGTH('dbo.products', 'allow_pair') IS NULL
    ALTER TABLE dbo.products ADD allow_pair BIT NOT NULL CONSTRAINT DF_products_allow_pair DEFAULT 0;
GO
IF COL_LENGTH('dbo.products', 'pair_price') IS NULL
    ALTER TABLE dbo.products ADD pair_price DECIMAL(15,2) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_products_pair_price')
    EXEC(N'ALTER TABLE dbo.products ADD CONSTRAINT CK_products_pair_price CHECK (pair_price IS NULL OR pair_price >= 0)');
GO

PRINT N'[2] cart_items: pair_group_id';
IF COL_LENGTH('dbo.cart_items', 'pair_group_id') IS NULL
    ALTER TABLE dbo.cart_items ADD pair_group_id VARCHAR(36) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_cart_items_pair_group' AND object_id = OBJECT_ID('dbo.cart_items'))
    EXEC(N'CREATE INDEX IX_cart_items_pair_group ON dbo.cart_items(customer_id, pair_group_id) WHERE pair_group_id IS NOT NULL');
GO

PRINT N'[3] invoice_details: pair_group_id';
IF COL_LENGTH('dbo.invoice_details', 'pair_group_id') IS NULL
    ALTER TABLE dbo.invoice_details ADD pair_group_id VARCHAR(36) NULL;
GO

SET NOEXEC OFF;
GO
IF COL_LENGTH('dbo.products', 'pair_price') IS NULL OR COL_LENGTH('dbo.invoice_details', 'pair_group_id') IS NULL
    PRINT N'Migration 020 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 020 finished.';
GO
