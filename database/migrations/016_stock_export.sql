-- =====================================================================
-- LoveTee migration 011 - "Phiếu xuất kho" (Xuất nhập tồn)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 015 (structure v15; it only needs the v10 tables)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v16 (renumbered from 011: 011 is invoice_completed_at)
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. stock_documents: new document type 'export' ("Phiếu xuất kho", code PX + 6 digits): goods leaving the stock for a
--      reason other than a sale or damage (returned to the supplier, internal use, gift...). CK_stock_documents_type.
--   2. stock_movements: new movement type 'export' ("Xuất kho"). CK_stock_movements_type.
--   3. document_code is a computed column: it is dropped and created again with the PX prefix (the codes of the existing
--      documents do not change: PN / PK / PH).
-- The "Xuất nhập tồn" report reads the stock ledger (stock_movements) as it is: no table is added for it.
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
IF OBJECT_ID('dbo.stock_documents') IS NULL OR OBJECT_ID('dbo.stock_movements') IS NULL OR OBJECT_ID('dbo.product_sizes') IS NULL
BEGIN
    RAISERROR(N'Migration 016 dừng, chưa thay đổi gì: database chưa ở cấu trúc v10. Hãy chạy migrations/010_size_color_catalog.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

-- ---------------------------------------------------------------------
-- 1. stock_documents.document_type accepts 'export'
-- ---------------------------------------------------------------------
PRINT N'[1] stock_documents: document type export';
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_stock_documents_type' AND definition LIKE N'%''export''%')
BEGIN
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_stock_documents_type')
        ALTER TABLE dbo.stock_documents DROP CONSTRAINT CK_stock_documents_type;
    ALTER TABLE dbo.stock_documents ADD CONSTRAINT CK_stock_documents_type
        CHECK (document_type IN ('import', 'export', 'adjust', 'dispose'));
END
GO

-- ---------------------------------------------------------------------
-- 2. document_code: PX for an issue (a computed column cannot be altered: drop its index and the column, add them again)
-- ---------------------------------------------------------------------
PRINT N'[2] stock_documents: document_code with the PX prefix';
IF NOT EXISTS (SELECT 1 FROM sys.computed_columns
               WHERE object_id = OBJECT_ID('dbo.stock_documents') AND name = 'document_code' AND definition LIKE N'%PX%')
BEGIN
    IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_stock_documents_code' AND object_id = OBJECT_ID('dbo.stock_documents'))
        DROP INDEX UX_stock_documents_code ON dbo.stock_documents;
    ALTER TABLE dbo.stock_documents DROP COLUMN document_code;
    ALTER TABLE dbo.stock_documents ADD document_code AS (
        CASE document_type WHEN 'import' THEN 'PN' WHEN 'export' THEN 'PX' WHEN 'adjust' THEN 'PK' ELSE 'PH' END
        + RIGHT('000000' + CAST(document_id AS VARCHAR(10)), 6)) PERSISTED;
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_stock_documents_code' AND object_id = OBJECT_ID('dbo.stock_documents'))
    CREATE UNIQUE INDEX UX_stock_documents_code ON dbo.stock_documents(document_code);
GO

-- ---------------------------------------------------------------------
-- 3. stock_movements.type accepts 'export'
-- ---------------------------------------------------------------------
PRINT N'[3] stock_movements: movement type export';
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_stock_movements_type' AND definition LIKE N'%''export''%')
BEGIN
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_stock_movements_type')
        ALTER TABLE dbo.stock_movements DROP CONSTRAINT CK_stock_movements_type;
    ALTER TABLE dbo.stock_movements ADD CONSTRAINT CK_stock_movements_type
        CHECK (type IN ('import', 'export', 'adjust', 'dispose', 'discontinue', 'pos_sale', 'online_sale', 'cancel_restore', 'pos_return'));
END
GO

SET NOEXEC OFF;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_stock_movements_type' AND definition LIKE N'%''export''%')
    PRINT N'Migration 016 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 016 finished.';
GO
