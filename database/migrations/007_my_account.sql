-- =====================================================================
-- LoveTee migration 007 - "Tài khoản của tôi": profile, ID LoveTee, password change, address book
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 006 (structure v6)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v7
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. customer_profiles: avatar_url, love_id (ID LoveTee "LT-XXXXXX", unique, used to invite a partner)
--   2. love_id_changes: every change of an ID LoveTee (at most 3 a day, checked by the backend)
--   3. accounts.password_changed_at: tokens issued before it are refused (sign in again after a password change)
--   4. customer_addresses: two-level addresses after 01/07/2025 (province + ward, with name snapshots), label,
--      soft delete (is_active), updated_at; the old province_id / district_id / ward_code become optional and are
--      kept as they are (such rows show "Cần cập nhật" until the customer picks the new province / ward);
--      at most one active default address per customer (filtered unique index; extra defaults are cleared first)
--   5. an ID LoveTee for every customer with an online account (random, from 31 easy-to-read characters:
--      no 0 / O / 1 / I / L), never derived from customer_code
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

-- ---------------------------------------------------------------------
-- 0. checks
-- ---------------------------------------------------------------------
PRINT N'[0] checks';
IF OBJECT_ID('dbo.store_settings') IS NULL OR OBJECT_ID('dbo.inventories') IS NULL
BEGIN
    RAISERROR(N'Migration 007 dừng, chưa thay đổi gì: database chưa ở cấu trúc v6. Hãy chạy migrations/006_single_store.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

-- ---------------------------------------------------------------------
-- 1. customer_profiles: avatar_url, love_id
-- ---------------------------------------------------------------------
PRINT N'[1] customer_profiles.avatar_url, love_id';
IF COL_LENGTH('dbo.customer_profiles', 'avatar_url') IS NULL
    ALTER TABLE dbo.customer_profiles ADD avatar_url VARCHAR(500) NULL;
IF COL_LENGTH('dbo.customer_profiles', 'love_id') IS NULL
    ALTER TABLE dbo.customer_profiles ADD love_id VARCHAR(12) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_customer_profiles_love_id' AND object_id = OBJECT_ID('dbo.customer_profiles'))
    CREATE UNIQUE INDEX UX_customer_profiles_love_id ON dbo.customer_profiles(love_id) WHERE love_id IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_customer_profiles_love_id')
    ALTER TABLE dbo.customer_profiles ADD CONSTRAINT CK_customer_profiles_love_id
        CHECK (love_id IS NULL OR love_id LIKE 'LT-[2-9A-HJKMNP-Z][2-9A-HJKMNP-Z][2-9A-HJKMNP-Z][2-9A-HJKMNP-Z][2-9A-HJKMNP-Z][2-9A-HJKMNP-Z]');
GO

-- ---------------------------------------------------------------------
-- 2. love_id_changes
-- ---------------------------------------------------------------------
PRINT N'[2] love_id_changes';
IF OBJECT_ID('dbo.love_id_changes') IS NULL
BEGIN
    CREATE TABLE dbo.love_id_changes (
        change_id INT IDENTITY(1,1) CONSTRAINT PK_love_id_changes PRIMARY KEY,
        customer_id INT NOT NULL,
        old_love_id VARCHAR(12) NULL,
        new_love_id VARCHAR(12) NOT NULL,
        changed_at DATETIME2(0) NOT NULL CONSTRAINT DF_love_id_changes_changed_at DEFAULT SYSDATETIME(),
        CONSTRAINT FK_love_id_changes_customers FOREIGN KEY (customer_id) REFERENCES dbo.customer_profiles(customer_id)
    );
    CREATE INDEX IX_love_id_changes_customer ON dbo.love_id_changes(customer_id, changed_at);
END
GO

-- ---------------------------------------------------------------------
-- 3. accounts.password_changed_at
-- ---------------------------------------------------------------------
PRINT N'[3] accounts.password_changed_at';
IF COL_LENGTH('dbo.accounts', 'password_changed_at') IS NULL
    ALTER TABLE dbo.accounts ADD password_changed_at DATETIME2(0) NULL;
GO

-- ---------------------------------------------------------------------
-- 4. customer_addresses
-- ---------------------------------------------------------------------
PRINT N'[4] customer_addresses: province / ward of the new two-level units, label, soft delete';
IF COL_LENGTH('dbo.customer_addresses', 'province_code') IS NULL
    ALTER TABLE dbo.customer_addresses ADD province_code VARCHAR(10) NULL;
IF COL_LENGTH('dbo.customer_addresses', 'province_name') IS NULL
    ALTER TABLE dbo.customer_addresses ADD province_name NVARCHAR(100) NULL;
IF COL_LENGTH('dbo.customer_addresses', 'ward_name') IS NULL
    ALTER TABLE dbo.customer_addresses ADD ward_name NVARCHAR(100) NULL;
IF COL_LENGTH('dbo.customer_addresses', 'label') IS NULL
    ALTER TABLE dbo.customer_addresses ADD label VARCHAR(10) NOT NULL
        CONSTRAINT DF_customer_addresses_label DEFAULT 'home' WITH VALUES;
IF COL_LENGTH('dbo.customer_addresses', 'label_name') IS NULL
    ALTER TABLE dbo.customer_addresses ADD label_name NVARCHAR(30) NULL;
IF COL_LENGTH('dbo.customer_addresses', 'is_active') IS NULL
    ALTER TABLE dbo.customer_addresses ADD is_active BIT NOT NULL
        CONSTRAINT DF_customer_addresses_is_active DEFAULT 1 WITH VALUES;
IF COL_LENGTH('dbo.customer_addresses', 'updated_at') IS NULL
    ALTER TABLE dbo.customer_addresses ADD updated_at DATETIME2 NOT NULL
        CONSTRAINT DF_customer_addresses_updated_at DEFAULT GETDATE() WITH VALUES;
GO
-- the codes of the former three-level lists become optional (old rows keep their values)
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.customer_addresses') AND name = 'province_id' AND is_nullable = 0)
    ALTER TABLE dbo.customer_addresses ALTER COLUMN province_id INT NULL;
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.customer_addresses') AND name = 'district_id' AND is_nullable = 0)
    ALTER TABLE dbo.customer_addresses ALTER COLUMN district_id INT NULL;
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.customer_addresses') AND name = 'ward_code' AND is_nullable = 0)
    ALTER TABLE dbo.customer_addresses ALTER COLUMN ward_code VARCHAR(20) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_customer_addresses_label')
    ALTER TABLE dbo.customer_addresses ADD CONSTRAINT CK_customer_addresses_label CHECK (label IN ('home', 'office', 'other'));
GO
-- at most one active default per customer: keep the most recent default, clear the others
;WITH ranked AS (
    SELECT address_id, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY address_id DESC) AS position
    FROM dbo.customer_addresses
    WHERE is_default = 1 AND is_active = 1
)
UPDATE a SET is_default = 0
FROM dbo.customer_addresses a JOIN ranked r ON r.address_id = a.address_id
WHERE r.position > 1;
IF @@ROWCOUNT > 0 PRINT N'    extra default addresses cleared';
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_customer_addresses_default' AND object_id = OBJECT_ID('dbo.customer_addresses'))
    CREATE UNIQUE INDEX UX_customer_addresses_default ON dbo.customer_addresses(customer_id) WHERE is_default = 1 AND is_active = 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_customer_addresses_customer' AND object_id = OBJECT_ID('dbo.customer_addresses'))
    CREATE INDEX IX_customer_addresses_customer ON dbo.customer_addresses(customer_id, is_active);
