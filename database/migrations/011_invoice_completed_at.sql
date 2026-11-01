    -- =====================================================================
    -- LoveTee migration 011 - Revenue dated by completion (invoices.completed_at)
    -- Target : CouplesClothingDB_Reviewed after migrations 001 to 010 (structure v10)
    -- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v11
    --
    -- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
    --
    -- What it does:
    --   1. invoices.completed_at: when the invoice became completed (online: the "completed" status change; POS: the sale).
    --      The admin dashboard counts revenue in the period of this date, not of the order date: an order placed on the
    --      27th and delivered on the 30th is revenue of the 30th.
    --   2. Fills it for the invoices already completed or refunded: the time of their "completed" status history, else
    --      (POS invoices and old rows without history) their creation time.
    --   3. Index IX_invoices_completed for the dashboard periods.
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
    IF OBJECT_ID('dbo.product_sizes') IS NULL OR OBJECT_ID('dbo.invoices') IS NULL
    BEGIN
        RAISERROR(N'Migration 011 dừng, chưa thay đổi gì: database chưa ở cấu trúc v10. Hãy chạy migrations/010_size_color_catalog.sql trước.', 16, 1);
        SET NOEXEC ON;
    END
    GO

    PRINT N'[1] invoices.completed_at';
    IF COL_LENGTH('dbo.invoices', 'completed_at') IS NULL
        ALTER TABLE invoices ADD completed_at DATETIME2 NULL;
    GO

    PRINT N'[2] completed_at of the invoices already completed or refunded';
    UPDATE i
    SET completed_at = COALESCE(
            (SELECT MAX(h.created_at) FROM invoice_histories h
            WHERE h.invoice_id = i.invoice_id AND h.status_to = 'completed'),
            i.created_at)
    FROM invoices i
    WHERE i.completed_at IS NULL AND i.invoice_status IN ('completed', 'refunded');
    GO

    PRINT N'[3] index';
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_invoices_completed' AND object_id = OBJECT_ID('dbo.invoices'))
        CREATE INDEX IX_invoices_completed ON invoices(completed_at);
    GO

    SET NOEXEC OFF;
    PRINT N'Migration 011 finished.';
    GO
