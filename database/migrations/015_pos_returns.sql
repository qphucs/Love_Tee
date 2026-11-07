-- =====================================================================
-- LoveTee migration 015 - Returns and exchanges at the counter (đổi / trả hàng tại quầy)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 014 (structure v14)
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. pos_returns (TH000001): a return of some lines of a counter invoice, within 7 days of its completion, in the
--      shift of the seller. returned_value = value of the goods given back (their price minus their share of the
--      invoice discount); refund_amount = money given back (cash / bank transfer) after an exchange took its part;
--      exchange_invoice_id = the new invoice of an exchange (the goods taken instead).
--   2. pos_return_lines: invoice line, quantity returned, value of that quantity.
--   3. stock movement type 'pos_return' (returned goods back in stock) and payment method 'exchange' (the part of an
--      exchange invoice paid by the goods given back: no money moves).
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
IF OBJECT_ID('dbo.couple_greetings') IS NULL
BEGIN
    RAISERROR(N'Migration 015 dừng, chưa thay đổi gì: database chưa ở cấu trúc v14. Hãy chạy migrations/014_couple_greetings.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] stock movement type pos_return, payment method exchange';
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_stock_movements_type' AND definition LIKE '%pos_return%')
BEGIN
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_stock_movements_type')
        ALTER TABLE dbo.stock_movements DROP CONSTRAINT CK_stock_movements_type;
    ALTER TABLE dbo.stock_movements ADD CONSTRAINT CK_stock_movements_type CHECK (
        type IN ('import', 'export', 'adjust', 'dispose', 'discontinue', 'pos_sale', 'online_sale', 'cancel_restore', 'pos_return'));
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_payment_transactions_method' AND definition LIKE '%exchange%')
BEGIN
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_payment_transactions_method')
        ALTER TABLE dbo.payment_transactions DROP CONSTRAINT CK_payment_transactions_method;
    ALTER TABLE dbo.payment_transactions ADD CONSTRAINT CK_payment_transactions_method
        CHECK (payment_method IN ('cod', 'cash', 'bank_transfer', 'vnpay', 'momo', 'card_pos', 'wallet', 'exchange'));
END
GO

PRINT N'[2] pos_returns, pos_return_lines';
IF OBJECT_ID('dbo.pos_returns') IS NULL
BEGIN
    CREATE TABLE pos_returns (
        return_id INT IDENTITY(1,1) CONSTRAINT PK_pos_returns PRIMARY KEY,
        return_code AS ('TH' + RIGHT('000000' + CAST(return_id AS VARCHAR(10)), 6)) PERSISTED,
        invoice_id INT NOT NULL,
        shift_id INT NOT NULL,
        staff_id INT NOT NULL,
        returned_value DECIMAL(15,2) NOT NULL,
        refund_amount DECIMAL(15,2) NOT NULL,
        refund_method VARCHAR(20) NULL,
        exchange_invoice_id INT NULL,
        reason NVARCHAR(255) NOT NULL,
        created_by_account_id INT NOT NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_pos_returns_created_at DEFAULT SYSDATETIME(),
        CONSTRAINT FK_pos_returns_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id),
        CONSTRAINT FK_pos_returns_shift FOREIGN KEY (shift_id) REFERENCES pos_shifts(shift_id),
        CONSTRAINT FK_pos_returns_exchange_invoice FOREIGN KEY (exchange_invoice_id) REFERENCES invoices(invoice_id),
        CONSTRAINT FK_pos_returns_account FOREIGN KEY (created_by_account_id) REFERENCES accounts(account_id),
        CONSTRAINT CK_pos_returns_amounts CHECK (returned_value > 0 AND refund_amount >= 0 AND refund_amount <= returned_value),
        CONSTRAINT CK_pos_returns_refund_method CHECK (
            (refund_amount = 0 AND refund_method IS NULL) OR (refund_amount > 0 AND refund_method IN ('cash', 'bank_transfer')))
    );
    CREATE UNIQUE INDEX UX_pos_returns_code ON pos_returns(return_code);
    CREATE INDEX IX_pos_returns_invoice ON pos_returns(invoice_id);
    CREATE INDEX IX_pos_returns_shift ON pos_returns(shift_id);
END
GO
IF OBJECT_ID('dbo.pos_return_lines') IS NULL
BEGIN
    CREATE TABLE pos_return_lines (
        return_line_id INT IDENTITY(1,1) CONSTRAINT PK_pos_return_lines PRIMARY KEY,
        return_id INT NOT NULL,
        invoice_detail_id INT NOT NULL,
        variant_id INT NOT NULL,
        quantity INT NOT NULL,
        returned_value DECIMAL(15,2) NOT NULL,
        CONSTRAINT FK_pos_return_lines_return FOREIGN KEY (return_id) REFERENCES pos_returns(return_id),
        CONSTRAINT FK_pos_return_lines_detail FOREIGN KEY (invoice_detail_id) REFERENCES invoice_details(invoice_detail_id),
        CONSTRAINT FK_pos_return_lines_variant FOREIGN KEY (variant_id) REFERENCES product_variants(variant_id),
        CONSTRAINT CK_pos_return_lines_quantity CHECK (quantity > 0),
        CONSTRAINT CK_pos_return_lines_value CHECK (returned_value >= 0)
    );
    CREATE INDEX IX_pos_return_lines_detail ON pos_return_lines(invoice_detail_id);
END
GO

SET NOEXEC OFF;
PRINT N'Migration 015 finished.';
GO
