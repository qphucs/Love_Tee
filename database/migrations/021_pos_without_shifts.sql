-- =====================================================================
-- LoveTee migration 021 - selling at the counter without cash-desk shifts
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 020 (structure v20)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v21
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. pos_returns.shift_id becomes NULL-able: a staff member sells and takes returns as soon as they sign in, new
--      returns have no shift. invoices.shift_id is already NULL-able (new counter invoices leave it NULL).
-- Nothing is deleted: pos_shifts, its rows and the shift_id of older invoices and returns stay as they are.
-- The payment method card_pos stays in CK_payment_transactions_method so older invoices paid by card keep their
-- label; the backend refuses it for new invoices.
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
IF COL_LENGTH('dbo.products', 'allow_pair') IS NULL OR OBJECT_ID('dbo.pos_returns') IS NULL
BEGIN
    RAISERROR(N'Migration 021 dừng, chưa thay đổi gì: database chưa ở v20. Hãy chạy migrations/020_buy_as_pair.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] pos_returns.shift_id NULL';
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.pos_returns') AND name = 'shift_id' AND is_nullable = 0)
BEGIN
    BEGIN TRANSACTION;
    -- the index and the foreign key depend on the column: dropped, the column altered, both created again
    IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_pos_returns_shift' AND object_id = OBJECT_ID('dbo.pos_returns'))
        DROP INDEX IX_pos_returns_shift ON dbo.pos_returns;
    IF OBJECT_ID('dbo.FK_pos_returns_shift', 'F') IS NOT NULL
        ALTER TABLE dbo.pos_returns DROP CONSTRAINT FK_pos_returns_shift;
    ALTER TABLE dbo.pos_returns ALTER COLUMN shift_id INT NULL;
    ALTER TABLE dbo.pos_returns ADD CONSTRAINT FK_pos_returns_shift FOREIGN KEY (shift_id) REFERENCES dbo.pos_shifts(shift_id);
    CREATE INDEX IX_pos_returns_shift ON dbo.pos_returns(shift_id);
    COMMIT TRANSACTION;
END
GO

SET NOEXEC OFF;
GO
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.pos_returns') AND name = 'shift_id' AND is_nullable = 0)
    PRINT N'Migration 021 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 021 finished.';
GO
