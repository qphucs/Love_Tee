-- =====================================================================
-- LoveTee migration 040 - thu / chi tiền mặt trong ca bán tại quầy
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 039
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
-- - pos_cash_movements: tiền mặt bỏ vào hoặc lấy ra khỏi két trong một ca, không gắn hoá đơn
--   (chi phí ship, mua túi, đồ dùng; thu thêm tiền lẻ). Mỗi dòng có lý do và người ghi.
--   movement_type 'in' = thu (cộng vào két), 'out' = chi (trừ khỏi két); amount luôn dương.
--   Tiền mặt phải có khi chốt ca = đầu ca + tiền mặt bán − tiền mặt hoàn khách + thu − chi.
--   Ca đã đóng thì không ghi thêm được (kiểm ở backend).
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

IF OBJECT_ID('dbo.pos_cash_movements', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.pos_cash_movements (
        movement_id   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_pos_cash_movements PRIMARY KEY,
        shift_id      INT            NOT NULL CONSTRAINT FK_pos_cash_movements_shift REFERENCES dbo.pos_shifts(shift_id),
        movement_type VARCHAR(10)    NOT NULL CONSTRAINT CK_pos_cash_movements_type CHECK (movement_type IN ('in', 'out')),
        amount        DECIMAL(15,2)  NOT NULL CONSTRAINT CK_pos_cash_movements_amount CHECK (amount > 0),
        reason        NVARCHAR(200)  NOT NULL,
        created_by    INT            NOT NULL CONSTRAINT FK_pos_cash_movements_staff REFERENCES dbo.staff_profiles(staff_id),
        created_at    DATETIME2(0)   NOT NULL CONSTRAINT DF_pos_cash_movements_created DEFAULT SYSDATETIME()
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_pos_cash_movements_shift' AND object_id = OBJECT_ID('dbo.pos_cash_movements'))
    CREATE INDEX IX_pos_cash_movements_shift ON dbo.pos_cash_movements(shift_id, created_at);
GO

PRINT N'Migration 040 xong: pos_cash_movements (thu / chi tiền mặt trong ca)';
GO
