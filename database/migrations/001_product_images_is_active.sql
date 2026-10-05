-- =====================================================================
-- Migration 001: product_images.is_active
--
-- Why: the admin must be able to remove a wrong product image without
-- deleting the row (no hard delete). An image is "removed" by setting
-- is_active = 0; the shop only shows images with is_active = 1.
--
-- Safe to run more than once (checks before altering).
-- Run once on every existing database, e.g. in SSMS:
--   USE CouplesClothingDB_Reviewed;
--   then execute this file.
-- New databases created from LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql
-- already contain the column.
-- =====================================================================

IF COL_LENGTH('dbo.product_images', 'is_active') IS NULL
BEGIN
    ALTER TABLE dbo.product_images
        ADD is_active BIT NOT NULL
            CONSTRAINT DF_product_images_is_active DEFAULT 1;
END
GO
