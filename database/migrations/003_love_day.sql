-- =====================================================================
-- LoveTee migration 003 - Love Day (couple invitations, love days, milestones, vouchers)
-- Target : CouplesClothingDB_Reviewed after migrations 001 and 002
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v3
--
-- Safe to run multiple times (idempotent). Nothing is dropped except CK_couples_status, which is
-- recreated with the new list of statuses. BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. couples: invited_phone, invited_customer_id, invite_expires_at, paired_at, ended_at
--      (existing active couples get paired_at = anniversary_date 00:00)
--   2. couples: statuses pending / active / declined / cancelled / expired / archived, checks, indexes
--   3. milestones: reward_points, created_at, updated_at
--   4. milestones: reward checks + one active milestone per number of days
--      (skipped with a WARNING while existing rows break them; fix the rows and run again)
--   5. couple_milestone_rewards.fulfilled_at (gifts handed over by the shop)
--   6. vouchers.is_public (LOVE10 and FREESHIP become public codes)
--   7. customer_vouchers indexes
-- New time columns are DATETIME2(0): Vietnam time, to the second.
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
-- 1. couples: invitation and pairing columns
-- ---------------------------------------------------------------------
PRINT N'[1] couples: invited_phone, invited_customer_id, invite_expires_at, paired_at, ended_at';

IF COL_LENGTH('dbo.couples', 'invited_phone') IS NULL
    ALTER TABLE dbo.couples ADD invited_phone VARCHAR(20) NULL;

IF COL_LENGTH('dbo.couples', 'invited_customer_id') IS NULL
    ALTER TABLE dbo.couples ADD invited_customer_id INT NULL;

IF COL_LENGTH('dbo.couples', 'invite_expires_at') IS NULL
    ALTER TABLE dbo.couples ADD invite_expires_at DATETIME2(0) NULL;

IF COL_LENGTH('dbo.couples', 'paired_at') IS NULL
BEGIN
    ALTER TABLE dbo.couples ADD paired_at DATETIME2(0) NULL;
    -- Couples that existed before: together since the start of their anniversary date.
    EXEC(N'UPDATE dbo.couples SET paired_at = CAST(anniversary_date AS DATETIME2(0)) WHERE status = ''active''');
    PRINT N'    added paired_at (existing active couples: anniversary_date 00:00)';
END

IF COL_LENGTH('dbo.couples', 'ended_at') IS NULL
    ALTER TABLE dbo.couples ADD ended_at DATETIME2(0) NULL;
GO

-- ---------------------------------------------------------------------
-- 2. couples: statuses, checks, indexes
-- ---------------------------------------------------------------------
PRINT N'[2] couples constraints and indexes';

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_couples_status' AND definition LIKE '%declined%')
BEGIN
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_couples_status')
        ALTER TABLE dbo.couples DROP CONSTRAINT CK_couples_status;
    ALTER TABLE dbo.couples ADD CONSTRAINT CK_couples_status
        CHECK (status IN ('pending', 'active', 'declined', 'cancelled', 'expired', 'archived'));
    PRINT N'    CK_couples_status: pending, active, declined, cancelled, expired, archived';
END

IF OBJECT_ID('dbo.FK_couples_invited_customer', 'F') IS NULL
    ALTER TABLE dbo.couples ADD CONSTRAINT FK_couples_invited_customer
        FOREIGN KEY (invited_customer_id) REFERENCES dbo.customer_profiles(customer_id);

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_couples_invited_not_owner')
    ALTER TABLE dbo.couples ADD CONSTRAINT CK_couples_invited_not_owner
        CHECK (invited_customer_id IS NULL OR invited_customer_id <> owner_customer_id);

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_couples_active_paired')
BEGIN
    IF EXISTS (SELECT 1 FROM dbo.couples WHERE status = 'active' AND paired_at IS NULL)
        PRINT N'    WARNING: some active couples have no paired_at. CK_couples_active_paired was NOT added. '
            + N'Fill paired_at (SELECT * FROM couples WHERE status = ''active'' AND paired_at IS NULL) and run again.';
    ELSE
        ALTER TABLE dbo.couples ADD CONSTRAINT CK_couples_active_paired
            CHECK (status <> 'active' OR paired_at IS NOT NULL);
