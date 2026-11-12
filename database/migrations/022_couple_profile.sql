-- =====================================================================
-- LoveTee migration 022 - couple profile (shared photo)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 021 (structure v21)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v22
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. couples.couple_photo_url: one shared photo of the couple on its Love Day profile (NULL = none).
-- couples.anniversary_date (already NOT NULL) now holds the relationship start date the customers choose; it is only
-- shown on the profile. Love days, milestones and their vouchers still count from paired_at (both accepted).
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
IF OBJECT_ID('dbo.couples') IS NULL
BEGIN
    RAISERROR(N'Migration 022 dừng, chưa thay đổi gì: database chưa có bảng couples. Hãy cài đủ các migration trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] couples.couple_photo_url';
IF COL_LENGTH('dbo.couples', 'couple_photo_url') IS NULL
    ALTER TABLE dbo.couples ADD couple_photo_url NVARCHAR(500) NULL;
GO

SET NOEXEC OFF;
GO
IF COL_LENGTH('dbo.couples', 'couple_photo_url') IS NULL
    PRINT N'Migration 022 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 022 finished.';
GO
