-- Read-only check of the wallets (changes nothing). Expected result of every query: 0 rows.
-- Run: sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -d CouplesClothingDB_Reviewed -i database/checks/wallet_invariant.sql
SET NOCOUNT ON;

PRINT N'[1] wallet_balance = SUM(wallet_transactions.amount) per customer';
SELECT c.customer_id, c.customer_code, c.wallet_balance, ISNULL(t.ledger, 0) AS ledger,
       c.wallet_balance - ISNULL(t.ledger, 0) AS difference
FROM dbo.customer_profiles c
LEFT JOIN (SELECT customer_id, SUM(amount) AS ledger FROM dbo.wallet_transactions GROUP BY customer_id) t
  ON t.customer_id = c.customer_id
WHERE c.wallet_balance <> ISNULL(t.ledger, 0);

PRINT N'[2] balance_after of the last row = wallet_balance';
SELECT c.customer_id, c.customer_code, c.wallet_balance, last_row.balance_after
FROM dbo.customer_profiles c
CROSS APPLY (SELECT TOP 1 balance_after FROM dbo.wallet_transactions w
             WHERE w.customer_id = c.customer_id ORDER BY w.wallet_transaction_id DESC) last_row
WHERE last_row.balance_after <> c.wallet_balance;

PRINT N'[3] completed top-ups credited exactly once';
SELECT t.topup_id, t.topup_code, t.status, SUM(CASE WHEN w.wallet_transaction_id IS NULL THEN 0 ELSE 1 END) AS credits
FROM dbo.wallet_topups t
LEFT JOIN dbo.wallet_transactions w ON w.reference_type = 'topup' AND w.reference_id = t.topup_id AND w.type = 'topup'
GROUP BY t.topup_id, t.topup_code, t.status
HAVING (t.status = 'completed' AND SUM(CASE WHEN w.wallet_transaction_id IS NULL THEN 0 ELSE 1 END) <> 1)
    OR (t.status <> 'completed' AND SUM(CASE WHEN w.wallet_transaction_id IS NULL THEN 0 ELSE 1 END) <> 0);

PRINT N'[4] withdrawals: one debit; rejected / cancelled ones reversed once';
SELECT d.withdrawal_id, d.withdrawal_code, d.status,
       SUM(CASE WHEN w.type = 'withdraw' THEN 1 ELSE 0 END) AS debits,
       SUM(CASE WHEN w.type = 'withdraw_reversal' THEN 1 ELSE 0 END) AS reversals
FROM dbo.wallet_withdrawals d
LEFT JOIN dbo.wallet_transactions w ON w.reference_type = 'withdrawal' AND w.reference_id = d.withdrawal_id
GROUP BY d.withdrawal_id, d.withdrawal_code, d.status
HAVING SUM(CASE WHEN w.type = 'withdraw' THEN 1 ELSE 0 END) <> 1
    OR SUM(CASE WHEN w.type = 'withdraw_reversal' THEN 1 ELSE 0 END) <> CASE WHEN d.status IN ('rejected', 'cancelled') THEN 1 ELSE 0 END;
