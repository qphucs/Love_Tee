-- =====================================================================
-- LoveTee migration 019 - declared quantity of a stock receipt + images per colour
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 018 (structure v18)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v19
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. stock_documents.declared_quantity: the total the receipt was opened with ("Tổng số lượng nhập"). Only what was
--      shared out to the variants enters the stock; NULL = not declared (documents written before, other types).
--   2. product_images.color_id: NULL = main image of the product, otherwise the image of one colour, shared by every size
--      of that colour. A foreign key to product_colors, which keeps its id when a colour is renamed.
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
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_products_name_key' AND object_id = OBJECT_ID('dbo.products'))
BEGIN
    RAISERROR(N'Migration 019 dừng, chưa thay đổi gì: database chưa có tên sản phẩm không trùng (v18). Hãy chạy migrations/018_product_name_unique.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

-- ---------------------------------------------------------------------
-- 1. stock_documents.declared_quantity
-- ---------------------------------------------------------------------
PRINT N'[1] stock_documents: declared_quantity';
IF COL_LENGTH('dbo.stock_documents', 'declared_quantity') IS NULL
    ALTER TABLE dbo.stock_documents ADD declared_quantity INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_stock_documents_declared_quantity')
    EXEC(N'ALTER TABLE dbo.stock_documents ADD CONSTRAINT CK_stock_documents_declared_quantity CHECK (declared_quantity IS NULL OR declared_quantity > 0)');
GO

-- ---------------------------------------------------------------------
-- 2. product_images.color_id
-- ---------------------------------------------------------------------
PRINT N'[2] product_images: color_id';
IF COL_LENGTH('dbo.product_images', 'color_id') IS NULL
    ALTER TABLE dbo.product_images ADD color_id INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_product_images_colors')
    EXEC(N'ALTER TABLE dbo.product_images ADD CONSTRAINT FK_product_images_colors FOREIGN KEY (color_id) REFERENCES dbo.product_colors(color_id)');
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_product_images_product_color' AND object_id = OBJECT_ID('dbo.product_images'))
    EXEC(N'CREATE INDEX IX_product_images_product_color ON dbo.product_images(product_id, color_id)');
GO

SET NOEXEC OFF;
GO
IF COL_LENGTH('dbo.product_images', 'color_id') IS NULL OR COL_LENGTH('dbo.stock_documents', 'declared_quantity') IS NULL
    PRINT N'Migration 019 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 019 finished.';
GO
