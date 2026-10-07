-- =====================================================================
-- LoveTee migration 003 - Love Reward (couple invitations, milestones, vouchers)
-- Target : CouplesClothingDB_Reviewed after migrations 001 and 002
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v3
--
-- Safe to run multiple times (idempotent). Nothing is dropped or renamed.
-- BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. milestones: voucher_valid_days, reward_points, updated_at
--   2. milestones: checks + one active milestone per number of days
--      (skipped with a WARNING while existing rows break them; fix the rows and run again)
--   3. vouchers.is_public (LOVE10 and FREESHIP become public codes)
--   4. customer_vouchers indexes (customer / couple + status)
--   5. couples: pending partner invitation (invited_partner_customer_id, invited_at) + indexes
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
-- 1. milestones: new columns
-- ---------------------------------------------------------------------
PRINT N'[1] milestones: voucher_valid_days, reward_points, updated_at';

IF COL_LENGTH('dbo.milestones', 'voucher_valid_days') IS NULL
BEGIN
    ALTER TABLE dbo.milestones ADD voucher_valid_days INT NULL;
    -- Existing voucher milestones keep the old fixed validity of 30 days.
    EXEC(N'UPDATE dbo.milestones SET voucher_valid_days = 30 WHERE reward_type = ''voucher''');
    PRINT N'    added voucher_valid_days';
END

IF COL_LENGTH('dbo.milestones', 'reward_points') IS NULL
BEGIN
    ALTER TABLE dbo.milestones ADD reward_points INT NULL;
    PRINT N'    added reward_points';
END

IF COL_LENGTH('dbo.milestones', 'updated_at') IS NULL
BEGIN
    ALTER TABLE dbo.milestones ADD updated_at DATETIME2 NOT NULL
        CONSTRAINT DF_milestones_updated_at DEFAULT GETDATE();
    PRINT N'    added updated_at';
END
GO

-- ---------------------------------------------------------------------
-- 2. milestones: checks and unique number of days among active milestones
-- ---------------------------------------------------------------------
PRINT N'[2] milestones constraints';

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_milestones_voucher_valid_days')
    ALTER TABLE dbo.milestones ADD CONSTRAINT CK_milestones_voucher_valid_days
        CHECK (voucher_valid_days IS NULL OR voucher_valid_days BETWEEN 1 AND 365);

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_milestones_reward_points')
    ALTER TABLE dbo.milestones ADD CONSTRAINT CK_milestones_reward_points
        CHECK (reward_points IS NULL OR reward_points > 0);

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_milestones_reward_config')
BEGIN
    DECLARE @badRewards INT = (
        SELECT COUNT(*) FROM dbo.milestones
        WHERE (reward_type = 'voucher' AND voucher_id IS NULL)
           OR (reward_type = 'points' AND reward_points IS NULL));
    IF @badRewards = 0
        ALTER TABLE dbo.milestones ADD CONSTRAINT CK_milestones_reward_config CHECK (
            (reward_type <> 'voucher' OR voucher_id IS NOT NULL)
            AND (reward_type <> 'points' OR reward_points IS NOT NULL));
    ELSE
        PRINT N'    WARNING: ' + CAST(@badRewards AS NVARCHAR(20)) + N' milestone(s) have reward_type voucher without voucher_id '
            + N'or points without reward_points. CK_milestones_reward_config was NOT added. '
            + N'Fix them (SELECT * FROM milestones WHERE (reward_type = ''voucher'' AND voucher_id IS NULL) '
            + N'OR (reward_type = ''points'' AND reward_points IS NULL)) and run this script again.';
END

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_milestones_required_days_active'
                                         AND object_id = OBJECT_ID('dbo.milestones'))
BEGIN
    IF EXISTS (SELECT required_days FROM dbo.milestones WHERE is_active = 1
               GROUP BY required_days HAVING COUNT(*) > 1)
        PRINT N'    WARNING: several active milestones have the same required_days. '
            + N'UX_milestones_required_days_active was NOT created. Turn off the duplicates '
            + N'(SELECT required_days, COUNT(*) FROM milestones WHERE is_active = 1 GROUP BY required_days HAVING COUNT(*) > 1) '
            + N'and run this script again.';
    ELSE
        CREATE UNIQUE INDEX UX_milestones_required_days_active
            ON dbo.milestones(required_days) WHERE is_active = 1;
END
GO

-- ---------------------------------------------------------------------
-- 3. vouchers.is_public
-- ---------------------------------------------------------------------
PRINT N'[3] vouchers.is_public';

IF COL_LENGTH('dbo.vouchers', 'is_public') IS NULL
BEGIN
    ALTER TABLE dbo.vouchers ADD is_public BIT NOT NULL
        CONSTRAINT DF_vouchers_is_public DEFAULT 0;
    -- Only when the column is created, so a later admin change is not overwritten by a re-run.
    EXEC(N'UPDATE dbo.vouchers SET is_public = 1 WHERE code IN (''LOVE10'', ''FREESHIP'')');
    PRINT N'    added is_public, LOVE10 and FREESHIP are public codes';
END
GO

-- ---------------------------------------------------------------------
-- 4. customer_vouchers indexes
-- ---------------------------------------------------------------------
PRINT N'[4] customer_vouchers indexes';

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_customer_vouchers_customer_status'
                                         AND object_id = OBJECT_ID('dbo.customer_vouchers'))
    CREATE INDEX IX_customer_vouchers_customer_status ON dbo.customer_vouchers(customer_id, status);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_customer_vouchers_couple_status'
                                         AND object_id = OBJECT_ID('dbo.customer_vouchers'))
    CREATE INDEX IX_customer_vouchers_couple_status ON dbo.customer_vouchers(couple_id, status);
GO

-- ---------------------------------------------------------------------
-- 5. couples: pending partner invitation
-- ---------------------------------------------------------------------
PRINT N'[5] couples invitations';

IF COL_LENGTH('dbo.couples', 'invited_partner_customer_id') IS NULL
BEGIN
    ALTER TABLE dbo.couples ADD invited_partner_customer_id INT NULL;
    PRINT N'    added invited_partner_customer_id';
END

IF COL_LENGTH('dbo.couples', 'invited_at') IS NULL
BEGIN
    ALTER TABLE dbo.couples ADD invited_at DATETIME2 NULL;
    PRINT N'    added invited_at';
END
GO

IF OBJECT_ID('dbo.FK_couples_invited_partner', 'F') IS NULL
    ALTER TABLE dbo.couples ADD CONSTRAINT FK_couples_invited_partner
        FOREIGN KEY (invited_partner_customer_id) REFERENCES dbo.customer_profiles(customer_id);

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_couples_invited_not_owner')
    ALTER TABLE dbo.couples ADD CONSTRAINT CK_couples_invited_not_owner
        CHECK (invited_partner_customer_id IS NULL OR invited_partner_customer_id <> owner_customer_id);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_couples_invited_partner'
                                         AND object_id = OBJECT_ID('dbo.couples'))
    CREATE INDEX IX_couples_invited_partner ON dbo.couples(invited_partner_customer_id)
        WHERE invited_partner_customer_id IS NOT NULL;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_couples_owner_status'
                                         AND object_id = OBJECT_ID('dbo.couples'))
    CREATE INDEX IX_couples_owner_status ON dbo.couples(owner_customer_id, status);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_couples_partner_status'
                                         AND object_id = OBJECT_ID('dbo.couples'))
    CREATE INDEX IX_couples_partner_status ON dbo.couples(partner_customer_id, status);
GO

PRINT N'Migration 003 finished.';
GO
