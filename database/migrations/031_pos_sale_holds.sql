-- =====================================================================
-- LoveTee migration 031 - hạn 30 phút cho đơn tại quầy (giữ trên server)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 030
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- pos_sale_holds: mỗi đơn đang bán tại quầy (tab) của một nhân viên có một dòng với hạn 30 phút (expires_at).
-- Quá hạn thì không thanh toán được cho tới khi nhân viên gia hạn. closed_at ghi khi đơn đã thanh toán / đóng.
-- Không giữ tồn kho: chỉ là giới hạn thời gian thao tác.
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
IF OBJECT_ID('dbo.staff_profiles', 'U') IS NULL
BEGIN
    RAISERROR(N'Migration 031 dừng, chưa thay đổi gì: thiếu bảng staff_profiles. Hãy chạy các migration trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] pos_sale_holds';
IF OBJECT_ID('dbo.pos_sale_holds', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.pos_sale_holds (
        hold_id        INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_pos_sale_holds PRIMARY KEY,
        staff_id       INT NOT NULL CONSTRAINT FK_pos_sale_holds_staff REFERENCES dbo.staff_profiles(staff_id),
        hold_key       NVARCHAR(64) NOT NULL,
        created_at     DATETIME2(0) NOT NULL,
        expires_at     DATETIME2(0) NOT NULL,
        extended_count INT NOT NULL CONSTRAINT DF_pos_sale_holds_extended DEFAULT 0,
        closed_at      DATETIME2(0) NULL,
        CONSTRAINT UX_pos_sale_holds_key UNIQUE (staff_id, hold_key),
        CONSTRAINT CK_pos_sale_holds_extended CHECK (extended_count >= 0)
    );
END
GO

PRINT N'[2] done';
GO