GO

-- ---------------------------------------------------------------------
-- 5. an ID LoveTee for every customer with an online account
-- ---------------------------------------------------------------------
PRINT N'[5] ID LoveTee for online customers';
DECLARE @alphabet CHAR(31) = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
DECLARE @customerId INT, @candidate VARCHAR(12), @i INT, @created INT = 0;
DECLARE pending CURSOR LOCAL FAST_FORWARD FOR
    SELECT customer_id FROM dbo.customer_profiles
    WHERE account_id IS NOT NULL AND love_id IS NULL AND deleted_at IS NULL
    ORDER BY customer_id;
OPEN pending;
FETCH NEXT FROM pending INTO @customerId;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @candidate = NULL;
    WHILE @candidate IS NULL OR EXISTS (SELECT 1 FROM dbo.customer_profiles WHERE love_id = @candidate)
    BEGIN
        SET @candidate = 'LT-';
        SET @i = 1;
        WHILE @i <= 6
        BEGIN
            SET @candidate = @candidate + SUBSTRING(@alphabet, ABS(CAST(CRYPT_GEN_RANDOM(4) AS INT) % 31) + 1, 1);  -- 4 cryptographic random bytes per character
            SET @i = @i + 1;
        END
    END
    UPDATE dbo.customer_profiles SET love_id = @candidate WHERE customer_id = @customerId;
    SET @created = @created + 1;
    FETCH NEXT FROM pending INTO @customerId;
END
CLOSE pending;
DEALLOCATE pending;
PRINT N'    ' + CAST(@created AS NVARCHAR(10)) + N' ID LoveTee created';
GO

SET NOEXEC OFF;
GO
IF COL_LENGTH('dbo.customer_profiles', 'love_id') IS NULL OR OBJECT_ID('dbo.love_id_changes') IS NULL
    PRINT N'Migration 007 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 007 finished.';
GO
