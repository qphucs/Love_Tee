-- =====================================================================
-- LoveTee migration 009 - Simple custom form ("Gửi ý tưởng áo custom")
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 008 (structure v8)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v9
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. custom_samples: "Mẫu khách đã làm" shown on the custom page (admin adds / hides them, no delete)
--   2. custom_inquiries (LTC000001): the customer's idea (quick choices, description, note, phone + Zalo,
--      optional sample snapshot), status pending -> accepted | cancelled (with a reason), processed by an admin.
--      client_token: the same form sent twice creates one inquiry (unique per customer).
--   3. custom_inquiry_images: reference images; the files are private (not under /uploads/**)
--   4. notifications: types custom_inquiry_submitted / custom_inquiry_accepted / custom_inquiry_cancelled,
--      ref type custom_inquiry
-- The former custom flow (custom_requests, items, histories, fee rules) is kept untouched for the old data.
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
IF COL_LENGTH('dbo.customer_profiles', 'wallet_balance') IS NULL OR OBJECT_ID('dbo.wallet_transactions') IS NULL
BEGIN
    RAISERROR(N'Migration 009 dừng, chưa thay đổi gì: database chưa ở cấu trúc v8. Hãy chạy migrations/008_wallet.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

-- ---------------------------------------------------------------------
-- 1. custom_samples
-- ---------------------------------------------------------------------
PRINT N'[1] custom_samples';
IF OBJECT_ID('dbo.custom_samples') IS NULL
BEGIN
    CREATE TABLE dbo.custom_samples (
        sample_id INT IDENTITY(1,1) CONSTRAINT PK_custom_samples PRIMARY KEY,
        title NVARCHAR(150) NOT NULL,
        image_url NVARCHAR(500) NOT NULL,
        display_order INT NOT NULL CONSTRAINT DF_custom_samples_display_order DEFAULT 0,
        is_active BIT NOT NULL CONSTRAINT DF_custom_samples_is_active DEFAULT 1,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_custom_samples_created_at DEFAULT SYSDATETIME(),
        updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_custom_samples_updated_at DEFAULT SYSDATETIME(),
        CONSTRAINT CK_custom_samples_display_order CHECK (display_order >= 0)
    );
END
GO

-- ---------------------------------------------------------------------
-- 2. custom_inquiries
-- ---------------------------------------------------------------------
PRINT N'[2] custom_inquiries';
IF OBJECT_ID('dbo.custom_inquiries') IS NULL
BEGIN
    CREATE TABLE dbo.custom_inquiries (
        inquiry_id INT IDENTITY(1,1) CONSTRAINT PK_custom_inquiries PRIMARY KEY,
        inquiry_code AS ('LTC' + RIGHT('000000' + CAST(inquiry_id AS VARCHAR(10)), 6)) PERSISTED,
        customer_id INT NOT NULL,
        status VARCHAR(20) NOT NULL CONSTRAINT DF_custom_inquiries_status DEFAULT 'pending',
        quantity_type VARCHAR(10) NOT NULL,
        group_size INT NULL,
        sizes NVARCHAR(200) NULL,
        shirt_color NVARCHAR(50) NULL,
        custom_style VARCHAR(20) NULL,
        needed_by DATE NULL,
        description NVARCHAR(2000) NOT NULL,
        note NVARCHAR(1000) NULL,
        contact_name NVARCHAR(100) NOT NULL,
        contact_phone VARCHAR(15) NOT NULL,
        zalo_phone VARCHAR(15) NULL,
        sample_id INT NULL,
        sample_title NVARCHAR(150) NULL,          -- snapshots: the sample may be edited or hidden later
        sample_image_url NVARCHAR(500) NULL,
        cancel_reason NVARCHAR(500) NULL,
        processed_by_account_id INT NULL,
        processed_at DATETIME2(0) NULL,
        client_token VARCHAR(36) NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_custom_inquiries_created_at DEFAULT SYSDATETIME(),
        updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_custom_inquiries_updated_at DEFAULT SYSDATETIME(),
        CONSTRAINT FK_custom_inquiries_customers FOREIGN KEY (customer_id) REFERENCES dbo.customer_profiles(customer_id),
        CONSTRAINT FK_custom_inquiries_samples FOREIGN KEY (sample_id) REFERENCES dbo.custom_samples(sample_id),
        CONSTRAINT FK_custom_inquiries_accounts FOREIGN KEY (processed_by_account_id) REFERENCES dbo.accounts(account_id),
        CONSTRAINT CK_custom_inquiries_status CHECK (status IN ('pending', 'accepted', 'cancelled')),
        CONSTRAINT CK_custom_inquiries_quantity CHECK (
            (quantity_type IN ('single', 'couple') AND group_size IS NULL)
            OR (quantity_type = 'group' AND group_size BETWEEN 3 AND 500)),
        CONSTRAINT CK_custom_inquiries_style CHECK (
            custom_style IS NULL OR custom_style IN ('print_text', 'print_image', 'embroidery', 'unsure')),
        CONSTRAINT CK_custom_inquiries_cancel_reason CHECK (status <> 'cancelled' OR cancel_reason IS NOT NULL),
        CONSTRAINT CK_custom_inquiries_processed CHECK (status = 'pending' OR processed_at IS NOT NULL)
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_custom_inquiries_code' AND object_id = OBJECT_ID('dbo.custom_inquiries'))
    CREATE UNIQUE INDEX UX_custom_inquiries_code ON dbo.custom_inquiries(inquiry_code);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_custom_inquiries_client_token' AND object_id = OBJECT_ID('dbo.custom_inquiries'))
    CREATE UNIQUE INDEX UX_custom_inquiries_client_token ON dbo.custom_inquiries(customer_id, client_token)
        WHERE client_token IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_custom_inquiries_customer' AND object_id = OBJECT_ID('dbo.custom_inquiries'))
    CREATE INDEX IX_custom_inquiries_customer ON dbo.custom_inquiries(customer_id, status, created_at);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_custom_inquiries_status' AND object_id = OBJECT_ID('dbo.custom_inquiries'))
    CREATE INDEX IX_custom_inquiries_status ON dbo.custom_inquiries(status, created_at);
GO

-- ---------------------------------------------------------------------
-- 3. custom_inquiry_images
-- ---------------------------------------------------------------------
PRINT N'[3] custom_inquiry_images';
IF OBJECT_ID('dbo.custom_inquiry_images') IS NULL
BEGIN
    CREATE TABLE dbo.custom_inquiry_images (
        image_id INT IDENTITY(1,1) CONSTRAINT PK_custom_inquiry_images PRIMARY KEY,
        inquiry_id INT NOT NULL,
        storage_key NVARCHAR(300) NOT NULL,       -- path inside the private upload folder
        content_type VARCHAR(50) NOT NULL,
        file_size BIGINT NOT NULL,
        display_order INT NOT NULL,
        CONSTRAINT FK_custom_inquiry_images_inquiries FOREIGN KEY (inquiry_id) REFERENCES dbo.custom_inquiries(inquiry_id),
        CONSTRAINT CK_custom_inquiry_images_order CHECK (display_order >= 1),
        CONSTRAINT CK_custom_inquiry_images_size CHECK (file_size > 0)
    );
    CREATE INDEX IX_custom_inquiry_images_inquiry ON dbo.custom_inquiry_images(inquiry_id, display_order);
END
GO

-- ---------------------------------------------------------------------
-- 4. notifications: new types and ref type
-- ---------------------------------------------------------------------
PRINT N'[4] notifications';
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_notifications_type' AND definition LIKE '%custom_inquiry_accepted%')
BEGIN
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_notifications_type')
        ALTER TABLE dbo.notifications DROP CONSTRAINT CK_notifications_type;
    ALTER TABLE dbo.notifications ADD CONSTRAINT CK_notifications_type CHECK (type IN (
        'custom_submitted', 'custom_resubmitted', 'custom_approved', 'custom_revision_required',
        'custom_rejected', 'custom_printing', 'custom_completed', 'custom_expired', 'custom_cancelled',
        'custom_inquiry_submitted', 'custom_inquiry_accepted', 'custom_inquiry_cancelled',
        'invoice_status', 'milestone_reward', 'system', 'wallet'));
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_notifications_ref_type' AND definition LIKE '%custom_inquiry%')
BEGIN
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_notifications_ref_type')
        ALTER TABLE dbo.notifications DROP CONSTRAINT CK_notifications_ref_type;
    ALTER TABLE dbo.notifications ADD CONSTRAINT CK_notifications_ref_type CHECK (
        ref_type IS NULL OR ref_type IN ('custom_request', 'custom_inquiry', 'invoice', 'customer_voucher',
                                         'wallet_topup', 'wallet_withdrawal'));
END
GO

SET NOEXEC OFF;
GO
IF OBJECT_ID('dbo.custom_inquiry_images') IS NULL
    PRINT N'Migration 009 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 009 finished.';
GO
