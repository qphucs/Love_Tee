-- =====================================================================
-- LoveTee migration 034 - trả hàng đơn online theo từng món (dùng chung bảng pos_returns)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 033
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- pos_returns giờ ghi cả phiếu trả của đơn online (shift_id NULL):
--   refund_method thêm 'wallet' (hoàn vào Ví LoveTee)
--   shipping_refund : phí ship hoàn kèm (admin tick khi lỗi do shop), đã nằm trong returned_value
--   shop_fault      : lỗi do shop (sai hàng, hàng lỗi) – bắt buộc khi trả hàng in riêng (custom)
--   refund_id       : phiếu hoàn tiền (invoice_refunds) của lần trả online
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
IF OBJECT_ID('dbo.pos_returns', 'U') IS NULL OR OBJECT_ID('dbo.invoice_refunds', 'U') IS NULL
BEGIN
    RAISERROR(N'Migration 034 dừng, chưa thay đổi gì: thiếu bảng pos_returns / invoice_refunds. Hãy chạy migration 033 trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] pos_returns columns';
IF COL_LENGTH('dbo.pos_returns', 'shipping_refund') IS NULL
    ALTER TABLE dbo.pos_returns ADD shipping_refund DECIMAL(15,2) NOT NULL CONSTRAINT DF_pos_returns_shipping_refund DEFAULT 0;
IF COL_LENGTH('dbo.pos_returns', 'shop_fault') IS NULL
    ALTER TABLE dbo.pos_returns ADD shop_fault BIT NOT NULL CONSTRAINT DF_pos_returns_shop_fault DEFAULT 0;
IF COL_LENGTH('dbo.pos_returns', 'refund_id') IS NULL
    ALTER TABLE dbo.pos_returns ADD refund_id INT NULL;
GO

PRINT N'[2] constraints';
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_pos_returns_refund')
    ALTER TABLE dbo.pos_returns ADD CONSTRAINT FK_pos_returns_refund FOREIGN KEY (refund_id) REFERENCES dbo.invoice_refunds(refund_id);
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_pos_returns_shipping_refund')
    ALTER TABLE dbo.pos_returns ADD CONSTRAINT CK_pos_returns_shipping_refund CHECK (shipping_refund >= 0 AND shipping_refund <= returned_value);
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_pos_returns_refund_method' AND definition NOT LIKE N'%''wallet''%')
    ALTER TABLE dbo.pos_returns DROP CONSTRAINT CK_pos_returns_refund_method;
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_pos_returns_refund_method')
    ALTER TABLE dbo.pos_returns ADD CONSTRAINT CK_pos_returns_refund_method CHECK (
        (refund_amount = 0 AND refund_method IS NULL)
        OR (refund_amount > 0 AND refund_method IN ('cash', 'bank_transfer', 'wallet')));
GO

SET NOEXEC OFF;
PRINT N'Migration 034 xong.';
GO
