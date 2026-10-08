-- =====================================================================
-- LoveTee migration 004 - three roles (customer / staff / admin) and the stock ledger
-- Target : CouplesClothingDB_Reviewed after migrations 001, 002 and 003
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v4
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1+2. accounts.role, in one transaction: the old CK_accounts_role (which does not accept 'staff') is dropped,
--        the data is converted (manager -> admin, pos_staff -> staff), then the new CK_accounts_role
--        ('customer', 'admin', 'staff') is added — data first, new constraint after, nothing half done on error
--   3. stock_movements: one row per change of store_inventories.stock_quantity
--   4. pos_shifts: at most one open shift per staff member (UX_pos_shifts_staff_open)
--   5. report staff accounts without a staff profile or without a store (WARNING only, nothing changed)
--   6. opening balance: one 'import' movement per existing stock row that has no movement yet
--      (by the first admin account), so the history of every SKU starts from its current stock
-- Tokens issued before the migration carry the old role and are refused by the backend (sign in again).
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
-- 1+2. accounts.role data and CK_accounts_role (one transaction)
-- ---------------------------------------------------------------------
PRINT N'[1] accounts.role: manager -> admin, pos_staff -> staff';
BEGIN TRANSACTION;
-- the old constraint (customer, admin, manager, pos_staff) would refuse the value 'staff'
IF EXISTS (SELECT 1 FROM sys.check_constraints
           WHERE name = 'CK_accounts_role' AND parent_object_id = OBJECT_ID('dbo.accounts')
             AND (definition LIKE '%manager%' OR definition LIKE '%pos[_]staff%'))
BEGIN
    ALTER TABLE dbo.accounts DROP CONSTRAINT CK_accounts_role;
    PRINT N'    old CK_accounts_role dropped';
END
UPDATE dbo.accounts SET role = 'admin', updated_at = SYSDATETIME() WHERE role = 'manager';
PRINT N'    ' + CAST(@@ROWCOUNT AS NVARCHAR(20)) + N' manager account(s) -> admin';
UPDATE dbo.accounts SET role = 'staff', updated_at = SYSDATETIME() WHERE role = 'pos_staff';
PRINT N'    ' + CAST(@@ROWCOUNT AS NVARCHAR(20)) + N' pos_staff account(s) -> staff';
PRINT N'[2] CK_accounts_role';
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE name = 'CK_accounts_role' AND parent_object_id = OBJECT_ID('dbo.accounts'))
BEGIN
    ALTER TABLE dbo.accounts ADD CONSTRAINT CK_accounts_role CHECK (role IN ('customer', 'admin', 'staff'));
    PRINT N'    CK_accounts_role: customer, admin, staff';
END
ELSE
    PRINT N'    already up to date';
COMMIT TRANSACTION;
GO

-- ---------------------------------------------------------------------
-- 3. stock_movements
-- ---------------------------------------------------------------------
PRINT N'[3] stock_movements';
IF OBJECT_ID('dbo.stock_movements', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.stock_movements (
        movement_id INT IDENTITY(1,1) PRIMARY KEY,
        store_id INT NOT NULL,
        variant_id INT NOT NULL,
        change_qty INT NOT NULL,
        qty_after INT NOT NULL,
        type VARCHAR(20) NOT NULL,
        reason NVARCHAR(255) NULL,
        invoice_id INT NULL,
        created_by_account_id INT NOT NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_stock_movements_created_at DEFAULT SYSDATETIME(),

        CONSTRAINT FK_stock_movements_stores
            FOREIGN KEY (store_id) REFERENCES dbo.stores(store_id),
        CONSTRAINT FK_stock_movements_variants
            FOREIGN KEY (variant_id) REFERENCES dbo.product_variants(variant_id),
        CONSTRAINT FK_stock_movements_invoices
            FOREIGN KEY (invoice_id) REFERENCES dbo.invoices(invoice_id),
        CONSTRAINT FK_stock_movements_accounts
            FOREIGN KEY (created_by_account_id) REFERENCES dbo.accounts(account_id),
        CONSTRAINT CK_stock_movements_type CHECK (
            type IN ('import', 'adjust', 'pos_sale', 'online_sale', 'cancel_restore')
        ),
        CONSTRAINT CK_stock_movements_qty CHECK (change_qty <> 0 AND qty_after >= 0)
    );
    PRINT N'    table created';
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_stock_movements_store_variant'
               AND object_id = OBJECT_ID('dbo.stock_movements'))
    CREATE INDEX IX_stock_movements_store_variant ON dbo.stock_movements(store_id, variant_id, created_at);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_stock_movements_invoice'
               AND object_id = OBJECT_ID('dbo.stock_movements'))
    CREATE INDEX IX_stock_movements_invoice ON dbo.stock_movements(invoice_id) WHERE invoice_id IS NOT NULL;
