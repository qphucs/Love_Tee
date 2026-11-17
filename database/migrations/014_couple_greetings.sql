-- =====================================================================
-- LoveTee migration 014 - Couple greetings (lời chúc kỷ niệm của shop)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 013 (structure v13)
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. couple_greetings: each time the shop congratulates a couple on a coming moment (a Love Milestone or a whole
--      year together) from "Lịch kỷ niệm": the moment, the message sent to both members, the voucher given (optional)
--      and who sent it. The calendar shows which couples were already greeted for their coming moment.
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
IF COL_LENGTH('dbo.product_variants', 'cost_price') IS NULL
BEGIN
    RAISERROR(N'Migration 014 dừng, chưa thay đổi gì: database chưa ở cấu trúc v13. Hãy chạy migrations/013_cost_price.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] couple_greetings';
IF OBJECT_ID('dbo.couple_greetings') IS NULL
BEGIN
    CREATE TABLE couple_greetings (
        greeting_id INT IDENTITY(1,1) PRIMARY KEY,
        couple_id INT NOT NULL,
        moment_name NVARCHAR(150) NOT NULL,
        moment_days INT NOT NULL,
        message NVARCHAR(500) NOT NULL,
        customer_voucher_id INT NULL,
        sent_by_account_id INT NULL,
        sent_at DATETIME2(0) NOT NULL CONSTRAINT DF_couple_greetings_sent_at DEFAULT SYSDATETIME(),
        CONSTRAINT FK_couple_greetings_couple FOREIGN KEY (couple_id) REFERENCES couples(couple_id),
        CONSTRAINT FK_couple_greetings_customer_voucher FOREIGN KEY (customer_voucher_id)
            REFERENCES customer_vouchers(customer_voucher_id),
        CONSTRAINT FK_couple_greetings_account FOREIGN KEY (sent_by_account_id) REFERENCES accounts(account_id),
        CONSTRAINT CK_couple_greetings_moment_days CHECK (moment_days > 0)
    );
    CREATE INDEX IX_couple_greetings_couple ON couple_greetings(couple_id, moment_days);
END
GO

SET NOEXEC OFF;
PRINT N'Migration 014 finished.';
GO
