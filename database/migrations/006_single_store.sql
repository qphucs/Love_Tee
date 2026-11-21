-- =====================================================================
-- LoveTee migration 006 - one shop, one stock (no stores / warehouses any more)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 005 (structure v5)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v6
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
-- Run it with every POS shift closed: the script stops (changing nothing) while a shift is open.
--
-- What it does:
--   0. checks: no open POS shift (pos_shifts.closed_at IS NULL)
--   1. store_settings: the one row of shop information (name, phone, email, address, receipt footer),
--      first filled from the first active store that is not a warehouse
--   2. inventories: one stock row per variant = SUM of every store_inventories row of that variant
--      (shelf of the warehouse, else of the first row); the totals are compared before store_inventories is dropped
--   3. store_id dropped from staff_profiles, pos_shifts, invoices, stock_documents, stock_movements (and any other
--      table that has it), with their foreign keys, indexes, defaults and checks; replacement indexes without store_id
--   4. stores dropped once nothing references it
--   5. stock invariant: inventories.stock_quantity = SUM(stock_movements.change_qty) per variant (lists the variants
--      that differ, changes nothing)
-- Codes (PN / PK / PH, invoice codes) and every history row are kept. stock_movements.qty_after of the rows written
-- before this migration keeps the quantity of its former place (history is not rewritten).
-- =====================================================================

USE CouplesClothingDB_Reviewed;
GO
-- Filtered indexes and indexed computed columns need these options (sqlcmd: always pass -I).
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

-- ---------------------------------------------------------------------
-- 0. checks (only while something is left to migrate: a second run never stops here)
-- ---------------------------------------------------------------------
PRINT N'[0] checks';
DECLARE @pending BIT = CASE
    WHEN OBJECT_ID('dbo.stores') IS NOT NULL OR OBJECT_ID('dbo.store_inventories') IS NOT NULL
         OR OBJECT_ID('dbo.store_settings') IS NULL OR OBJECT_ID('dbo.inventories') IS NULL
         OR EXISTS (SELECT 1 FROM sys.columns c JOIN sys.tables t ON t.object_id = c.object_id
                    WHERE c.name = 'store_id' AND t.is_ms_shipped = 0)
    THEN 1 ELSE 0 END;

IF @pending = 1 AND EXISTS (SELECT 1 FROM dbo.pos_shifts WHERE closed_at IS NULL)
BEGIN
    DECLARE @open NVARCHAR(MAX) = N'';
    SELECT @open = @open + N' #' + CAST(s.shift_id AS NVARCHAR(10)) + N' (' + ISNULL(sp.staff_code, N'?')
                   + N', mở lúc ' + CONVERT(NVARCHAR(19), s.opened_at, 120) + N')'
    FROM dbo.pos_shifts s
    LEFT JOIN dbo.staff_profiles sp ON sp.staff_id = s.staff_id
    WHERE s.closed_at IS NULL
    ORDER BY s.shift_id;
    RAISERROR(N'Migration 006 dừng, chưa thay đổi gì: còn ca bán hàng đang mở:%s. Hãy đóng các ca này trên màn hình POS rồi chạy lại.', 16, 1, @open);
    SET NOEXEC ON;
END
ELSE IF @pending = 0
    PRINT N'    nothing left to migrate (already single store)';
ELSE
    PRINT N'    ok: no open POS shift';
GO

-- ---------------------------------------------------------------------
-- 1. store_settings
-- ---------------------------------------------------------------------
PRINT N'[1] store_settings';
IF OBJECT_ID('dbo.store_settings') IS NULL
BEGIN
    CREATE TABLE dbo.store_settings (
        store_settings_id INT NOT NULL CONSTRAINT DF_store_settings_id DEFAULT 1,
        store_name NVARCHAR(100) NOT NULL,
        phone VARCHAR(20) NULL,
        email VARCHAR(255) NULL,
        address NVARCHAR(500) NULL,
        receipt_footer NVARCHAR(255) NULL,
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_store_settings_updated_at DEFAULT GETDATE(),
        updated_by_account_id INT NULL,

        CONSTRAINT PK_store_settings PRIMARY KEY (store_settings_id),
        CONSTRAINT CK_store_settings_single CHECK (store_settings_id = 1),
        CONSTRAINT FK_store_settings_accounts
            FOREIGN KEY (updated_by_account_id) REFERENCES dbo.accounts(account_id)
    );
    PRINT N'    store_settings created';
