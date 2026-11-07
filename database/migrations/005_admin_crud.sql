-- =====================================================================
-- LoveTee migration 005 - admin CRUD: generated codes, category images, stock documents
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 004
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v5
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
-- The system uses soft delete only: nothing here drops data.
--
-- What it does:
--   1. categories: image_url, created_at, updated_at, category_code (DM0001, computed from category_id)
--   2. products: product_code (SP000001, computed from product_id)
--   3. stores: created_at, updated_at; at most one ACTIVE warehouse (UX_stores_active_warehouse)
--   4. stock_documents: stock receipts / stocktake adjustments / disposals (PN / PK / PH + 6 digits)
--   5. stock_movements: document_id, new types 'dispose' (xuất huỷ) and 'discontinue' (ngừng kinh doanh)
--   6. milestones: milestone_code (CM001, computed from milestone_id)
-- Generated codes are PERSISTED computed columns: they cannot be typed or changed, and never reused.
-- =====================================================================

USE CouplesClothingDB_Reviewed;
GO
-- Filtered indexes and indexed computed columns need these options (sqlcmd: always pass -I).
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

-- ---------------------------------------------------------------------
-- 1. categories
-- ---------------------------------------------------------------------
PRINT N'[1] categories: image_url, created_at, updated_at, category_code';
IF COL_LENGTH('dbo.categories', 'image_url') IS NULL
BEGIN
    -- NULL for the existing rows; the backend requires an image for every new category
    ALTER TABLE dbo.categories ADD image_url VARCHAR(500) NULL;
    PRINT N'    image_url added';
END
IF COL_LENGTH('dbo.categories', 'created_at') IS NULL
BEGIN
    ALTER TABLE dbo.categories ADD created_at DATETIME2 NOT NULL
        CONSTRAINT DF_categories_created_at DEFAULT GETDATE();
    PRINT N'    created_at added';
END
IF COL_LENGTH('dbo.categories', 'updated_at') IS NULL
BEGIN
    ALTER TABLE dbo.categories ADD updated_at DATETIME2 NOT NULL
        CONSTRAINT DF_categories_updated_at DEFAULT GETDATE();
    PRINT N'    updated_at added';
END
IF COL_LENGTH('dbo.categories', 'category_code') IS NULL
BEGIN
    ALTER TABLE dbo.categories ADD category_code
        AS ('DM' + RIGHT('0000' + CAST(category_id AS VARCHAR(10)), 4)) PERSISTED;
    PRINT N'    category_code added';
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_categories_category_code' AND object_id = OBJECT_ID('dbo.categories'))
BEGIN
    CREATE UNIQUE INDEX UX_categories_category_code ON dbo.categories(category_code);
    PRINT N'    UX_categories_category_code created';
END
GO

-- ---------------------------------------------------------------------
-- 2. products
-- ---------------------------------------------------------------------
PRINT N'[2] products: product_code';
IF COL_LENGTH('dbo.products', 'product_code') IS NULL
BEGIN
    ALTER TABLE dbo.products ADD product_code
        AS ('SP' + RIGHT('000000' + CAST(product_id AS VARCHAR(10)), 6)) PERSISTED;
    PRINT N'    product_code added';
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_products_product_code' AND object_id = OBJECT_ID('dbo.products'))
BEGIN
    CREATE UNIQUE INDEX UX_products_product_code ON dbo.products(product_code);
    PRINT N'    UX_products_product_code created';
END
GO

-- ---------------------------------------------------------------------
-- 3. stores
-- ---------------------------------------------------------------------
PRINT N'[3] stores: created_at, updated_at, one active warehouse';
IF COL_LENGTH('dbo.stores', 'created_at') IS NULL
BEGIN
    ALTER TABLE dbo.stores ADD created_at DATETIME2 NOT NULL
        CONSTRAINT DF_stores_created_at DEFAULT GETDATE();
    PRINT N'    created_at added';
END
IF COL_LENGTH('dbo.stores', 'updated_at') IS NULL
BEGIN
    ALTER TABLE dbo.stores ADD updated_at DATETIME2 NOT NULL
        CONSTRAINT DF_stores_updated_at DEFAULT GETDATE();
    PRINT N'    updated_at added';
END
GO
-- The active warehouse is the stock of the online shop: exactly one must be active (the backend refuses
-- to deactivate or demote the last one; this index refuses a second one).
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_stores_active_warehouse' AND object_id = OBJECT_ID('dbo.stores'))
BEGIN
    IF (SELECT COUNT(*) FROM dbo.stores WHERE is_warehouse = 1 AND is_active = 1) > 1
        PRINT N'    WARNING: more than one active warehouse, UX_stores_active_warehouse NOT created. '
            + N'Deactivate the extra warehouse(s) and run the script again.';
    ELSE
    BEGIN
        CREATE UNIQUE INDEX UX_stores_active_warehouse ON dbo.stores(is_warehouse)
            WHERE is_warehouse = 1 AND is_active = 1;
        PRINT N'    UX_stores_active_warehouse created';
    END
