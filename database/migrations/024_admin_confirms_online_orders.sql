-- =====================================================================
-- LoveTee migration 024 - online orders: confirmed by the admin, no "processing" step, reminder after 24 hours
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 023 (structure v22)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v24
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. Online orders in 'processing' become 'confirmed' (their stock was taken when they were confirmed). The value stays
--      allowed by CK_invoices_status for older data; the application no longer moves an order to it.
--   2. invoices.confirm_reminded_at: when the admins were reminded that an online order still waits for confirmation
--      (one reminder per order). NULL = not reminded.
-- Nothing is deleted.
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
IF OBJECT_ID('dbo.invoices') IS NULL OR COL_LENGTH('dbo.invoices', 'payment_expires_at') IS NULL
BEGIN
    RAISERROR(N'Migration 024 dừng, chưa thay đổi gì: database chưa đủ các migration trước. Hãy chạy đến migrations/023_single_items_only.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] invoices: processing -> confirmed';
UPDATE dbo.invoices SET invoice_status = 'confirmed', updated_at = SYSDATETIME()
WHERE invoice_status = 'processing';
GO

PRINT N'[2] invoices: confirm_reminded_at';
IF COL_LENGTH('dbo.invoices', 'confirm_reminded_at') IS NULL
    ALTER TABLE dbo.invoices ADD confirm_reminded_at DATETIME2(0) NULL;
GO

SET NOEXEC OFF;
GO
IF COL_LENGTH('dbo.invoices', 'confirm_reminded_at') IS NULL OR EXISTS (SELECT 1 FROM dbo.invoices WHERE invoice_status = 'processing')
    PRINT N'Migration 024 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 024 finished.';
GO
