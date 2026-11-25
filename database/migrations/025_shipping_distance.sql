-- =====================================================================
-- LoveTee migration 025 - shipping distance measured by a map API
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 024 (structure v24)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v25
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   invoices.shipping_distance_m : driving distance from the shop to the receiver (metres);
--   invoices.shipping_duration_s : driving time of that route (seconds);
--   invoices.shipping_source     : goong | osrm | estimate ("estimate" = the old province zone fallback).
-- All three are NULL for old orders and for orders created while no map service answers. The fee itself is unchanged
-- in shape (shipping_fee stays NOT NULL); nothing is deleted and no existing row is rewritten.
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
IF OBJECT_ID('dbo.invoices') IS NULL OR COL_LENGTH('dbo.invoices', 'confirm_reminded_at') IS NULL
BEGIN
    RAISERROR(N'Migration 025 dừng, chưa thay đổi gì: database chưa đủ các migration trước. Hãy chạy đến migrations/024_admin_confirms_online_orders.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] invoices: distance, duration and source of the shipping route';
IF COL_LENGTH('dbo.invoices', 'shipping_distance_m') IS NULL
    ALTER TABLE dbo.invoices ADD shipping_distance_m INT NULL;
GO
IF COL_LENGTH('dbo.invoices', 'shipping_duration_s') IS NULL
    ALTER TABLE dbo.invoices ADD shipping_duration_s INT NULL;
GO
IF COL_LENGTH('dbo.invoices', 'shipping_source') IS NULL
    ALTER TABLE dbo.invoices ADD shipping_source VARCHAR(20) NULL;
GO

SET NOEXEC OFF;
GO
IF COL_LENGTH('dbo.invoices', 'shipping_distance_m') IS NULL
   OR COL_LENGTH('dbo.invoices', 'shipping_duration_s') IS NULL
   OR COL_LENGTH('dbo.invoices', 'shipping_source') IS NULL
    PRINT N'Migration 025 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 025 finished.';
GO
