-- =====================================================================
-- LoveTee migration 002 - Custom Couple T-shirt
-- Target : existing database CouplesClothingDB_Reviewed (created by v1 script)
-- Result : same structure as Love_Tee.sql v2
--
-- Safe to run multiple times (idempotent).
-- BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   0. product_images.is_active (if missing)
--   1. New tables: custom_request_items, custom_request_histories,
--      custom_fee_rules (+ default fees), notifications
--   2. New columns on custom_requests + constraints
--   3. New status list (adds 'cancelled', 'expired')
--   4. Move old one-shirt data from custom_requests to custom_request_items
--   5. Stop if some old rows could not be moved (nothing is dropped)
--   6. Drop old per-shirt columns from custom_requests
--   7. product_id NOT NULL, notes NVARCHAR(1000)
--   8. invoice_details.custom_request_item_id
--   9. Indexes
-- =====================================================================

USE CouplesClothingDB_Reviewed;
GO
-- Filtered indexes need QUOTED_IDENTIFIER ON (default in SSMS, off in sqlcmd without -I).
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

-- ---------------------------------------------------------------------
-- 0. product_images.is_active
-- ---------------------------------------------------------------------
PRINT N'[0] product_images.is_active';
IF COL_LENGTH('dbo.product_images', 'is_active') IS NULL
    ALTER TABLE dbo.product_images ADD is_active BIT NOT NULL
        CONSTRAINT DF_product_images_is_active DEFAULT 1;
GO

-- ---------------------------------------------------------------------
-- 1. New tables
-- ---------------------------------------------------------------------
PRINT N'[1] New tables';