END
IF NOT EXISTS (SELECT 1 FROM dbo.stores WHERE is_warehouse = 1 AND is_active = 1)
    PRINT N'    WARNING: no active warehouse, online orders cannot take stock. Create or activate one in /admin/inventory.';
GO

-- ---------------------------------------------------------------------
-- 4. stock_documents
-- ---------------------------------------------------------------------
PRINT N'[4] stock_documents';
IF OBJECT_ID('dbo.stock_documents') IS NULL
BEGIN
    CREATE TABLE dbo.stock_documents (
        document_id INT IDENTITY(1,1) PRIMARY KEY,
        -- PN = phiếu nhập, PK = phiếu kiểm kê (điều chỉnh), PH = phiếu xuất huỷ
        document_code AS (CASE document_type WHEN 'import' THEN 'PN' WHEN 'adjust' THEN 'PK' ELSE 'PH' END
            + RIGHT('000000' + CAST(document_id AS VARCHAR(10)), 6)) PERSISTED,
        document_type VARCHAR(20) NOT NULL,
        store_id INT NOT NULL,
        supplier_name NVARCHAR(150) NULL,
        note NVARCHAR(255) NULL,
        created_by_account_id INT NOT NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_stock_documents_created_at DEFAULT SYSDATETIME(),

        CONSTRAINT FK_stock_documents_stores FOREIGN KEY (store_id) REFERENCES dbo.stores(store_id),
        CONSTRAINT FK_stock_documents_accounts FOREIGN KEY (created_by_account_id) REFERENCES dbo.accounts(account_id),
        CONSTRAINT CK_stock_documents_type CHECK (document_type IN ('import', 'adjust', 'dispose'))
    );
    PRINT N'    table created';
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_stock_documents_code' AND object_id = OBJECT_ID('dbo.stock_documents'))
    CREATE UNIQUE INDEX UX_stock_documents_code ON dbo.stock_documents(document_code);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_stock_documents_store' AND object_id = OBJECT_ID('dbo.stock_documents'))
    CREATE INDEX IX_stock_documents_store ON dbo.stock_documents(store_id, created_at);
GO

-- ---------------------------------------------------------------------
-- 5. stock_movements: document_id and the types dispose / discontinue
-- ---------------------------------------------------------------------
PRINT N'[5] stock_movements: document_id, types dispose and discontinue';
IF COL_LENGTH('dbo.stock_movements', 'document_id') IS NULL
BEGIN
    ALTER TABLE dbo.stock_movements ADD document_id INT NULL
        CONSTRAINT FK_stock_movements_documents REFERENCES dbo.stock_documents(document_id);
    PRINT N'    document_id added';
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_stock_movements_document' AND object_id = OBJECT_ID('dbo.stock_movements'))
    CREATE INDEX IX_stock_movements_document ON dbo.stock_movements(document_id) WHERE document_id IS NOT NULL;
GO
-- new values only widen the check: existing rows always pass
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM sys.check_constraints
           WHERE name = 'CK_stock_movements_type' AND parent_object_id = OBJECT_ID('dbo.stock_movements')
             AND definition NOT LIKE '%discontinue%')
BEGIN
    ALTER TABLE dbo.stock_movements DROP CONSTRAINT CK_stock_movements_type;
    PRINT N'    old CK_stock_movements_type dropped';
END
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE name = 'CK_stock_movements_type' AND parent_object_id = OBJECT_ID('dbo.stock_movements'))
BEGIN
    ALTER TABLE dbo.stock_movements ADD CONSTRAINT CK_stock_movements_type CHECK (
        type IN ('import', 'adjust', 'dispose', 'discontinue', 'pos_sale', 'online_sale', 'cancel_restore'));
    PRINT N'    CK_stock_movements_type: import, adjust, dispose, discontinue, pos_sale, online_sale, cancel_restore';
END
ELSE
    PRINT N'    already up to date';
COMMIT TRANSACTION;
GO

-- ---------------------------------------------------------------------
-- 6. milestones
-- ---------------------------------------------------------------------
PRINT N'[6] milestones: milestone_code';
IF COL_LENGTH('dbo.milestones', 'milestone_code') IS NULL
BEGIN
    ALTER TABLE dbo.milestones ADD milestone_code
        AS ('CM' + RIGHT('000' + CAST(milestone_id AS VARCHAR(10)), 3)) PERSISTED;
    PRINT N'    milestone_code added';
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_milestones_milestone_code' AND object_id = OBJECT_ID('dbo.milestones'))
BEGIN
    CREATE UNIQUE INDEX UX_milestones_milestone_code ON dbo.milestones(milestone_code);
    PRINT N'    UX_milestones_milestone_code created';
END
GO

PRINT N'Migration 005 done. Check the stock with database/checks/stock_invariant.sql (expected: 0 rows).';
GO
