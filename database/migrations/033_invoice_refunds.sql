-- =====================================================================
-- LoveTee migration 033 - phiếu hoàn tiền của đơn (invoice_refunds)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 032
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- invoice_refunds: mỗi lần trả tiền lại cho khách của một đơn (huỷ đơn đã trả trước, hoàn tiền đơn đã giao).
--   refund_code  : LTHT + 6 số (computed PERSISTED)
--   method       : wallet (vào Ví LoveTee, xong ngay) | bank_transfer (shop chuyển tay về tài khoản đã xác minh của khách)
--   status       : pending (chờ shop chuyển khoản) | completed
--   bank_*       : bản chụp tài khoản nhận lúc tạo phiếu
--   transfer_reference: mã GD ngân hàng khi chuyển xong, mỗi mã dùng một lần (UX_invoice_refunds_reference)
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
IF OBJECT_ID('dbo.invoices', 'U') IS NULL OR OBJECT_ID('dbo.customer_bank_accounts', 'U') IS NULL
BEGIN
    RAISERROR(N'Migration 033 dừng, chưa thay đổi gì: thiếu bảng invoices / customer_bank_accounts. Hãy chạy các migration trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] invoice_refunds';
IF OBJECT_ID('dbo.invoice_refunds', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.invoice_refunds (
        refund_id              INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_invoice_refunds PRIMARY KEY,
        refund_code            AS ('LTHT' + RIGHT('000000' + CAST(refund_id AS VARCHAR(10)), 6)) PERSISTED,
        invoice_id             INT NOT NULL CONSTRAINT FK_invoice_refunds_invoice REFERENCES dbo.invoices(invoice_id),
        customer_id            INT NULL CONSTRAINT FK_invoice_refunds_customer REFERENCES dbo.customer_profiles(customer_id),
        amount                 DECIMAL(15,2) NOT NULL,
        method                 VARCHAR(20) NOT NULL,
        status                 VARCHAR(20) NOT NULL,
        reason                 NVARCHAR(255) NULL,
        bank_account_id        INT NULL CONSTRAINT FK_invoice_refunds_bank_account REFERENCES dbo.customer_bank_accounts(bank_account_id),
        bank_code              VARCHAR(20) NULL,
        bank_name              NVARCHAR(100) NULL,
        account_number         VARCHAR(30) NULL,
        account_holder         NVARCHAR(100) NULL,
        transfer_reference     VARCHAR(100) NULL,
        created_by_account_id  INT NULL,
        created_at             DATETIME2(0) NOT NULL,
        processed_by_account_id INT NULL,
        completed_at           DATETIME2(0) NULL,
        CONSTRAINT CK_invoice_refunds_amount CHECK (amount > 0),
        CONSTRAINT CK_invoice_refunds_method CHECK (method IN ('wallet', 'bank_transfer')),
        CONSTRAINT CK_invoice_refunds_status CHECK (status IN ('pending', 'completed')),
        CONSTRAINT CK_invoice_refunds_bank CHECK (method <> 'bank_transfer' OR account_number IS NOT NULL),
        CONSTRAINT CK_invoice_refunds_completed CHECK (status <> 'completed' OR completed_at IS NOT NULL)
    );
    CREATE INDEX IX_invoice_refunds_invoice ON dbo.invoice_refunds(invoice_id);
    CREATE INDEX IX_invoice_refunds_status ON dbo.invoice_refunds(status, created_at);
    CREATE UNIQUE INDEX UX_invoice_refunds_reference ON dbo.invoice_refunds(transfer_reference) WHERE transfer_reference IS NOT NULL;
END
GO

SET NOEXEC OFF;
PRINT N'Migration 033 xong.';
GO
