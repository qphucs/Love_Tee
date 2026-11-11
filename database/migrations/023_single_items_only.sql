-- =====================================================================
-- LoveTee migration 023 - every product is bought one by one (no more "Mua cặp")
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 022 (structure v22)
-- Result : same structure (data only)
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   The lines of a pair still in a cart become ordinary lines: one line per customer and variant, quantities added
--   (a shirt already in the cart on its own takes the quantity of the pair lines). The price of every line is now the
--   price of its variant times the quantity.
-- Nothing else changes: products.allow_pair, products.pair_price and invoice_details.pair_group_id keep their values
-- (older orders keep the prices they were sold at); the application no longer reads them.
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
IF COL_LENGTH('dbo.cart_items', 'pair_group_id') IS NULL
BEGIN
    RAISERROR(N'Migration 023 dừng, chưa thay đổi gì: database chưa có cart_items.pair_group_id. Hãy chạy migrations/020_buy_as_pair.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] cart_items: lines of a pair become single lines';
IF EXISTS (SELECT 1 FROM dbo.cart_items WHERE pair_group_id IS NOT NULL)
BEGIN
    BEGIN TRANSACTION;

    -- the lines of a customer and variant that has a pair line among them
    SELECT cart_item_id, customer_id, variant_id, quantity,
           SUM(quantity) OVER (PARTITION BY customer_id, variant_id) AS total,
           ROW_NUMBER() OVER (PARTITION BY customer_id, variant_id ORDER BY cart_item_id) AS position
    INTO #merge
    FROM dbo.cart_items c
    WHERE c.variant_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM dbo.cart_items p
                  WHERE p.customer_id = c.customer_id AND p.variant_id = c.variant_id AND p.pair_group_id IS NOT NULL);

    -- the oldest line keeps the total quantity, the others are removed
    UPDATE c SET c.quantity = m.total, c.pair_group_id = NULL, c.updated_at = SYSDATETIME()
    FROM dbo.cart_items c JOIN #merge m ON m.cart_item_id = c.cart_item_id
    WHERE m.position = 1;

    DELETE c
    FROM dbo.cart_items c JOIN #merge m ON m.cart_item_id = c.cart_item_id
    WHERE m.position > 1;

    DROP TABLE #merge;

    -- a pair line without variant (should not happen) becomes a single line
    UPDATE dbo.cart_items SET pair_group_id = NULL WHERE pair_group_id IS NOT NULL;

    COMMIT TRANSACTION;
END
GO

SET NOEXEC OFF;
GO
IF EXISTS (SELECT 1 FROM dbo.cart_items WHERE pair_group_id IS NOT NULL)
    PRINT N'Migration 023 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 023 finished.';
GO
