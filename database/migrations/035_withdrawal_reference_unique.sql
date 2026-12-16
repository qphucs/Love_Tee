-- =====================================================================
-- LoveTee migration 035 - một mã giao dịch ngân hàng chỉ dùng cho một lần rút ví
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 034
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- Nếu dữ liệu cũ đã có mã trùng thì KHÔNG tạo index và in danh sách để đối soát;
-- ứng dụng vẫn chặn mã trùng cho các lần mới. Không sửa dữ liệu cũ.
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

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_wallet_withdrawals_reference'
               AND object_id = OBJECT_ID('dbo.wallet_withdrawals'))
BEGIN
    IF EXISTS (SELECT 1 FROM dbo.wallet_withdrawals WHERE transfer_reference IS NOT NULL
               GROUP BY transfer_reference HAVING COUNT(*) > 1)
    BEGIN
        PRINT N'Có mã giao dịch rút ví bị trùng, chưa tạo index. Cần đối soát:';
        SELECT transfer_reference, COUNT(*) AS times FROM dbo.wallet_withdrawals
        WHERE transfer_reference IS NOT NULL GROUP BY transfer_reference HAVING COUNT(*) > 1;
    END
    ELSE
        CREATE UNIQUE INDEX UX_wallet_withdrawals_reference ON dbo.wallet_withdrawals(transfer_reference)
            WHERE transfer_reference IS NOT NULL;
END
GO
PRINT N'Migration 035 xong.';
GO
