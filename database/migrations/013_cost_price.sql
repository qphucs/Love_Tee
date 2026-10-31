-- =====================================================================
-- LoveTee migration 013 - Purchase price and cost (giá nhập, giá vốn)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 012 (structure v12)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v13
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. stock_movements.unit_cost: the purchase price of each line of a "Phiếu nhập hàng" (required from now on).
--   2. product_variants.cost_price: the cost of one unit (giá vốn), the weighted average of the purchases:
--      (stock before x cost before + quantity received x purchase price) / (stock before + quantity received).
--      A sale price below it is refused unless the admin confirms selling at a loss. NULL = never bought with a price.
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
IF OBJECT_ID('dbo.pos_transfer_requests') IS NULL
BEGIN
    RAISERROR(N'Migration 013 dừng, chưa thay đổi gì: database chưa ở cấu trúc v12. Hãy chạy migrations/012_pos_transfer.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] stock_movements.unit_cost';
IF COL_LENGTH('dbo.stock_movements', 'unit_cost') IS NULL
    ALTER TABLE stock_movements ADD unit_cost DECIMAL(15,2) NULL
        CONSTRAINT CK_stock_movements_unit_cost CHECK (unit_cost IS NULL OR unit_cost >= 0);
GO

PRINT N'[2] product_variants.cost_price';
IF COL_LENGTH('dbo.product_variants', 'cost_price') IS NULL
    ALTER TABLE product_variants ADD cost_price DECIMAL(15,2) NULL
        CONSTRAINT CK_product_variants_cost_price CHECK (cost_price IS NULL OR cost_price >= 0);
GO

SET NOEXEC OFF;
PRINT N'Migration 013 finished.';
GO
