-- =====================================================================
-- LoveTee migration 026 - single / pair collections and product sale prices
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 025 (structure v25)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v26
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   products.allow_pair / pair_price (kept from migration 020, unused since 023) come back with a clear meaning:
--     allow_pair = the product is also sold as a pair (2 shirts of this product, each with its own size and colour);
--     pair_price = sale price of one pair of two shirts at the shared price (NULL = no pair discount: a pair costs
--                  the original price of its two shirts). It must stay under 2 x price_base.
--   products.sale_price          : sale price of one shirt bought on its own (NULL = no discount), under price_base;
--   products.sale_starts_at / sale_ends_at           : optional window of sale_price (NULL = no limit);
--   products.pair_sale_starts_at / pair_sale_ends_at : optional window of pair_price (NULL = no limit);
--   invoice_details.original_unit_price : original price of one unit when it was sold (NULL = sold without discount).
-- The values left by the retired "Mua cặp" feature are reset (allow_pair = 0, pair_price = NULL): no product shows up
-- in the pair collection until an admin opens it again. cart_items.pair_group_id / invoice_details.pair_group_id are
-- used again for the two lines of a pair. Nothing else is deleted.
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
IF OBJECT_ID('dbo.invoices') IS NULL OR COL_LENGTH('dbo.invoices', 'shipping_source') IS NULL
   OR COL_LENGTH('dbo.products', 'allow_pair') IS NULL OR COL_LENGTH('dbo.products', 'pair_price') IS NULL
   OR COL_LENGTH('dbo.cart_items', 'pair_group_id') IS NULL OR COL_LENGTH('dbo.invoice_details', 'pair_group_id') IS NULL
BEGIN
    RAISERROR(N'Migration 026 dừng, chưa thay đổi gì: database chưa đủ các migration trước. Hãy chạy đến migrations/025_shipping_distance.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] products: sale price of a single shirt and the windows';
IF COL_LENGTH('dbo.products', 'sale_price') IS NULL
    ALTER TABLE dbo.products ADD sale_price DECIMAL(15,2) NULL;
GO
IF COL_LENGTH('dbo.products', 'sale_starts_at') IS NULL
    ALTER TABLE dbo.products ADD sale_starts_at DATETIME2(0) NULL;
GO
IF COL_LENGTH('dbo.products', 'sale_ends_at') IS NULL
    ALTER TABLE dbo.products ADD sale_ends_at DATETIME2(0) NULL;
GO
IF COL_LENGTH('dbo.products', 'pair_sale_starts_at') IS NULL
    ALTER TABLE dbo.products ADD pair_sale_starts_at DATETIME2(0) NULL;
GO
IF COL_LENGTH('dbo.products', 'pair_sale_ends_at') IS NULL
    ALTER TABLE dbo.products ADD pair_sale_ends_at DATETIME2(0) NULL;
GO

PRINT N'[2] products: reset the values of the retired "Mua cặp" feature (once, before the new checks)';
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_products_sale_price')
    UPDATE dbo.products SET allow_pair = 0, pair_price = NULL WHERE allow_pair = 1 OR pair_price IS NOT NULL;
GO

PRINT N'[3] products: checks of the prices and windows';
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_products_pair_price')
   AND NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_products_pair_price'
                   AND definition LIKE '%price_base%')
    ALTER TABLE dbo.products DROP CONSTRAINT CK_products_pair_price;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_products_pair_price')
    ALTER TABLE dbo.products ADD CONSTRAINT CK_products_pair_price
        CHECK (pair_price IS NULL OR (pair_price > 0 AND pair_price < 2 * price_base));
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_products_sale_price')
    ALTER TABLE dbo.products ADD CONSTRAINT CK_products_sale_price
        CHECK (sale_price IS NULL OR (sale_price > 0 AND sale_price < price_base));
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_products_sale_window')
    ALTER TABLE dbo.products ADD CONSTRAINT CK_products_sale_window
        CHECK (sale_starts_at IS NULL OR sale_ends_at IS NULL OR sale_starts_at < sale_ends_at);
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_products_pair_sale_window')
    ALTER TABLE dbo.products ADD CONSTRAINT CK_products_pair_sale_window
        CHECK (pair_sale_starts_at IS NULL OR pair_sale_ends_at IS NULL OR pair_sale_starts_at < pair_sale_ends_at);
GO

PRINT N'[4] invoice_details: original price of a unit sold at a discount';
IF COL_LENGTH('dbo.invoice_details', 'original_unit_price') IS NULL
    ALTER TABLE dbo.invoice_details ADD original_unit_price DECIMAL(15,2) NULL;
GO

SET NOEXEC OFF;
GO
IF COL_LENGTH('dbo.products', 'sale_price') IS NULL
   OR COL_LENGTH('dbo.products', 'pair_sale_ends_at') IS NULL
   OR COL_LENGTH('dbo.invoice_details', 'original_unit_price') IS NULL
   OR NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_products_sale_price')
    PRINT N'Migration 026 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 026 finished.';
GO