GO

-- ---------------------------------------------------------------------
-- 4. pos_shifts: one open shift per staff member
-- ---------------------------------------------------------------------
PRINT N'[4] pos_shifts: one open shift per staff member';
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_pos_shifts_staff_open'
               AND object_id = OBJECT_ID('dbo.pos_shifts'))
BEGIN
    IF EXISTS (SELECT staff_id FROM dbo.pos_shifts WHERE closed_at IS NULL GROUP BY staff_id HAVING COUNT(*) > 1)
        PRINT N'    WARNING: some staff members have several open shifts. UX_pos_shifts_staff_open was NOT added. '
            + N'Close the extra shifts (closed_at) and run the script again.';
    ELSE
    BEGIN
        CREATE UNIQUE INDEX UX_pos_shifts_staff_open ON dbo.pos_shifts(staff_id) WHERE closed_at IS NULL;
        PRINT N'    UX_pos_shifts_staff_open added';
    END
END
GO

-- ---------------------------------------------------------------------
-- 5. staff accounts must have a staff profile with a store (reported only)
-- ---------------------------------------------------------------------
PRINT N'[5] staff accounts without a staff profile or a store';
DECLARE @missing INT = (
    SELECT COUNT(*) FROM dbo.accounts a
    LEFT JOIN dbo.staff_profiles s ON s.account_id = a.account_id
    WHERE a.role = 'staff' AND a.deleted_at IS NULL AND (s.staff_id IS NULL OR s.store_id IS NULL));
IF @missing > 0
    PRINT N'    WARNING: ' + CAST(@missing AS NVARCHAR(20)) + N' staff account(s) have no staff profile or no store: '
        + N'they cannot sell or manage stock until an admin assigns a store (Admin > Nhân viên).';
ELSE
    PRINT N'    OK';
GO

-- ---------------------------------------------------------------------
-- 6. opening balance of the stock ledger
-- ---------------------------------------------------------------------
PRINT N'[6] stock_movements opening balance';
DECLARE @admin INT = (SELECT TOP 1 account_id FROM dbo.accounts WHERE role = 'admin' AND deleted_at IS NULL ORDER BY account_id);
IF @admin IS NULL
    PRINT N'    WARNING: no admin account, opening balance skipped';
ELSE
BEGIN
    INSERT INTO dbo.stock_movements (store_id, variant_id, change_qty, qty_after, type, reason, created_by_account_id, created_at)
    SELECT i.store_id, i.variant_id, i.stock_quantity, i.stock_quantity, 'import', N'Số dư đầu kỳ (trước khi có sổ kho)', @admin,
           CAST(SWITCHOFFSET(SYSDATETIMEOFFSET(), '+07:00') AS DATETIME2(0))
    FROM dbo.store_inventories i
    WHERE i.stock_quantity > 0
      AND NOT EXISTS (SELECT 1 FROM dbo.stock_movements m WHERE m.store_id = i.store_id AND m.variant_id = i.variant_id);
    PRINT N'    ' + CAST(@@ROWCOUNT AS NVARCHAR(20)) + N' opening row(s)';
END
GO

PRINT N'Migration 004 finished.';
GO
