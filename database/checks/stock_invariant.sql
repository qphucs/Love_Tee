-- =====================================================================
-- LoveTee check: stock invariant (read only, changes nothing)
--   store_inventories.stock_quantity = SUM(stock_movements.change_qty) for every (store_id, variant_id)
-- Expected result: 0 rows in every query below.
--
-- sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -d CouplesClothingDB_Reviewed -i database/checks/stock_invariant.sql
-- =====================================================================
SET NOCOUNT ON;

-- 1. Stock rows that do not match the ledger (a row missing on one side counts as 0)
PRINT N'[1] stock_quantity <> SUM(change_qty)';
SELECT COALESCE(i.store_id, m.store_id)          AS store_id,
       COALESCE(i.variant_id, m.variant_id)      AS variant_id,
       v.sku,
       COALESCE(i.stock_quantity, 0)             AS stock_quantity,
       COALESCE(m.ledger_quantity, 0)            AS ledger_quantity,
       COALESCE(i.stock_quantity, 0) - COALESCE(m.ledger_quantity, 0) AS difference
FROM dbo.store_inventories i
FULL OUTER JOIN (
    SELECT store_id, variant_id, SUM(change_qty) AS ledger_quantity
    FROM dbo.stock_movements
    GROUP BY store_id, variant_id
) m ON m.store_id = i.store_id AND m.variant_id = i.variant_id
LEFT JOIN dbo.product_variants v ON v.variant_id = COALESCE(i.variant_id, m.variant_id)
WHERE COALESCE(i.stock_quantity, 0) <> COALESCE(m.ledger_quantity, 0)
ORDER BY 1, 2;

-- 2. Negative stock (also refused by the backend)
PRINT N'[2] negative stock';
SELECT store_id, variant_id, stock_quantity
FROM dbo.store_inventories
WHERE stock_quantity < 0;

-- 3. The last movement of every SKU must leave exactly the current stock (qty_after)
PRINT N'[3] last qty_after <> stock_quantity';
SELECT i.store_id, i.variant_id, i.stock_quantity, last_move.qty_after, last_move.movement_id
FROM dbo.store_inventories i
CROSS APPLY (
    SELECT TOP 1 m.qty_after, m.movement_id
    FROM dbo.stock_movements m
    WHERE m.store_id = i.store_id AND m.variant_id = i.variant_id
    ORDER BY m.movement_id DESC
) last_move
WHERE last_move.qty_after <> i.stock_quantity;

-- 4. Discontinued SKUs (variant or product inactive) hold no stock: discontinuing writes a 'discontinue' movement
--    of the whole stock, and goods coming back from a cancelled order are written off the same way.
PRINT N'[4] discontinued SKUs with stock';
SELECT i.store_id, v.sku, p.product_code, i.stock_quantity
FROM dbo.store_inventories i
JOIN dbo.product_variants v ON v.variant_id = i.variant_id
JOIN dbo.products p ON p.product_id = v.product_id
WHERE i.stock_quantity > 0 AND (v.is_active = 0 OR p.is_active = 0);