END

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_couples_owner_status' AND object_id = OBJECT_ID('dbo.couples'))
    CREATE INDEX IX_couples_owner_status ON dbo.couples(owner_customer_id, status);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_couples_partner_status' AND object_id = OBJECT_ID('dbo.couples'))
    CREATE INDEX IX_couples_partner_status ON dbo.couples(partner_customer_id, status);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_couples_invited_status' AND object_id = OBJECT_ID('dbo.couples'))
    CREATE INDEX IX_couples_invited_status ON dbo.couples(invited_customer_id, status);
GO

-- ---------------------------------------------------------------------
-- 3. milestones: reward points and timestamps
-- ---------------------------------------------------------------------
PRINT N'[3] milestones: reward_points, created_at, updated_at';

IF COL_LENGTH('dbo.milestones', 'reward_points') IS NULL
    ALTER TABLE dbo.milestones ADD reward_points INT NULL;

IF COL_LENGTH('dbo.milestones', 'created_at') IS NULL
    ALTER TABLE dbo.milestones ADD created_at DATETIME2 NOT NULL
        CONSTRAINT DF_milestones_created_at DEFAULT SYSDATETIME();

IF COL_LENGTH('dbo.milestones', 'updated_at') IS NULL
    ALTER TABLE dbo.milestones ADD updated_at DATETIME2 NOT NULL
        CONSTRAINT DF_milestones_updated_at DEFAULT SYSDATETIME();
GO

-- ---------------------------------------------------------------------
-- 4. milestones: reward checks and one active milestone per number of days
-- ---------------------------------------------------------------------
PRINT N'[4] milestones constraints';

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
            + N'or points without reward_points. CK_milestones_reward_config was NOT added. Fix them and run again.';
END

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_milestones_required_days_active'
                                         AND object_id = OBJECT_ID('dbo.milestones'))
BEGIN
    IF EXISTS (SELECT required_days FROM dbo.milestones WHERE is_active = 1
               GROUP BY required_days HAVING COUNT(*) > 1)
        PRINT N'    WARNING: several active milestones have the same required_days. '
            + N'UX_milestones_required_days_active was NOT created. Turn off the duplicates and run again.';
    ELSE
        CREATE UNIQUE INDEX UX_milestones_required_days_active
            ON dbo.milestones(required_days) WHERE is_active = 1;
END
GO

-- ---------------------------------------------------------------------
-- 5. couple_milestone_rewards.fulfilled_at
-- ---------------------------------------------------------------------
PRINT N'[5] couple_milestone_rewards.fulfilled_at';

IF COL_LENGTH('dbo.couple_milestone_rewards', 'fulfilled_at') IS NULL
    ALTER TABLE dbo.couple_milestone_rewards ADD fulfilled_at DATETIME2 NULL;
GO

-- ---------------------------------------------------------------------
-- 6. vouchers.is_public
-- ---------------------------------------------------------------------
PRINT N'[6] vouchers.is_public';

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
-- 7. customer_vouchers indexes
-- ---------------------------------------------------------------------
PRINT N'[7] customer_vouchers indexes';

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_customer_vouchers_customer_status'
                                         AND object_id = OBJECT_ID('dbo.customer_vouchers'))
    CREATE INDEX IX_customer_vouchers_customer_status ON dbo.customer_vouchers(customer_id, status);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_customer_vouchers_couple_status'
                                         AND object_id = OBJECT_ID('dbo.customer_vouchers'))
    CREATE INDEX IX_customer_vouchers_couple_status ON dbo.customer_vouchers(couple_id, status);
GO

PRINT N'Migration 003 finished.';
GO
