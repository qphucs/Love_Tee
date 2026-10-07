-- =====================================================================
-- LoveTee - demo data for Love Reward (structure v3, after migration 003)
-- Inserts only missing rows (safe to run more than once). Do NOT run on production data.
--
-- Vouchers given by milestones (couple only, not public, no usage limit, valid until end of 2027):
--   LOVE100 5% max 50.000 | LOVE365 10% max 100.000 | LOVE500 12% max 150.000 | LOVE1000 20% max 300.000
-- Milestones: 100 / 365 / 500 / 1000 days -> the vouchers above (valid 30 days after claiming),
--   200 days -> +200 couple points, 730 days -> gift handled by the shop.
-- Public codes LOVE10 / FREESHIP (backend data.sql) are kept valid until end of 2027 for testing.
-- Customers without a couple, to try invitations (password 123456):
--   love.minh@lovetee.demo (0966100001) | love.lan@lovetee.demo (0966100002) | love.khoa@lovetee.demo (0966100003)
-- The couple "Anh & Hiền" (cus1 / cus2, together since 2023-01-01) comes from backend data.sql and
-- reaches every milestone above.
-- =====================================================================

USE CouplesClothingDB_Reviewed;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;

IF COL_LENGTH('dbo.vouchers', 'is_public') IS NULL OR COL_LENGTH('dbo.milestones', 'reward_points') IS NULL
BEGIN
    RAISERROR(N'STOP: run database/migrations/003_love_reward.sql first.', 16, 1);
    SET NOEXEC ON;
END
GO

BEGIN TRANSACTION;

-- ---------------------------------------------------------------- milestone vouchers
INSERT INTO vouchers (code, title, discount_type, discount_value, min_invoice_value, max_discount_amount,
                      usage_limit, used_count, is_couple_only, start_date, end_date, is_active, is_public)
SELECT v.code, v.title, 'percent', v.percent_off, 0, v.max_discount, 0, 0, 1,
       '2026-01-01', '2027-12-31 23:59:59', 1, 0
FROM (VALUES
    ('LOVE100',  N'Quà 100 ngày yêu - giảm 5%',   5,  50000),
    ('LOVE365',  N'Quà 1 năm yêu - giảm 10%',     10, 100000),
    ('LOVE500',  N'Quà 500 ngày yêu - giảm 12%',  12, 150000),
    ('LOVE1000', N'Quà 1000 ngày yêu - giảm 20%', 20, 300000)
) AS v(code, title, percent_off, max_discount)
WHERE NOT EXISTS (SELECT 1 FROM vouchers x WHERE x.code = v.code);

-- Public demo codes (a new v3 install gets them from backend data.sql with is_public = 0).
UPDATE vouchers SET is_public = 1 WHERE code IN ('LOVE10', 'FREESHIP') AND is_public = 0;
UPDATE vouchers SET end_date = '2027-12-31 23:59:59'
WHERE code IN ('LOVE10', 'FREESHIP') AND end_date < '2027-12-31 23:59:59';

-- ---------------------------------------------------------------- milestones
-- Skipped when an active milestone with the same number of days already exists (UX_milestones_required_days_active).
INSERT INTO milestones (milestone_name, required_days, reward_type, voucher_id, description, is_active,
                        voucher_valid_days, reward_points)
SELECT v.milestone_name, v.required_days, v.reward_type, vo.voucher_id, v.description, 1,
       v.valid_days, v.reward_points
FROM (VALUES
    (N'100 ngày yêu',        100,  'voucher', 'LOVE100',  N'Kỷ niệm 100 ngày bên nhau',                 30,   NULL),
    (N'200 ngày bên nhau',   200,  'points',  NULL,       N'Cộng 200 điểm chung cho cặp đôi',           NULL, 200),
    (N'1 năm yêu nhau',      365,  'voucher', 'LOVE365',  N'Tròn một năm yêu nhau',                     30,   NULL),
    (N'500 ngày yêu',        500,  'voucher', 'LOVE500',  N'Nửa chặng đường nghìn ngày',                30,   NULL),
    (N'2 năm - quà tặng',    730,  'gift',    NULL,       N'Shop gửi tặng cặp móc khóa khắc tên',       NULL, NULL),
    (N'1000 ngày yêu',       1000, 'voucher', 'LOVE1000', N'Một nghìn ngày thương nhau',                30,   NULL)
) AS v(milestone_name, required_days, reward_type, voucher_code, description, valid_days, reward_points)
LEFT JOIN vouchers vo ON vo.code = v.voucher_code
WHERE NOT EXISTS (SELECT 1 FROM milestones m WHERE m.milestone_name = v.milestone_name)
  AND NOT EXISTS (SELECT 1 FROM milestones m WHERE m.required_days = v.required_days AND m.is_active = 1);

-- ---------------------------------------------------------------- customers without a couple
-- BCrypt of '123456' (same as backend/src/main/resources/data.sql)
DECLARE @passwordHash VARCHAR(255) = '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK';

INSERT INTO accounts (email, password_hash, role, status)
SELECT v.email, @passwordHash, 'customer', 'active'
FROM (VALUES ('love.minh@lovetee.demo'), ('love.lan@lovetee.demo'), ('love.khoa@lovetee.demo')) AS v(email)
WHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.email = v.email);

INSERT INTO customer_profiles (account_id, customer_code, full_name, phone, email, gender, total_points)
SELECT a.account_id, v.customer_code, v.full_name, v.phone, v.email, v.gender, 0
FROM (VALUES
    ('love.minh@lovetee.demo', 'CUSLOVE01', N'Đặng Văn Minh', '0966100001', 'male'),
    ('love.lan@lovetee.demo',  'CUSLOVE02', N'Ngô Thị Lan',   '0966100002', 'female'),
    ('love.khoa@lovetee.demo', 'CUSLOVE03', N'Bùi Anh Khoa',  '0966100003', 'male')
) AS v(email, customer_code, full_name, phone, gender)
JOIN accounts a ON a.email = v.email
WHERE NOT EXISTS (SELECT 1 FROM customer_profiles c WHERE c.customer_code = v.customer_code)
  AND NOT EXISTS (SELECT 1 FROM customer_profiles c WHERE c.phone = v.phone);

COMMIT TRANSACTION;
PRINT N'Love Reward demo data ready.';
GO
SET NOEXEC OFF;
GO
