-- =====================================================================
-- LoveTee migration 041 - gộp voucher gắp gấu thành voucher mẫu
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 040
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
-- Trước đây mỗi lần khách gắp trúng, hệ thống tạo một voucher riêng mã GAP-<20 ký tự> (usage_limit 1), làm danh sách
-- voucher của admin đầy mã rác. Từ bản này mỗi giải là MỘT voucher mẫu dùng chung, riêng tư, không giới hạn tổng lượt:
--   GAPGAU-10K, GAPGAU-20K, GAPGAU-50K (giảm tiền, đơn từ 200.000đ), GAPGAU-QUA-<variant_id> (quà tặng).
-- Khách trúng được một dòng customer_vouchers của voucher mẫu, hạn 7 ngày, dùng một lần.
-- Script này:
--   1. tạo voucher mẫu cho từng nhóm voucher GAP- cũ (chưa có thì tạo),
--   2. cộng used_count của voucher cũ vào voucher mẫu,
--   3. chuyển customer_vouchers và invoice_vouchers sang voucher mẫu (hạn của từng khách giữ nguyên),
--   4. xoá các voucher GAP- cũ.
-- Voucher quà GAP- đã tắt và không còn món quà (gift_variant_id NULL) được để nguyên.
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

BEGIN TRANSACTION;

IF OBJECT_ID('tempdb..#gap_map') IS NOT NULL DROP TABLE #gap_map;

-- old GAP- voucher -> code of its prize voucher
SELECT v.voucher_id AS old_id,
       CASE WHEN v.discount_type = 'gift' THEN CONCAT('GAPGAU-QUA-', v.gift_variant_id)
            ELSE CONCAT('GAPGAU-', CAST(v.discount_value / 1000 AS INT), 'K') END AS new_code,
       v.discount_type, v.discount_value, v.min_invoice_value, v.gift_variant_id, v.title, v.start_date, v.used_count
INTO #gap_map
FROM dbo.vouchers v
WHERE v.code LIKE 'GAP-%'
  AND (v.discount_type = 'fixed' OR (v.discount_type = 'gift' AND v.gift_variant_id IS NOT NULL));

-- 1. prize vouchers that do not exist yet
INSERT INTO dbo.vouchers (code, title, discount_type, discount_value, min_invoice_value, max_discount_amount, usage_limit,
                          used_count, is_couple_only, start_date, end_date, is_active, is_public, channel, first_order_only,
                          gift_variant_id, gift_quantity)
SELECT m.new_code,
       CASE WHEN MIN(m.discount_type) = 'gift' THEN MIN(m.title)
            ELSE CONCAT(N'Gắp gấu LoveTee - giảm ', CAST(MIN(m.discount_value) / 1000 AS INT), N'K') END,
       MIN(m.discount_type), MIN(m.discount_value), MAX(m.min_invoice_value), NULL, 0,
       0, 0, MIN(m.start_date), '2099-12-31T23:59:00', 1, 0, 'all', 0,
       MIN(m.gift_variant_id), CASE WHEN MIN(m.discount_type) = 'gift' THEN 1 END
FROM #gap_map m
WHERE NOT EXISTS (SELECT 1 FROM dbo.vouchers t WHERE t.code = m.new_code)
GROUP BY m.new_code;

-- 2. uses of the old vouchers now count on the prize voucher
UPDATE t SET t.used_count = t.used_count + s.used
FROM dbo.vouchers t
JOIN (SELECT new_code, SUM(used_count) AS used FROM #gap_map GROUP BY new_code) s ON s.new_code = t.code;

-- 3. wallets and invoices point to the prize voucher (each customer's expires_at stays)
UPDATE cv SET cv.voucher_id = t.voucher_id
FROM dbo.customer_vouchers cv
JOIN #gap_map m ON m.old_id = cv.voucher_id
JOIN dbo.vouchers t ON t.code = m.new_code;

UPDATE iv SET iv.voucher_id = t.voucher_id
FROM dbo.invoice_vouchers iv
JOIN #gap_map m ON m.old_id = iv.voucher_id
JOIN dbo.vouchers t ON t.code = m.new_code;

-- 4. the old one-off vouchers
DELETE v FROM dbo.vouchers v JOIN #gap_map m ON m.old_id = v.voucher_id;

DECLARE @merged INT = (SELECT COUNT(*) FROM #gap_map);
DROP TABLE #gap_map;

COMMIT TRANSACTION;

PRINT CONCAT(N'Migration 041 xong: gộp ', @merged, N' voucher GAP- vào voucher mẫu GAPGAU-');
GO
