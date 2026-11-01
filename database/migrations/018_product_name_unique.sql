-- =====================================================================
-- LoveTee migration 018 - product names are unique
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 017 (structure v17)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v18
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. dbo.fn_product_name_key: a product name without spaces around it, single spaces inside, in lower case.
--   2. products.product_name_key: that key as a PERSISTED computed column, so every insert gets it (backend, seed, by hand).
--   3. UX_products_name_key: two products cannot have the same key, discontinued or soft-deleted ones included. Refused
--      (nothing changed) when the table already holds such names: the message below says which; rename them and run again.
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
IF COL_LENGTH('dbo.invoices', 'payment_expires_at') IS NULL
BEGIN
    RAISERROR(N'Migration 018 dừng, chưa thay đổi gì: database chưa có giữ hàng chờ thanh toán (v17). Hãy chạy migrations/017_payment_hold_and_stock_guard.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

-- ---------------------------------------------------------------------
-- 1. the key of a name
-- ---------------------------------------------------------------------
PRINT N'[1] dbo.fn_product_name_key';
IF OBJECT_ID('dbo.fn_product_name_key') IS NULL
    EXEC(N'CREATE FUNCTION dbo.fn_product_name_key (@name NVARCHAR(200))
RETURNS NVARCHAR(200)
WITH SCHEMABINDING
AS
BEGIN
    DECLARE @key NVARCHAR(200) = REPLACE(REPLACE(REPLACE(REPLACE(@name, NCHAR(9), N'' ''), NCHAR(10), N'' ''), NCHAR(13), N'' ''), NCHAR(160), N'' '');
    WHILE CHARINDEX(N''  '', @key) > 0
        SET @key = REPLACE(@key, N''  '', N'' '');
    RETURN LOWER(LTRIM(RTRIM(@key)));
END');
GO

-- ---------------------------------------------------------------------
-- 2. no product may share a name: list them and stop before anything else changes
-- ---------------------------------------------------------------------
PRINT N'[2] duplicate names';
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_products_name_key' AND object_id = OBJECT_ID('dbo.products'))
   AND EXISTS (SELECT 1 FROM dbo.products GROUP BY dbo.fn_product_name_key(product_name) HAVING COUNT(*) > 1)
BEGIN
    DECLARE @list NVARCHAR(1500) = (
        SELECT STRING_AGG(CONVERT(NVARCHAR(MAX), product_code + N' ' + product_name), N'; ')
        FROM dbo.products p
        WHERE dbo.fn_product_name_key(p.product_name) IN (
            SELECT dbo.fn_product_name_key(product_name) FROM dbo.products
            GROUP BY dbo.fn_product_name_key(product_name) HAVING COUNT(*) > 1));
    RAISERROR(N'Migration 018 dừng, chưa thêm cột và index: các sản phẩm này trùng tên, hãy đổi tên rồi chạy lại: %s', 16, 1, @list);
    SET NOEXEC ON;
END
GO

-- ---------------------------------------------------------------------
-- 3. the column and its unique index
-- ---------------------------------------------------------------------
PRINT N'[3] products.product_name_key + UX_products_name_key';
IF COL_LENGTH('dbo.products', 'product_name_key') IS NULL
    EXEC(N'ALTER TABLE dbo.products ADD product_name_key AS dbo.fn_product_name_key(product_name) PERSISTED');
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_products_name_key' AND object_id = OBJECT_ID('dbo.products'))
    EXEC(N'CREATE UNIQUE INDEX UX_products_name_key ON dbo.products(product_name_key)');
GO

SET NOEXEC OFF;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_products_name_key' AND object_id = OBJECT_ID('dbo.products'))
    PRINT N'Migration 018 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 018 finished.';
GO
