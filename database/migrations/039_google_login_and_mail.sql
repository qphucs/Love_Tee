-- =====================================================================
-- LoveTee migration 039 - đăng nhập Google + mail thiệp cảm ơn khi đặt hàng
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 038
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
-- - accounts.google_sub: mã cố định của tài khoản Google đã liên kết (NULL = chưa liên kết), không trùng.
-- - accounts.has_password: 0 = tài khoản tạo bằng Google, chưa đặt mật khẩu (password_hash là chuỗi ngẫu nhiên).
-- - invoices.thank_you_mail_sent_at: lúc đã gửi mail thiệp cảm ơn (NULL = chưa gửi), chống gửi trùng.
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

IF COL_LENGTH('dbo.accounts', 'google_sub') IS NULL
    ALTER TABLE dbo.accounts ADD google_sub VARCHAR(64) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_accounts_google_sub' AND object_id = OBJECT_ID('dbo.accounts'))
    CREATE UNIQUE INDEX UX_accounts_google_sub ON dbo.accounts(google_sub) WHERE google_sub IS NOT NULL;
GO

IF COL_LENGTH('dbo.accounts', 'has_password') IS NULL
    ALTER TABLE dbo.accounts ADD has_password BIT NOT NULL
        CONSTRAINT DF_accounts_has_password DEFAULT 1 WITH VALUES;
GO

IF COL_LENGTH('dbo.invoices', 'thank_you_mail_sent_at') IS NULL
    ALTER TABLE dbo.invoices ADD thank_you_mail_sent_at DATETIME2(0) NULL;
GO

PRINT N'Migration 039 xong: accounts.google_sub, accounts.has_password, invoices.thank_you_mail_sent_at';
GO