IF OBJECT_ID('dbo.custom_request_items', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.custom_request_items (
        item_id INT IDENTITY(1,1) PRIMARY KEY,
        custom_request_id INT NOT NULL,
        display_order TINYINT NOT NULL DEFAULT 1,
        wearer_label NVARCHAR(50) NULL,
        variant_id INT NOT NULL,
        custom_type VARCHAR(20) NOT NULL,
        placement VARCHAR(30) NOT NULL,
        text_content NVARCHAR(100) NULL,
        font_style VARCHAR(50) NULL,
        text_color VARCHAR(7) NULL,
        image_url VARCHAR(500) NULL,
        preview_url VARCHAR(500) NULL,
        estimated_item_fee DECIMAL(15,2) NOT NULL DEFAULT 0,

        CONSTRAINT FK_custom_request_items_requests
            FOREIGN KEY (custom_request_id) REFERENCES dbo.custom_requests(custom_request_id) ON DELETE CASCADE,
        CONSTRAINT FK_custom_request_items_variants
            FOREIGN KEY (variant_id) REFERENCES dbo.product_variants(variant_id),
        CONSTRAINT UQ_custom_request_items_order UNIQUE (custom_request_id, display_order),
        CONSTRAINT CK_custom_request_items_order CHECK (display_order BETWEEN 1 AND 2),
        CONSTRAINT CK_custom_request_items_type CHECK (custom_type IN ('print', 'embroidery')),
        CONSTRAINT CK_custom_request_items_placement CHECK (placement IN ('front_center', 'chest_left', 'back_center')),
        CONSTRAINT CK_custom_request_items_content CHECK (text_content IS NOT NULL OR image_url IS NOT NULL),
        CONSTRAINT CK_custom_request_items_embroidery CHECK (custom_type <> 'embroidery' OR image_url IS NULL),
        CONSTRAINT CK_custom_request_items_fee CHECK (estimated_item_fee >= 0)
    );
END

IF OBJECT_ID('dbo.custom_request_histories', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.custom_request_histories (
        history_id INT IDENTITY(1,1) PRIMARY KEY,
        custom_request_id INT NOT NULL,
        status_from VARCHAR(30) NULL,
        status_to VARCHAR(30) NOT NULL,
        changed_by_account_id INT NULL,
        note NVARCHAR(1000) NULL,
        created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

        CONSTRAINT FK_custom_request_histories_requests
            FOREIGN KEY (custom_request_id) REFERENCES dbo.custom_requests(custom_request_id) ON DELETE CASCADE,
        CONSTRAINT FK_custom_request_histories_accounts
            FOREIGN KEY (changed_by_account_id) REFERENCES dbo.accounts(account_id)
    );
END

IF OBJECT_ID('dbo.custom_fee_rules', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.custom_fee_rules (
        rule_id INT IDENTITY(1,1) PRIMARY KEY,
        rule_key VARCHAR(50) NOT NULL UNIQUE,
        rule_name NVARCHAR(100) NOT NULL,
        fee_amount DECIMAL(15,2) NOT NULL,
        is_active BIT NOT NULL DEFAULT 1,
        updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),

        CONSTRAINT CK_custom_fee_rules_key CHECK (rule_key IN (
            'print_text', 'print_image', 'print_text_image', 'embroidery_text', 'surcharge_back_center'
        )),
        CONSTRAINT CK_custom_fee_rules_fee CHECK (fee_amount >= 0)
    );
END

IF OBJECT_ID('dbo.notifications', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.notifications (
        notification_id INT IDENTITY(1,1) PRIMARY KEY,
        account_id INT NOT NULL,
        type VARCHAR(40) NOT NULL,
        title NVARCHAR(200) NOT NULL,
        content NVARCHAR(500) NULL,
        ref_type VARCHAR(30) NULL,
        ref_id INT NULL,
        is_read BIT NOT NULL DEFAULT 0,
        read_at DATETIME2 NULL,
        created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

        CONSTRAINT FK_notifications_accounts
            FOREIGN KEY (account_id) REFERENCES dbo.accounts(account_id),
        CONSTRAINT CK_notifications_type CHECK (type IN (
            'custom_submitted', 'custom_resubmitted', 'custom_approved', 'custom_revision_required',
            'custom_rejected', 'custom_printing', 'custom_completed', 'custom_expired', 'custom_cancelled',
            'invoice_status', 'milestone_reward', 'system'
        )),
        CONSTRAINT CK_notifications_ref_type CHECK (
            ref_type IS NULL OR ref_type IN ('custom_request', 'invoice', 'customer_voucher')
        )
    );
END
GO

PRINT N'[1] Default fee rules';
INSERT INTO dbo.custom_fee_rules (rule_key, rule_name, fee_amount)
SELECT v.rule_key, v.rule_name, v.fee_amount
FROM (VALUES
    ('print_text',            N'In chữ',              30000),
    ('print_image',           N'In hình',             50000),
    ('print_text_image',      N'In hình + chữ',       60000),
    ('embroidery_text',       N'Thêu chữ',            80000),
    ('surcharge_back_center', N'Phụ thu in mặt lưng', 10000)
) AS v(rule_key, rule_name, fee_amount)
WHERE NOT EXISTS (SELECT 1 FROM dbo.custom_fee_rules r WHERE r.rule_key = v.rule_key);
GO

-- ---------------------------------------------------------------------
-- 2. New columns on custom_requests
-- ---------------------------------------------------------------------
PRINT N'[2] custom_requests new columns';

IF COL_LENGTH('dbo.custom_requests', 'estimated_fee') IS NULL
    ALTER TABLE dbo.custom_requests ADD estimated_fee DECIMAL(15,2) NOT NULL
        CONSTRAINT DF_custom_requests_estimated_fee DEFAULT 0;

IF COL_LENGTH('dbo.custom_requests', 'revision_count') IS NULL
    ALTER TABLE dbo.custom_requests ADD revision_count INT NOT NULL
        CONSTRAINT DF_custom_requests_revision_count DEFAULT 0;

IF COL_LENGTH('dbo.custom_requests', 'handled_by_account_id') IS NULL
    ALTER TABLE dbo.custom_requests ADD handled_by_account_id INT NULL;

IF COL_LENGTH('dbo.custom_requests', 'approved_at') IS NULL
    ALTER TABLE dbo.custom_requests ADD approved_at DATETIME2 NULL;

IF COL_LENGTH('dbo.custom_requests', 'quote_expires_at') IS NULL
    ALTER TABLE dbo.custom_requests ADD quote_expires_at DATETIME2 NULL;

IF COL_LENGTH('dbo.custom_requests', 'invoice_id') IS NULL
    ALTER TABLE dbo.custom_requests ADD invoice_id INT NULL;
GO

PRINT N'[2] custom_requests constraints';

IF OBJECT_ID('dbo.FK_custom_requests_handled_by', 'F') IS NULL
    ALTER TABLE dbo.custom_requests ADD CONSTRAINT FK_custom_requests_handled_by
        FOREIGN KEY (handled_by_account_id) REFERENCES dbo.accounts(account_id);

IF OBJECT_ID('dbo.FK_custom_requests_invoices', 'F') IS NULL
    ALTER TABLE dbo.custom_requests ADD CONSTRAINT FK_custom_requests_invoices
        FOREIGN KEY (invoice_id) REFERENCES dbo.invoices(invoice_id);

-- old single-fee check is replaced by CK_custom_requests_fees
IF OBJECT_ID('dbo.CK_custom_requests_fee', 'C') IS NOT NULL
    ALTER TABLE dbo.custom_requests DROP CONSTRAINT CK_custom_requests_fee;

IF OBJECT_ID('dbo.CK_custom_requests_fees', 'C') IS NULL
    ALTER TABLE dbo.custom_requests ADD CONSTRAINT CK_custom_requests_fees
        CHECK (estimated_fee >= 0 AND extra_fee >= 0);

IF OBJECT_ID('dbo.CK_custom_requests_revision', 'C') IS NULL
    ALTER TABLE dbo.custom_requests ADD CONSTRAINT CK_custom_requests_revision
        CHECK (revision_count >= 0);
GO

-- ---------------------------------------------------------------------
-- 3. Status list
-- ---------------------------------------------------------------------
PRINT N'[3] custom_requests status list';

IF OBJECT_ID('dbo.CK_custom_requests_status', 'C') IS NOT NULL
    ALTER TABLE dbo.custom_requests DROP CONSTRAINT CK_custom_requests_status;

ALTER TABLE dbo.custom_requests ADD CONSTRAINT CK_custom_requests_status CHECK (status IN (
    'submitted', 'reviewing', 'revision_required', 'approved', 'rejected',
    'printing', 'completed', 'cancelled', 'expired'
));
GO
-- ---------------------------------------------------------------------
-- 4. Move old one-shirt data into custom_request_items
--    (dynamic SQL because the old columns may already be gone on re-run)
-- ---------------------------------------------------------------------
PRINT N'[4] Migrate old custom_requests rows to custom_request_items';

IF COL_LENGTH('dbo.custom_requests', 'variant_id') IS NOT NULL
BEGIN
    EXEC sp_executesql N'
        UPDATE cr
        SET cr.product_id = pv.product_id
        FROM dbo.custom_requests cr
        JOIN dbo.product_variants pv ON pv.variant_id = cr.variant_id
        WHERE cr.product_id IS NULL;

        INSERT INTO dbo.custom_request_items
            (custom_request_id, display_order, variant_id, custom_type, placement,
             text_content, font_style, image_url, estimated_item_fee)
        SELECT
            cr.custom_request_id,
            1,
            cr.variant_id,
            CASE WHEN cr.custom_type = ''embroidery'' AND NULLIF(cr.image_url, '''') IS NULL
                 THEN ''embroidery'' ELSE ''print'' END,
            CASE WHEN cr.placement IN (N''front_center'', N''chest_left'', N''back_center'')
                 THEN CAST(cr.placement AS VARCHAR(30)) ELSE ''front_center'' END,
            LEFT(NULLIF(LTRIM(RTRIM(cr.text_content)), N''''), 100),
            LEFT(cr.font_style, 50),
            LEFT(NULLIF(cr.image_url, ''''), 500),
            0
        FROM dbo.custom_requests cr
        WHERE cr.variant_id IS NOT NULL
          AND (NULLIF(LTRIM(RTRIM(cr.text_content)), N'''') IS NOT NULL
               OR NULLIF(cr.image_url, '''') IS NOT NULL)
          AND NOT EXISTS (
                SELECT 1 FROM dbo.custom_request_items i
                WHERE i.custom_request_id = cr.custom_request_id
          );

        PRINT N''    moved rows: '' + CAST(@@ROWCOUNT AS NVARCHAR(20));
    ';
END
ELSE
    PRINT N'    old columns already removed - skip';
GO

-- ---------------------------------------------------------------------
-- 5. Safety stop: old rows that could not be moved
--    Fix them by hand (add variant/content or delete), then re-run.
--    Check with:
--      SELECT * FROM dbo.custom_requests cr
--      WHERE NOT EXISTS (SELECT 1 FROM dbo.custom_request_items i
--                        WHERE i.custom_request_id = cr.custom_request_id);
-- ---------------------------------------------------------------------
PRINT N'[5] Check unmigrated rows';

IF COL_LENGTH('dbo.custom_requests', 'variant_id') IS NOT NULL
BEGIN
    DECLARE @pending INT = 0;

    EXEC sp_executesql
        N'SELECT @c = COUNT(*)
          FROM dbo.custom_requests cr
          WHERE NOT EXISTS (SELECT 1 FROM dbo.custom_request_items i
                            WHERE i.custom_request_id = cr.custom_request_id);',
        N'@c INT OUTPUT',
        @c = @pending OUTPUT;

    IF @pending > 0
    BEGIN
        RAISERROR(N'STOP: %d custom_requests rows have no variant or no content and could not be moved. Fix them, then run this script again. Old columns were NOT dropped.', 16, 1, @pending);
        SET NOEXEC ON;   -- skip all remaining batches
    END
END
GO

-- ---------------------------------------------------------------------
-- 6. Drop old per-shirt columns from custom_requests
-- ---------------------------------------------------------------------
PRINT N'[6] Drop old columns';

IF OBJECT_ID('dbo.CK_custom_requests_type', 'C') IS NOT NULL
    ALTER TABLE dbo.custom_requests DROP CONSTRAINT CK_custom_requests_type;

IF OBJECT_ID('dbo.FK_custom_requests_variants', 'F') IS NOT NULL
    ALTER TABLE dbo.custom_requests DROP CONSTRAINT FK_custom_requests_variants;

DECLARE @sql NVARCHAR(MAX) = N'';

-- default constraints have system-generated names
SELECT @sql = @sql + N'ALTER TABLE dbo.custom_requests DROP CONSTRAINT ' + QUOTENAME(dc.name) + N'; '
FROM sys.default_constraints dc
JOIN sys.columns c
  ON c.object_id = dc.parent_object_id
 AND c.column_id = dc.parent_column_id
WHERE dc.parent_object_id = OBJECT_ID('dbo.custom_requests')
  AND c.name IN ('variant_id', 'custom_type', 'placement', 'text_content', 'font_style', 'image_url');

IF @sql <> N'' EXEC sp_executesql @sql;

SET @sql = N'';
SELECT @sql = @sql + N'ALTER TABLE dbo.custom_requests DROP COLUMN ' + QUOTENAME(c.name) + N'; '
FROM sys.columns c
WHERE c.object_id = OBJECT_ID('dbo.custom_requests')
  AND c.name IN ('variant_id', 'custom_type', 'placement', 'text_content', 'font_style', 'image_url');

IF @sql <> N'' EXEC sp_executesql @sql;
GO

-- ---------------------------------------------------------------------
-- 7. product_id NOT NULL, notes NVARCHAR(1000)
-- ---------------------------------------------------------------------
PRINT N'[7] product_id NOT NULL, note length';

IF EXISTS (SELECT 1 FROM sys.columns
           WHERE object_id = OBJECT_ID('dbo.custom_requests')
             AND name = 'product_id' AND is_nullable = 1)
BEGIN
    IF EXISTS (SELECT 1 FROM dbo.custom_requests WHERE product_id IS NULL)
        PRINT N'    WARNING: some custom_requests have product_id NULL - column kept NULLable. Fix data and re-run.';
    ELSE
    BEGIN
        IF OBJECT_ID('dbo.FK_custom_requests_products', 'F') IS NOT NULL
            ALTER TABLE dbo.custom_requests DROP CONSTRAINT FK_custom_requests_products;

        ALTER TABLE dbo.custom_requests ALTER COLUMN product_id INT NOT NULL;

        ALTER TABLE dbo.custom_requests ADD CONSTRAINT FK_custom_requests_products
            FOREIGN KEY (product_id) REFERENCES dbo.products(product_id);
    END
END

IF EXISTS (SELECT 1 FROM sys.columns
           WHERE object_id = OBJECT_ID('dbo.custom_requests')
             AND name = 'customer_note' AND max_length = -1)
BEGIN
    IF EXISTS (SELECT 1 FROM dbo.custom_requests
               WHERE LEN(customer_note) > 1000 OR LEN(staff_note) > 1000)
        PRINT N'    WARNING: some notes are longer than 1000 chars - kept NVARCHAR(MAX).';
    ELSE
    BEGIN
        ALTER TABLE dbo.custom_requests ALTER COLUMN customer_note NVARCHAR(1000) NULL;
        ALTER TABLE dbo.custom_requests ALTER COLUMN staff_note NVARCHAR(1000) NULL;
    END
END
GO

-- ---------------------------------------------------------------------
-- 8. invoice_details.custom_request_item_id
-- ---------------------------------------------------------------------
PRINT N'[8] invoice_details.custom_request_item_id';

IF COL_LENGTH('dbo.invoice_details', 'custom_request_item_id') IS NULL
    ALTER TABLE dbo.invoice_details ADD custom_request_item_id INT NULL;
GO

IF OBJECT_ID('dbo.FK_invoice_details_custom_request_items', 'F') IS NULL
    ALTER TABLE dbo.invoice_details ADD CONSTRAINT FK_invoice_details_custom_request_items
        FOREIGN KEY (custom_request_item_id) REFERENCES dbo.custom_request_items(item_id);
GO

-- ---------------------------------------------------------------------
-- 9. Indexes
-- ---------------------------------------------------------------------
PRINT N'[9] Indexes';

IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE object_id = OBJECT_ID('dbo.custom_requests') AND name = 'IX_custom_requests_customer_status')
    CREATE INDEX IX_custom_requests_customer_status
    ON dbo.custom_requests(customer_id, status, updated_at);

IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE object_id = OBJECT_ID('dbo.custom_requests') AND name = 'IX_custom_requests_status_created')
    CREATE INDEX IX_custom_requests_status_created
    ON dbo.custom_requests(status, created_at);

IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE object_id = OBJECT_ID('dbo.custom_request_histories') AND name = 'IX_custom_request_histories_request')
    CREATE INDEX IX_custom_request_histories_request
    ON dbo.custom_request_histories(custom_request_id, created_at);

IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE object_id = OBJECT_ID('dbo.notifications') AND name = 'IX_notifications_account_read')
    CREATE INDEX IX_notifications_account_read
    ON dbo.notifications(account_id, is_read, created_at DESC);

IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE object_id = OBJECT_ID('dbo.invoice_details') AND name = 'IX_invoice_details_custom_request')
    CREATE INDEX IX_invoice_details_custom_request
    ON dbo.invoice_details(custom_request_id)
    WHERE custom_request_id IS NOT NULL;
GO

SET NOEXEC OFF;
GO
PRINT N'Migration 002 finished.';
GO
