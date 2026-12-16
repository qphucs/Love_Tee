-- =====================================================================
-- LoveTee migration 036 - khách gửi yêu cầu trả hàng đơn online
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 035
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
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

IF OBJECT_ID('dbo.return_requests', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.return_requests (
        request_id              INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_return_requests PRIMARY KEY,
        request_code            AS ('YCTH' + RIGHT('000000' + CAST(request_id AS VARCHAR(10)), 6)) PERSISTED,
        invoice_id              INT NOT NULL CONSTRAINT FK_return_requests_invoice REFERENCES dbo.invoices(invoice_id),
        customer_id             INT NOT NULL CONSTRAINT FK_return_requests_customer REFERENCES dbo.customer_profiles(customer_id),
        status                  VARCHAR(20) NOT NULL,
        reason_type             VARCHAR(20) NOT NULL,
        reason                  NVARCHAR(255) NOT NULL,
        refund_method           VARCHAR(20) NOT NULL,
        bank_account_id         INT NULL CONSTRAINT FK_return_requests_bank REFERENCES dbo.customer_bank_accounts(bank_account_id),
        reject_reason           NVARCHAR(255) NULL,
        processed_by_account_id INT NULL,
        processed_at            DATETIME2(0) NULL,
        return_id               INT NULL CONSTRAINT FK_return_requests_return REFERENCES dbo.pos_returns(return_id),
        created_at              DATETIME2(0) NOT NULL,
        CONSTRAINT CK_return_requests_status CHECK (status IN ('pending', 'approved', 'rejected', 'completed', 'cancelled')),
        CONSTRAINT CK_return_requests_reason CHECK (reason_type IN ('defective', 'wrong_item', 'change_mind')),
        CONSTRAINT CK_return_requests_method CHECK (refund_method IN ('wallet', 'bank_transfer'))
    );
    -- một đơn chỉ có một yêu cầu đang mở
    CREATE UNIQUE INDEX UX_return_requests_open ON dbo.return_requests(invoice_id) WHERE status IN ('pending', 'approved');
END
GO

IF OBJECT_ID('dbo.return_request_lines', 'U') IS NULL
    CREATE TABLE dbo.return_request_lines (
        line_id           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_return_request_lines PRIMARY KEY,
        request_id        INT NOT NULL CONSTRAINT FK_return_request_lines_request REFERENCES dbo.return_requests(request_id),
        invoice_detail_id INT NOT NULL CONSTRAINT FK_return_request_lines_detail REFERENCES dbo.invoice_details(invoice_detail_id),
        quantity          INT NOT NULL CONSTRAINT CK_return_request_lines_qty CHECK (quantity > 0)
    );
GO

IF OBJECT_ID('dbo.return_request_images', 'U') IS NULL
    CREATE TABLE dbo.return_request_images (
        image_id     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_return_request_images PRIMARY KEY,
        request_id   INT NOT NULL CONSTRAINT FK_return_request_images_request REFERENCES dbo.return_requests(request_id),
        storage_key  VARCHAR(255) NOT NULL,
        content_type VARCHAR(50) NOT NULL
    );
GO
PRINT N'Migration 036 xong.';
GO
