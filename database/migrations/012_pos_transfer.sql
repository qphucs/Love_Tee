-- =====================================================================
-- LoveTee migration 012 - QR bank transfer at the counter (pos_transfer_requests)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 011 (structure v11)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v12
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. pos_transfer_requests: the cashier picks "Chuyển khoản", the screen shows a VietQR of the shop account with the
--      exact amount and the code LTQ000123 as transfer text. The payment provider's webhook (the same one as the
--      wallet top-ups) reports the money: the request becomes paid and the counter screen confirms it by itself.
--      A paid request is used by exactly one counter invoice (invoice_id), so one transfer never pays twice.
--   2. payment_webhook_events.pos_transfer_id: which counter request an incoming transfer matched.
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
IF COL_LENGTH('dbo.invoices', 'completed_at') IS NULL OR OBJECT_ID('dbo.payment_webhook_events') IS NULL
BEGIN
    RAISERROR(N'Migration 012 dừng, chưa thay đổi gì: database chưa ở cấu trúc v11. Hãy chạy migrations/011_invoice_completed_at.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] pos_transfer_requests';
IF OBJECT_ID('dbo.pos_transfer_requests') IS NULL
BEGIN
    CREATE TABLE pos_transfer_requests (
        transfer_id INT IDENTITY(1,1) CONSTRAINT PK_pos_transfer_requests PRIMARY KEY,
        transfer_code AS ('LTQ' + RIGHT('000000' + CAST(transfer_id AS VARCHAR(10)), 6)) PERSISTED,
        amount DECIMAL(15,2) NOT NULL,
        status VARCHAR(20) NOT NULL CONSTRAINT DF_pos_transfer_requests_status DEFAULT 'pending',
        created_by_account_id INT NOT NULL,
        provider VARCHAR(30) NULL,
        provider_transaction_id VARCHAR(100) NULL,
        received_amount DECIMAL(15,2) NULL,
        paid_at DATETIME2(0) NULL,
        invoice_id INT NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_pos_transfer_requests_created_at DEFAULT SYSDATETIME(),
        expires_at DATETIME2(0) NOT NULL,
        CONSTRAINT CK_pos_transfer_requests_amount CHECK (amount > 0),
        CONSTRAINT CK_pos_transfer_requests_status CHECK (status IN ('pending', 'paid', 'mismatch', 'used', 'expired', 'cancelled')),
        CONSTRAINT FK_pos_transfer_requests_account FOREIGN KEY (created_by_account_id) REFERENCES accounts(account_id),
        CONSTRAINT FK_pos_transfer_requests_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id)
    );
    CREATE UNIQUE INDEX UX_pos_transfer_requests_code ON pos_transfer_requests(transfer_code);
    -- one counter invoice per paid transfer
    CREATE UNIQUE INDEX UX_pos_transfer_requests_invoice ON pos_transfer_requests(invoice_id) WHERE invoice_id IS NOT NULL;
END
GO

PRINT N'[2] payment_webhook_events.pos_transfer_id';
IF COL_LENGTH('dbo.payment_webhook_events', 'pos_transfer_id') IS NULL
    ALTER TABLE payment_webhook_events ADD pos_transfer_id INT NULL
        CONSTRAINT FK_payment_webhook_events_pos_transfer FOREIGN KEY REFERENCES pos_transfer_requests(transfer_id);
GO

SET NOEXEC OFF;
PRINT N'Migration 012 finished.';
GO
