-- =====================================================================
-- LoveTee check: stock invariant (read only, changes nothing) - structure v6 (one shop, one stock)
--   inventories.stock_quantity = SUM(stock_movements.change_qty) for every variant
-- Expected result: 0 rows in every query below (see the note of query 3).
--
-- sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -d CouplesClothingDB_Reviewed -i database/checks/stock_invariant.sql
-- =====================================================================
SET NOCOUNT ON;

-- 1. Stock rows that do not match the ledger (a row missing on one side counts as 0)
PRINT N'[1] stock_quantity <> SUM(change_qty)';
SELECT COALESCE(i.variant_id, m.variant_id)      AS variant_id,
       v.sku,
       COALESCE(i.stock_quantity, 0)             AS stock_quantity,
       COALESCE(m.ledger_quantity, 0)            AS ledger_quantity,
       COALESCE(i.stock_quantity, 0) - COALESCE(m.ledger_quantity, 0) AS difference
FROM dbo.inventories i
FULL OUTER JOIN (
    SELECT variant_id, SUM(change_qty) AS ledger_quantity
    FROM dbo.stock_movements
    GROUP BY variant_id
) m ON m.variant_id = i.variant_id
LEFT JOIN dbo.product_variants v ON v.variant_id = COALESCE(i.variant_id, m.variant_id)
WHERE COALESCE(i.stock_quantity, 0) <> COALESCE(m.ledger_quantity, 0)
ORDER BY 1;

-- 2. Negative stock (also refused by the database check and the backend)
PRINT N'[2] negative stock';
SELECT variant_id, stock_quantity
FROM dbo.inventories
WHERE stock_quantity < 0;

-- 3. The last movement of every SKU must leave exactly the current stock (qty_after).
--    Note: movements written before migration 006 keep the quantity of their former place (store / warehouse). A SKU
--    that had stock in several places and has not moved since the migration can appear here; its next movement
--    (sale, receipt, stocktake) writes the shop-wide quantity and it disappears. Query 1 is the invariant.
PRINT N'[3] last qty_after <> stock_quantity';
SELECT i.variant_id, v.sku, i.stock_quantity, last_move.qty_after, last_move.movement_id, last_move.created_at
FROM dbo.inventories i
JOIN dbo.product_variants v ON v.variant_id = i.variant_id
CROSS APPLY (
    SELECT TOP 1 m.qty_after, m.movement_id, m.created_at
    FROM dbo.stock_movements m
    WHERE m.variant_id = i.variant_id
    ORDER BY m.movement_id DESC
) last_move
WHERE last_move.qty_after <> i.stock_quantity;

-- 4. Discontinued SKUs (variant or product inactive) hold no stock: discontinuing writes a 'discontinue' movement
--    of the whole stock, and goods coming back from a cancelled order are written off the same way.
PRINT N'[4] discontinued SKUs with stock';
SELECT v.sku, p.product_code, i.stock_quantity
FROM dbo.inventories i
JOIN dbo.product_variants v ON v.variant_id = i.variant_id
JOIN dbo.products p ON p.product_id = v.product_id
WHERE i.stock_quantity > 0 AND (v.is_active = 0 OR p.is_active = 0);

-- 5. An invoice never takes or gives back the goods of a SKU twice (also enforced by UX_stock_movements_once, migration 012)
PRINT N'[5] duplicated sale / restore movements of an invoice';
SELECT invoice_id, variant_id, type, COUNT(*) AS movements
FROM dbo.stock_movements
WHERE invoice_id IS NOT NULL AND type IN ('online_sale', 'pos_sale', 'cancel_restore')
GROUP BY invoice_id, variant_id, type
HAVING COUNT(*) > 1;
