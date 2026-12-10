-- =====================================================================
-- LoveTee migration 030 - mini game "Gắp gấu" (claw machine) replaces the card flip
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 029 (structure v29)
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does (table card_flip_plays is kept, old rows stay valid):
--   play_no            : 1-3, three free plays per customer per Vietnam day (unique customer + day + play_no).
--   prize_type         : voucher (money-off voucher) | gift (gift voucher: one gift item with the next order) | miss.
--   customer_voucher_id: NULL for a miss; otherwise the private single-use voucher issued in the same transaction.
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
IF OBJECT_ID('dbo.card_flip_plays', 'U') IS NULL OR COL_LENGTH('dbo.vouchers', 'gift_variant_id') IS NULL
BEGIN
    RAISERROR(N'Migration 030 dừng, chưa thay đổi gì: database chưa đủ các migration trước. Hãy chạy đến migrations/029_voucher_groups_and_gifts.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] play_no, prize_type';
IF COL_LENGTH('dbo.card_flip_plays', 'play_no') IS NULL
    ALTER TABLE dbo.card_flip_plays ADD play_no TINYINT NOT NULL CONSTRAINT DF_card_flip_play_no DEFAULT 1;
GO
IF COL_LENGTH('dbo.card_flip_plays', 'prize_type') IS NULL
    ALTER TABLE dbo.card_flip_plays ADD prize_type VARCHAR(10) NOT NULL CONSTRAINT DF_card_flip_prize_type DEFAULT 'voucher';
GO
IF OBJECT_ID('dbo.CK_card_flip_play_no', 'C') IS NULL
    ALTER TABLE dbo.card_flip_plays ADD CONSTRAINT CK_card_flip_play_no CHECK (play_no BETWEEN 1 AND 3);
GO
IF OBJECT_ID('dbo.CK_card_flip_prize_type', 'C') IS NULL
    ALTER TABLE dbo.card_flip_plays ADD CONSTRAINT CK_card_flip_prize_type CHECK (prize_type IN ('voucher', 'gift', 'miss'));
GO

PRINT N'[2] three plays a day';
IF OBJECT_ID('dbo.UQ_card_flip_customer_day', 'UQ') IS NOT NULL
    ALTER TABLE dbo.card_flip_plays DROP CONSTRAINT UQ_card_flip_customer_day;
GO
IF OBJECT_ID('dbo.UQ_card_flip_customer_day_play', 'UQ') IS NULL
    ALTER TABLE dbo.card_flip_plays ADD CONSTRAINT UQ_card_flip_customer_day_play UNIQUE (customer_id, played_on, play_no);
GO

PRINT N'[3] a miss has no voucher';
IF OBJECT_ID('dbo.UQ_card_flip_reward', 'UQ') IS NOT NULL
    ALTER TABLE dbo.card_flip_plays DROP CONSTRAINT UQ_card_flip_reward;
GO
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.card_flip_plays')
           AND name = 'customer_voucher_id' AND is_nullable = 0)
    ALTER TABLE dbo.card_flip_plays ALTER COLUMN customer_voucher_id INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_card_flip_reward' AND object_id = OBJECT_ID('dbo.card_flip_plays'))
    CREATE UNIQUE INDEX UX_card_flip_reward ON dbo.card_flip_plays (customer_voucher_id) WHERE customer_voucher_id IS NOT NULL;
GO
IF OBJECT_ID('dbo.CK_card_flip_reward', 'C') IS NULL
    ALTER TABLE dbo.card_flip_plays ADD CONSTRAINT CK_card_flip_reward
        CHECK ((prize_type = 'miss' AND customer_voucher_id IS NULL) OR (prize_type <> 'miss' AND customer_voucher_id IS NOT NULL));
GO

PRINT N'Migration 030 done.';
GO
SET NOEXEC OFF;
GO
