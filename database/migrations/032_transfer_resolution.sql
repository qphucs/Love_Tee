-- =====================================================================
-- LoveTee migration 032 - xử lý chuyển khoản lạc (tiền về muộn, chuyển 2 lần, không khớp lệnh nào)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 031
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- payment_webhook_events:
--   invoice_id            : đơn online mà nội dung chuyển khoản nhắc tới (để gợi ý khách khi xử lý)
--   resolution            : cách admin xử lý giao dịch cần xử lý
--                           wallet = cộng vào ví khách, bank = đã chuyển trả về ngân hàng (có mã GD), note = chỉ ghi nhận
--   resolved_customer_id, resolution_reference, resolution_note, resolved_by_account_id, resolved_at
--   UX_payment_webhook_events_resolution_reference: một mã GD trả lại chỉ dùng một lần.
-- Không đổi dữ liệu cũ.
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
IF OBJECT_ID('dbo.payment_webhook_events', 'U') IS NULL
BEGIN
    RAISERROR(N'Migration 032 dừng, chưa thay đổi gì: thiếu bảng payment_webhook_events. Hãy chạy các migration trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] payment_webhook_events: invoice + resolution columns';
IF COL_LENGTH('dbo.payment_webhook_events', 'invoice_id') IS NULL
    ALTER TABLE dbo.payment_webhook_events ADD invoice_id INT NULL;
IF COL_LENGTH('dbo.payment_webhook_events', 'resolution') IS NULL
    ALTER TABLE dbo.payment_webhook_events ADD resolution VARCHAR(20) NULL;
IF COL_LENGTH('dbo.payment_webhook_events', 'resolved_customer_id') IS NULL
    ALTER TABLE dbo.payment_webhook_events ADD resolved_customer_id INT NULL;
IF COL_LENGTH('dbo.payment_webhook_events', 'resolution_reference') IS NULL
    ALTER TABLE dbo.payment_webhook_events ADD resolution_reference VARCHAR(100) NULL;
IF COL_LENGTH('dbo.payment_webhook_events', 'resolution_note') IS NULL
    ALTER TABLE dbo.payment_webhook_events ADD resolution_note NVARCHAR(255) NULL;
IF COL_LENGTH('dbo.payment_webhook_events', 'resolved_by_account_id') IS NULL
    ALTER TABLE dbo.payment_webhook_events ADD resolved_by_account_id INT NULL;
IF COL_LENGTH('dbo.payment_webhook_events', 'resolved_at') IS NULL
    ALTER TABLE dbo.payment_webhook_events ADD resolved_at DATETIME2(0) NULL;
GO

PRINT N'[2] constraints and indexes';
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_payment_webhook_events_resolution')
    ALTER TABLE dbo.payment_webhook_events ADD CONSTRAINT CK_payment_webhook_events_resolution
        CHECK (resolution IS NULL OR resolution IN ('wallet', 'bank', 'note'));
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_payment_webhook_events_resolved_customer')
    ALTER TABLE dbo.payment_webhook_events ADD CONSTRAINT FK_payment_webhook_events_resolved_customer
        FOREIGN KEY (resolved_customer_id) REFERENCES dbo.customer_profiles(customer_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_payment_webhook_events_resolution_reference')
    CREATE UNIQUE INDEX UX_payment_webhook_events_resolution_reference
        ON dbo.payment_webhook_events(resolution_reference) WHERE resolution_reference IS NOT NULL;
GO

SET NOEXEC OFF;
PRINT N'Migration 032 xong.';
GO