END
GO
IF NOT EXISTS (SELECT 1 FROM dbo.store_settings)
BEGIN
    IF OBJECT_ID('dbo.stores') IS NOT NULL
        EXEC(N'
            INSERT INTO dbo.store_settings (store_settings_id, store_name, phone, email, address, receipt_footer)
            SELECT TOP 1 1, store_name, phone, NULL, LEFT(address, 500), N''Cảm ơn quý khách. Hẹn gặp lại!''
            FROM dbo.stores
            ORDER BY CASE WHEN is_active = 1 AND is_warehouse = 0 THEN 0 WHEN is_active = 1 THEN 1 ELSE 2 END, store_id;');
    IF NOT EXISTS (SELECT 1 FROM dbo.store_settings)
        INSERT INTO dbo.store_settings (store_settings_id, store_name, receipt_footer)
        VALUES (1, N'LoveTee', N'Cảm ơn quý khách. Hẹn gặp lại!');
    DECLARE @shopName NVARCHAR(100) = (SELECT store_name FROM dbo.store_settings);
    PRINT N'    shop information filled: ' + @shopName;
END
ELSE
    PRINT N'    already up to date';
GO

-- ---------------------------------------------------------------------
-- 2. inventories (one stock row per variant)
-- ---------------------------------------------------------------------
PRINT N'[2] inventories';
IF OBJECT_ID('dbo.inventories') IS NULL
BEGIN
    CREATE TABLE dbo.inventories (
        inventory_id INT IDENTITY(1,1) NOT NULL,
        variant_id INT NOT NULL,
        stock_quantity INT NOT NULL CONSTRAINT DF_inventories_stock_quantity DEFAULT 0,
        shelf_location NVARCHAR(50) NULL,
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_inventories_updated_at DEFAULT GETDATE(),

        CONSTRAINT PK_inventories PRIMARY KEY (inventory_id),
        CONSTRAINT UQ_inventories_variant UNIQUE (variant_id),
        CONSTRAINT FK_inventories_variants
            FOREIGN KEY (variant_id) REFERENCES dbo.product_variants(variant_id),
        CONSTRAINT CK_inventories_stock CHECK (stock_quantity >= 0)
    );
    PRINT N'    inventories created';
END
GO
IF OBJECT_ID('dbo.store_inventories') IS NOT NULL
BEGIN
    BEGIN TRANSACTION;

    IF EXISTS (SELECT 1 FROM dbo.inventories)
    BEGIN
        ROLLBACK TRANSACTION;
        RAISERROR(N'Migration 006 dừng: bảng inventories đã có dữ liệu trong khi store_inventories vẫn còn. Không gộp lần hai; hãy kiểm tra lại hai bảng.', 16, 1);
        SET NOEXEC ON;
        RETURN;
    END

    DECLARE @unitsBefore BIGINT = (SELECT ISNULL(SUM(CAST(stock_quantity AS BIGINT)), 0) FROM dbo.store_inventories);
    DECLARE @variantsBefore INT = (SELECT COUNT(DISTINCT variant_id) FROM dbo.store_inventories);
    DECLARE @multi INT = (SELECT COUNT(*) FROM (SELECT variant_id FROM dbo.store_inventories GROUP BY variant_id HAVING COUNT(*) > 1) x);

    -- shelf: the warehouse's, else the first row that has one
    IF OBJECT_ID('dbo.stores') IS NOT NULL
        EXEC(N'
            INSERT INTO dbo.inventories (variant_id, stock_quantity, shelf_location, updated_at)
            SELECT si.variant_id,
                   SUM(si.stock_quantity),
                   COALESCE(
                       (SELECT TOP 1 w.shelf_location FROM dbo.store_inventories w JOIN dbo.stores s ON s.store_id = w.store_id
                        WHERE w.variant_id = si.variant_id AND s.is_warehouse = 1 AND w.shelf_location IS NOT NULL
                        ORDER BY s.is_active DESC, w.inventory_id),
                       (SELECT TOP 1 f.shelf_location FROM dbo.store_inventories f
                        WHERE f.variant_id = si.variant_id AND f.shelf_location IS NOT NULL ORDER BY f.inventory_id)),
                   GETDATE()
            FROM dbo.store_inventories si
            GROUP BY si.variant_id;');
    ELSE
        EXEC(N'
            INSERT INTO dbo.inventories (variant_id, stock_quantity, shelf_location, updated_at)
            SELECT si.variant_id, SUM(si.stock_quantity),
                   (SELECT TOP 1 f.shelf_location FROM dbo.store_inventories f
                    WHERE f.variant_id = si.variant_id AND f.shelf_location IS NOT NULL ORDER BY f.inventory_id),
                   GETDATE()
            FROM dbo.store_inventories si
            GROUP BY si.variant_id;');

    DECLARE @unitsAfter BIGINT = (SELECT ISNULL(SUM(CAST(stock_quantity AS BIGINT)), 0) FROM dbo.inventories);
    DECLARE @variantsAfter INT = (SELECT COUNT(*) FROM dbo.inventories);
    DECLARE @wrong INT = (
        SELECT COUNT(*) FROM dbo.inventories i
        JOIN (SELECT variant_id, SUM(stock_quantity) AS total FROM dbo.store_inventories GROUP BY variant_id) s
          ON s.variant_id = i.variant_id
        WHERE s.total <> i.stock_quantity);

    IF @unitsAfter <> @unitsBefore OR @variantsAfter <> @variantsBefore OR @wrong <> 0
    BEGIN
        ROLLBACK TRANSACTION;
        RAISERROR(N'Migration 006 dừng, không xoá store_inventories: tổng tồn trước %I64d / sau %I64d, số biến thể trước %d / sau %d, %d biến thể lệch.',
            16, 1, @unitsBefore, @unitsAfter, @variantsBefore, @variantsAfter, @wrong);
        SET NOEXEC ON;
        RETURN;
    END

    DROP TABLE dbo.store_inventories;
    COMMIT TRANSACTION;
    PRINT N'    ' + CAST(@variantsAfter AS NVARCHAR(10)) + N' variants, ' + CAST(@unitsAfter AS NVARCHAR(20))
        + N' units moved (same totals before and after); ' + CAST(@multi AS NVARCHAR(10))
        + N' variants had stock in several places and were added up; store_inventories dropped';
END
ELSE
    PRINT N'    already up to date';
GO

-- ---------------------------------------------------------------------
-- 3. store_id dropped everywhere (constraint / index names are looked up: some were generated by SQL Server)
-- ---------------------------------------------------------------------
PRINT N'[3] store_id columns';
IF EXISTS (SELECT 1 FROM sys.columns c JOIN sys.tables t ON t.object_id = c.object_id
           WHERE c.name = 'store_id' AND t.name <> 'stores' AND t.is_ms_shipped = 0)
BEGIN
    BEGIN TRANSACTION;
    DECLARE @table SYSNAME, @objectId INT, @columnId INT, @sql NVARCHAR(MAX);
    DECLARE tables_with_store CURSOR LOCAL FAST_FORWARD FOR
        SELECT t.name, t.object_id, c.column_id
        FROM sys.columns c JOIN sys.tables t ON t.object_id = c.object_id
        WHERE c.name = 'store_id' AND t.name <> 'stores' AND t.is_ms_shipped = 0
        ORDER BY t.name;
    OPEN tables_with_store;
    FETCH NEXT FROM tables_with_store INTO @table, @objectId, @columnId;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @sql = N'';
        -- foreign keys using the column
        SELECT @sql = @sql + N'ALTER TABLE dbo.' + QUOTENAME(@table) + N' DROP CONSTRAINT ' + QUOTENAME(fk.name) + N'; '
        FROM sys.foreign_keys fk
        WHERE fk.parent_object_id = @objectId
          AND EXISTS (SELECT 1 FROM sys.foreign_key_columns fkc
                      WHERE fkc.constraint_object_id = fk.object_id AND fkc.parent_column_id = @columnId);
        -- indexes and unique constraints containing the column (key or included)
        SELECT @sql = @sql + CASE WHEN i.is_unique_constraint = 1 OR i.is_primary_key = 1
                                  THEN N'ALTER TABLE dbo.' + QUOTENAME(@table) + N' DROP CONSTRAINT ' + QUOTENAME(i.name) + N'; '
                                  ELSE N'DROP INDEX ' + QUOTENAME(i.name) + N' ON dbo.' + QUOTENAME(@table) + N'; ' END
        FROM sys.indexes i
        WHERE i.object_id = @objectId AND i.index_id > 0
          AND EXISTS (SELECT 1 FROM sys.index_columns ic
                      WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.column_id = @columnId);
        -- default and check constraints of the column
        SELECT @sql = @sql + N'ALTER TABLE dbo.' + QUOTENAME(@table) + N' DROP CONSTRAINT ' + QUOTENAME(dc.name) + N'; '
        FROM sys.default_constraints dc
        WHERE dc.parent_object_id = @objectId AND dc.parent_column_id = @columnId;
        SELECT @sql = @sql + N'ALTER TABLE dbo.' + QUOTENAME(@table) + N' DROP CONSTRAINT ' + QUOTENAME(ck.name) + N'; '
        FROM sys.check_constraints ck
        WHERE ck.parent_object_id = @objectId
          AND (ck.parent_column_id = @columnId OR ck.definition LIKE N'%[[]store[_]id]%');
        -- statistics created by hand on the column
        SELECT @sql = @sql + N'DROP STATISTICS dbo.' + QUOTENAME(@table) + N'.' + QUOTENAME(st.name) + N'; '
        FROM sys.stats st
        WHERE st.object_id = @objectId AND st.user_created = 1
          AND EXISTS (SELECT 1 FROM sys.stats_columns sc
                      WHERE sc.object_id = st.object_id AND sc.stats_id = st.stats_id AND sc.column_id = @columnId);

        SET @sql = @sql + N'ALTER TABLE dbo.' + QUOTENAME(@table) + N' DROP COLUMN store_id;';
        EXEC sys.sp_executesql @sql;
        PRINT N'    ' + @table + N'.store_id dropped';
        FETCH NEXT FROM tables_with_store INTO @table, @objectId, @columnId;
    END
    CLOSE tables_with_store;
    DEALLOCATE tables_with_store;
    COMMIT TRANSACTION;
END
ELSE
    PRINT N'    already up to date';
GO
-- the indexes that started with store_id, without it
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_invoices_created' AND object_id = OBJECT_ID('dbo.invoices'))
BEGIN
    CREATE INDEX IX_invoices_created ON dbo.invoices(created_at);
    PRINT N'    IX_invoices_created created';
END
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_stock_documents_created' AND object_id = OBJECT_ID('dbo.stock_documents'))
BEGIN
    CREATE INDEX IX_stock_documents_created ON dbo.stock_documents(created_at);
    PRINT N'    IX_stock_documents_created created';
END
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_stock_movements_variant' AND object_id = OBJECT_ID('dbo.stock_movements'))
BEGIN
    CREATE INDEX IX_stock_movements_variant ON dbo.stock_movements(variant_id, created_at);
    PRINT N'    IX_stock_movements_variant created';
END
GO

-- ---------------------------------------------------------------------
-- 4. stores
-- ---------------------------------------------------------------------
PRINT N'[4] stores';
IF OBJECT_ID('dbo.stores') IS NOT NULL
BEGIN
    BEGIN TRANSACTION;
    DECLARE @dropReferences NVARCHAR(MAX) = N'';
    SELECT @dropReferences = @dropReferences + N'ALTER TABLE dbo.' + QUOTENAME(OBJECT_NAME(fk.parent_object_id))
                             + N' DROP CONSTRAINT ' + QUOTENAME(fk.name) + N'; '
    FROM sys.foreign_keys fk
    WHERE fk.referenced_object_id = OBJECT_ID('dbo.stores') AND fk.parent_object_id <> OBJECT_ID('dbo.stores');
    IF @dropReferences <> N''
        EXEC sys.sp_executesql @dropReferences;
    DROP TABLE dbo.stores;
    COMMIT TRANSACTION;
    PRINT N'    stores dropped';
END
ELSE
    PRINT N'    already up to date';
GO

-- ---------------------------------------------------------------------
-- 5. stock invariant (read only)
-- ---------------------------------------------------------------------
PRINT N'[5] stock invariant: inventories.stock_quantity = SUM(stock_movements.change_qty)';
DECLARE @mismatches INT = (
    SELECT COUNT(*)
    FROM dbo.inventories i
    FULL OUTER JOIN (SELECT variant_id, SUM(change_qty) AS ledger FROM dbo.stock_movements GROUP BY variant_id) m
      ON m.variant_id = i.variant_id
    WHERE ISNULL(i.stock_quantity, 0) <> ISNULL(m.ledger, 0));
IF @mismatches = 0
    PRINT N'    ok: 0 variants differ';
ELSE
BEGIN
    PRINT N'    WARNING: ' + CAST(@mismatches AS NVARCHAR(10)) + N' variants differ from the stock ledger (list below)';
    SELECT COALESCE(i.variant_id, m.variant_id) AS variant_id, v.sku,
           ISNULL(i.stock_quantity, 0) AS stock_quantity, ISNULL(m.ledger, 0) AS ledger_quantity,
           ISNULL(i.stock_quantity, 0) - ISNULL(m.ledger, 0) AS difference
    FROM dbo.inventories i
    FULL OUTER JOIN (SELECT variant_id, SUM(change_qty) AS ledger FROM dbo.stock_movements GROUP BY variant_id) m
      ON m.variant_id = i.variant_id
    LEFT JOIN dbo.product_variants v ON v.variant_id = COALESCE(i.variant_id, m.variant_id)
    WHERE ISNULL(i.stock_quantity, 0) <> ISNULL(m.ledger, 0)
    ORDER BY 1;
END
GO

SET NOEXEC OFF;
GO
IF OBJECT_ID('dbo.stores') IS NOT NULL OR OBJECT_ID('dbo.store_inventories') IS NOT NULL OR OBJECT_ID('dbo.inventories') IS NULL
    PRINT N'Migration 006 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 006 finished. Check the stock with database/checks/stock_invariant.sql (expected: 0 rows).';
GO
