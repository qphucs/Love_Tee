-- =====================================================================
-- LoveTee migration 012 - payment hold of online orders + guard of the stock ledger
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 016 (structure v16)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v17 (renumbered from 012: 012 is pos_transfer)
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. invoices.payment_expires_at: until when an online order that waits for a bank transfer keeps its goods. After it
--      the backend job cancels the order (goods are released, voucher and wallet part go back). NULL = no limit
--      (cash on delivery, wallet only, counter invoices, finished orders). Orders waiting for a transfer right now get
--      a fresh 2 hours.
--   2. IX_invoices_payment_expiry: finds the orders to expire without scanning the table.
--   3. UX_stock_movements_once: one 'online_sale', 'pos_sale' or 'cancel_restore' movement per invoice and SKU, so even
--      a bug or a double click can never take or give back the goods of an invoice twice. Refused (nothing changed) when
--      the ledger already holds such a duplicate.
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
IF OBJECT_ID('dbo.invoices') IS NULL OR OBJECT_ID('dbo.stock_movements') IS NULL
   OR NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_stock_movements_type' AND definition LIKE N'%''export''%')
BEGIN
    RAISERROR(N'Migration 017 dừng, chưa thay đổi gì: database chưa có phiếu xuất hàng (v16). Hãy chạy migrations/016_stock_export.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

-- ---------------------------------------------------------------------
-- 1. invoices.payment_expires_at
-- ---------------------------------------------------------------------
PRINT N'[1] invoices: payment_expires_at';
IF COL_LENGTH('dbo.invoices', 'payment_expires_at') IS NULL
    ALTER TABLE dbo.invoices ADD payment_expires_at DATETIME2(0) NULL;
GO

-- orders that wait for a transfer today get 2 hours from now (only once: later runs find the column already filled)
UPDATE i SET payment_expires_at = DATEADD(HOUR, 2, SYSDATETIME())
FROM dbo.invoices i
WHERE i.invoice_channel = 'online' AND i.invoice_status = 'pending' AND i.payment_status IN ('unpaid', 'partial')
  AND i.payment_expires_at IS NULL
  AND EXISTS (SELECT 1 FROM dbo.payment_transactions t
              WHERE t.invoice_id = i.invoice_id AND t.status = 'pending' AND t.payment_method IN ('bank_transfer', 'vnpay', 'momo'));
GO

-- ---------------------------------------------------------------------
-- 2. index of the orders to expire
-- ---------------------------------------------------------------------
PRINT N'[2] IX_invoices_payment_expiry';
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_invoices_payment_expiry' AND object_id = OBJECT_ID('dbo.invoices'))
    EXEC(N'CREATE INDEX IX_invoices_payment_expiry ON dbo.invoices(payment_expires_at) WHERE payment_expires_at IS NOT NULL');
GO

-- ---------------------------------------------------------------------
-- 3. one sale / restore movement per invoice and SKU
-- ---------------------------------------------------------------------
PRINT N'[3] UX_stock_movements_once';
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_stock_movements_once' AND object_id = OBJECT_ID('dbo.stock_movements'))
BEGIN
    IF EXISTS (SELECT 1 FROM dbo.stock_movements
               WHERE invoice_id IS NOT NULL AND type IN ('online_sale', 'pos_sale', 'cancel_restore')
               GROUP BY invoice_id, variant_id, type HAVING COUNT(*) > 1)
    BEGIN
        RAISERROR(N'Migration 017 dừng ở bước 3: sổ kho có hóa đơn bị trừ hoặc hoàn kho hai lần cho cùng một SKU. Xử lý các dòng trùng (xem truy vấn trong database/checks/stock_invariant.sql) rồi chạy lại.', 16, 1);
        SET NOEXEC ON;
    END
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_stock_movements_once' AND object_id = OBJECT_ID('dbo.stock_movements'))
    EXEC(N'CREATE UNIQUE INDEX UX_stock_movements_once ON dbo.stock_movements(invoice_id, variant_id, type)
           WHERE invoice_id IS NOT NULL AND type IN (''online_sale'', ''pos_sale'', ''cancel_restore'')');
GO

SET NOEXEC OFF;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_stock_movements_once' AND object_id = OBJECT_ID('dbo.stock_movements'))
    PRINT N'Migration 017 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 017 finished.';
GO
