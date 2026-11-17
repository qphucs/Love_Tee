-- =====================================================================
-- LoveTee - Love Day demo reset (structure v3: new install script or migration 003_love_day.sql)
--
-- CHỈ DÙNG CHO DATABASE DEMO / TEST. Script XOÁ các cặp đôi (và cột mốc, voucher cột mốc, nhật ký điểm, thông báo
-- Love Day) của các khách demo dưới đây rồi seed lại đúng trạng thái ban đầu. Hoá đơn và yêu cầu custom của họ được
-- giữ lại (chỉ bỏ liên kết couple_id); cặp "Anh & Hiền" giữ nguyên couple_id để hoá đơn cũ vẫn trỏ đúng.
-- Chạy bất cứ lúc nào cần demo lại: cặp "Tuấn & Vy" lại cách mốc 100 ngày đúng 3 phút, lời mời "Minh & Lan" mới 7 ngày.
--
-- Khách demo (mật khẩu 123456):
--   cus1@gmail.com (CUS001 Nguyễn Trọng Anh) + cus2@gmail.com (CUS002 Phạm Thu Hiền) -> "Anh & Hiền", ghép đôi 01/01/2023 20:15:30
--   love.tuan@lovetee.demo (Lê Minh Tuấn) + love.vy@lovetee.demo (Trần Thảo Vy)      -> "Tuấn & Vy", sắp đạt mốc 100 ngày
--   love.minh@lovetee.demo (Đặng Văn Minh) mời love.lan@lovetee.demo (Ngô Thị Lan)    -> "Minh & Lan", đang chờ trả lời
--   love.khoa@lovetee.demo (Bùi Anh Khoa)                                              -> chưa có cặp
--
-- Chạy: sqlcmd -S localhost -U sa -P <mật khẩu> -f 65001 -I -i database\seed_love_day_reset.sql
-- (-f 65001: đọc file UTF-8; -I: QUOTED_IDENTIFIER ON, cần cho các filtered index) hoặc mở bằng SSMS rồi Execute.
-- =====================================================================

USE CouplesClothingDB_Reviewed;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
SET NOCOUNT ON;

IF COL_LENGTH('dbo.couples', 'paired_at') IS NULL OR COL_LENGTH('dbo.milestones', 'reward_points') IS NULL
   OR COL_LENGTH('dbo.couple_milestone_rewards', 'fulfilled_at') IS NULL OR COL_LENGTH('dbo.vouchers', 'is_public') IS NULL
BEGIN
    RAISERROR(N'STOP: database chưa có cấu trúc Love Day v3. Hãy chạy database/migrations/003_love_day.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

SET XACT_ABORT ON;
BEGIN TRANSACTION;

DECLARE @now DATETIME2(0) = CAST(SWITCHOFFSET(SYSDATETIMEOFFSET(), '+07:00') AS DATETIME2(0));
-- BCrypt of '123456' (same as backend/src/main/resources/data.sql)
DECLARE @passwordHash VARCHAR(255) = '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK';

-- ---------------------------------------------------------------- demo accounts & customers
INSERT INTO accounts (email, password_hash, role, status)
SELECT v.email, @passwordHash, 'customer', 'active'
FROM (VALUES ('cus1@gmail.com'), ('cus2@gmail.com'), ('love.minh@lovetee.demo'), ('love.lan@lovetee.demo'),
             ('love.khoa@lovetee.demo'), ('love.tuan@lovetee.demo'), ('love.vy@lovetee.demo')) AS v(email)
WHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.email = v.email);

INSERT INTO customer_profiles (account_id, customer_code, full_name, phone, email, gender, total_points)
SELECT a.account_id, v.customer_code, v.full_name, v.phone, v.email, v.gender, 0
FROM (VALUES
    ('cus1@gmail.com',         'CUS001',    N'Nguyễn Trọng Anh', '0901234567', 'male'),
    ('cus2@gmail.com',         'CUS002',    N'Phạm Thu Hiền',    '0901234568', 'female'),
    ('love.minh@lovetee.demo', 'CUSLOVE01', N'Đặng Văn Minh',    '0966100001', 'male'),
    ('love.lan@lovetee.demo',  'CUSLOVE02', N'Ngô Thị Lan',      '0966100002', 'female'),
    ('love.khoa@lovetee.demo', 'CUSLOVE03', N'Bùi Anh Khoa',     '0966100003', 'male'),
    ('love.tuan@lovetee.demo', 'CUSLOVE04', N'Lê Minh Tuấn',     '0966100004', 'male'),
    ('love.vy@lovetee.demo',   'CUSLOVE05', N'Trần Thảo Vy',     '0966100005', 'female')
) AS v(email, customer_code, full_name, phone, gender)
JOIN accounts a ON a.email = v.email
WHERE NOT EXISTS (SELECT 1 FROM customer_profiles c WHERE c.customer_code = v.customer_code)
  AND NOT EXISTS (SELECT 1 FROM customer_profiles c WHERE c.phone = v.phone);

DECLARE @anh INT  = (SELECT customer_id FROM customer_profiles WHERE customer_code = 'CUS001');
DECLARE @hien INT = (SELECT customer_id FROM customer_profiles WHERE customer_code = 'CUS002');
DECLARE @minh INT = (SELECT customer_id FROM customer_profiles WHERE customer_code = 'CUSLOVE01');
DECLARE @lan INT  = (SELECT customer_id FROM customer_profiles WHERE customer_code = 'CUSLOVE02');
DECLARE @khoa INT = (SELECT customer_id FROM customer_profiles WHERE customer_code = 'CUSLOVE03');
DECLARE @tuan INT = (SELECT customer_id FROM customer_profiles WHERE customer_code = 'CUSLOVE04');
DECLARE @vy INT   = (SELECT customer_id FROM customer_profiles WHERE customer_code = 'CUSLOVE05');
IF @anh IS NULL OR @hien IS NULL OR @minh IS NULL OR @lan IS NULL OR @khoa IS NULL OR @tuan IS NULL OR @vy IS NULL
    THROW 50001, N'Thiếu khách demo (mã hoặc số điện thoại đang được khách khác dùng).', 1;

DECLARE @demo TABLE (customer_id INT PRIMARY KEY);
INSERT INTO @demo VALUES (@anh), (@hien), (@minh), (@lan), (@khoa), (@tuan), (@vy);
DECLARE @demoAccounts TABLE (account_id INT PRIMARY KEY);
INSERT INTO @demoAccounts SELECT account_id FROM customer_profiles WHERE customer_id IN (SELECT customer_id FROM @demo) AND account_id IS NOT NULL;

-- ---------------------------------------------------------------- vouchers & milestones (only missing rows)
INSERT INTO vouchers (code, title, discount_type, discount_value, min_invoice_value, max_discount_amount,
                      usage_limit, used_count, is_couple_only, start_date, end_date, is_active, is_public)
SELECT v.code, v.title, v.discount_type, v.discount_value, v.min_value, v.max_discount, v.usage_limit, 0,
       v.couple_only, '2023-01-01', '2027-12-31 23:59:59', 1, v.is_public
FROM (VALUES
    ('LOVE10',   N'Giảm 10% đơn từ 500k',         'percent',       10,    500000, 100000, 100, 0, 1),
    ('FREESHIP', N'Freeship 30k',                 'free_shipping', 30000, 200000, 30000,  500, 0, 1),
    ('LOVE100',  N'Quà 100 ngày yêu - giảm 5%',   'percent',       5,     0,      50000,  0,   1, 0),
    ('LOVE365',  N'Quà 1 năm yêu - giảm 10%',     'percent',       10,    0,      100000, 0,   1, 0),
    ('LOVE500',  N'Quà 500 ngày yêu - giảm 12%',  'percent',       12,    0,      150000, 0,   1, 0),
    ('LOVE1000', N'Quà 1000 ngày yêu - giảm 20%', 'percent',       20,    0,      300000, 0,   1, 0)
) AS v(code, title, discount_type, discount_value, min_value, max_discount, usage_limit, couple_only, is_public)
WHERE NOT EXISTS (SELECT 1 FROM vouchers x WHERE x.code = v.code);
-- demo vouchers stay valid for the demo (an older data.sql gave LOVE10 / FREESHIP only one month)
UPDATE vouchers SET end_date = '2027-12-31 23:59:59'
WHERE code IN ('LOVE10', 'FREESHIP', 'LOVE100', 'LOVE365', 'LOVE500', 'LOVE1000') AND end_date < '2027-12-31 23:59:59';

INSERT INTO milestones (milestone_name, required_days, reward_type, voucher_id, description, is_active, reward_points)
SELECT v.milestone_name, v.required_days, v.reward_type, vo.voucher_id, v.description, 1, v.reward_points
FROM (VALUES
    (N'100 ngày yêu',      100,  'voucher', 'LOVE100',  N'Kỷ niệm 100 ngày bên nhau',       NULL),
    (N'200 ngày bên nhau', 200,  'points',  NULL,       N'Cộng 200 điểm chung cho cặp đôi', 200),
    (N'1 năm yêu nhau',    365,  'voucher', 'LOVE365',  N'Tròn một năm yêu nhau',           NULL),
    (N'500 ngày yêu',      500,  'voucher', 'LOVE500',  N'Nửa chặng đường nghìn ngày',      NULL),
    (N'2 năm - quà tặng',  730,  'gift',    NULL,       N'Shop tặng cặp móc khóa khắc tên', NULL),
    (N'1000 ngày yêu',     1000, 'voucher', 'LOVE1000', N'Một nghìn ngày thương nhau',      NULL)
) AS v(milestone_name, required_days, reward_type, voucher_code, description, reward_points)
LEFT JOIN vouchers vo ON vo.code = v.voucher_code
WHERE (v.voucher_code IS NULL OR vo.voucher_id IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM milestones m WHERE m.required_days = v.required_days AND m.is_active = 1);

-- ---------------------------------------------------------------- remove the Love Day data of the demo customers
DECLARE @ah INT = (SELECT TOP 1 couple_id FROM couples WHERE couple_name = N'Anh & Hiền' AND owner_customer_id = @anh ORDER BY couple_id);
DECLARE @couples TABLE (couple_id INT PRIMARY KEY);
INSERT INTO @couples
SELECT couple_id FROM couples
WHERE owner_customer_id IN (SELECT customer_id FROM @demo)
   OR partner_customer_id IN (SELECT customer_id FROM @demo)
   OR invited_customer_id IN (SELECT customer_id FROM @demo);
IF @ah IS NOT NULL AND NOT EXISTS (SELECT 1 FROM @couples WHERE couple_id = @ah) INSERT INTO @couples VALUES (@ah);

DECLARE @milestoneVouchers TABLE (customer_voucher_id INT PRIMARY KEY);
INSERT INTO @milestoneVouchers
SELECT customer_voucher_id FROM customer_vouchers
WHERE milestone_id IS NOT NULL AND couple_id IN (SELECT couple_id FROM @couples);

UPDATE invoice_vouchers SET customer_voucher_id = NULL
WHERE customer_voucher_id IN (SELECT customer_voucher_id FROM @milestoneVouchers);
UPDATE couple_milestone_rewards SET customer_voucher_id = NULL WHERE couple_id IN (SELECT couple_id FROM @couples);
DELETE FROM customer_vouchers WHERE customer_voucher_id IN (SELECT customer_voucher_id FROM @milestoneVouchers);
DELETE FROM couple_milestone_rewards WHERE couple_id IN (SELECT couple_id FROM @couples);
DELETE FROM couple_point_logs WHERE couple_id IN (SELECT couple_id FROM @couples);

-- every couple except "Anh & Hiền" is removed; invoices and custom requests stay, without the couple link
UPDATE invoices SET couple_id = NULL WHERE couple_id IN (SELECT couple_id FROM @couples WHERE couple_id <> ISNULL(@ah, 0));
UPDATE custom_requests SET couple_id = NULL WHERE couple_id IN (SELECT couple_id FROM @couples WHERE couple_id <> ISNULL(@ah, 0));
DELETE FROM couple_wishlists WHERE couple_id IN (SELECT couple_id FROM @couples WHERE couple_id <> ISNULL(@ah, 0));
DELETE FROM couples WHERE couple_id IN (SELECT couple_id FROM @couples WHERE couple_id <> ISNULL(@ah, 0));

-- Love Day notifications of the demo customers, and the staff notices about their gifts
DELETE FROM notifications
WHERE account_id IN (SELECT account_id FROM @demoAccounts)
  AND (type = 'milestone_reward' OR ref_type = 'customer_voucher'
       OR (type = 'system' AND (title LIKE N'%ghép đôi%' OR title LIKE N'%cặp đôi%' OR title LIKE N'Quà % đã được trao')));
DELETE FROM notifications WHERE type = 'system' AND (title LIKE N'Couple Anh & Hiền nhận quà %' OR title LIKE N'Couple Tuấn & Vy nhận quà %');

-- fixed ID LoveTee of the 5 Love Day demo customers (to invite each other by ID), only when free
IF COL_LENGTH('dbo.customer_profiles', 'love_id') IS NOT NULL
    EXEC(N'UPDATE c SET love_id = v.love_id
    FROM customer_profiles c
    JOIN (VALUES (''CUSLOVE01'', ''LT-MNH226''), (''CUSLOVE02'', ''LT-NGA226''), (''CUSLOVE03'', ''LT-KHA226''),
            (''CUSLOVE04'', ''LT-TUA226''), (''CUSLOVE05'', ''LT-VYY226'')) v(customer_code, love_id) ON v.customer_code = c.customer_code
    WHERE (c.love_id IS NULL OR c.love_id <> v.love_id)
      AND NOT EXISTS (SELECT 1 FROM customer_profiles x WHERE x.love_id = v.love_id AND x.customer_id <> c.customer_id)');

-- ---------------------------------------------------------------- (1) "Anh & Hiền": together since 01/01/2023 20:15:30 (old invitation by phone)
DECLARE @paired DATETIME2(0) = '2023-01-01 20:15:30';
IF @ah IS NULL
BEGIN
    INSERT INTO couples (owner_customer_id, partner_customer_id, couple_name, anniversary_date, shared_points, status,
                         created_at, updated_at, invited_phone, invited_customer_id, invite_expires_at, paired_at)
    VALUES (@anh, @hien, N'Anh & Hiền', CAST(@paired AS DATE), 0, 'active',
            '2023-01-01 19:40:00', @paired, '0901234568', @hien, '2023-01-08 19:40:00', @paired);
    SET @ah = SCOPE_IDENTITY();
END
ELSE
    UPDATE couples
    SET owner_customer_id = @anh, partner_customer_id = @hien, anniversary_date = CAST(@paired AS DATE),
        shared_points = 0, status = 'active', created_at = '2023-01-01 19:40:00', updated_at = @paired,
        invited_phone = '0901234568', invited_customer_id = @hien, invite_expires_at = '2023-01-08 19:40:00',
        paired_at = @paired, ended_at = NULL
    WHERE couple_id = @ah;

-- every active milestone reached: achieved_at = paired_at + required_days
INSERT INTO couple_milestone_rewards (couple_id, milestone_id, achieved_at, status)
SELECT @ah, m.milestone_id, DATEADD(day, m.required_days, @paired), 'achieved'
FROM milestones m
WHERE m.is_active = 1 AND DATEADD(day, m.required_days, @paired) <= @now;

-- 100 days: claimed by Anh, LOVE100 expired long ago
DECLARE @m100 INT = (SELECT milestone_id FROM milestones WHERE required_days = 100 AND is_active = 1 AND reward_type = 'voucher');
DECLARE @love100 INT = (SELECT voucher_id FROM milestones WHERE milestone_id = @m100);
IF @m100 IS NOT NULL AND @love100 IS NOT NULL
BEGIN
    DECLARE @claim100 DATETIME2(0) = DATEADD(minute, 30, DATEADD(day, 100, @paired));
    INSERT INTO customer_vouchers (customer_id, couple_id, voucher_id, milestone_id, assigned_at, expires_at, status)
    VALUES (@anh, @ah, @love100, @m100, @claim100, DATEADD(day, 30, @claim100), 'expired');
    DECLARE @cv100 INT = SCOPE_IDENTITY();
    UPDATE couple_milestone_rewards SET status = 'claimed', claimed_at = @claim100, customer_voucher_id = @cv100
    WHERE couple_id = @ah AND milestone_id = @m100;
END

-- 200 days: claimed by Hiền, +200 shared points with its log line
DECLARE @m200 INT = (SELECT milestone_id FROM milestones WHERE required_days = 200 AND is_active = 1 AND reward_type = 'points');
IF @m200 IS NOT NULL
BEGIN
    DECLARE @claim200 DATETIME2(0) = DATEADD(hour, 2, DATEADD(day, 200, @paired));
    UPDATE couple_milestone_rewards SET status = 'claimed', claimed_at = @claim200
    WHERE couple_id = @ah AND milestone_id = @m200;
    INSERT INTO couple_point_logs (couple_id, points_change, reason, created_at)
    SELECT @ah, reward_points, N'Thưởng cột mốc ' + milestone_name, @claim200 FROM milestones WHERE milestone_id = @m200;
    UPDATE couples SET updated_at = @claim200 WHERE couple_id = @ah;
END
UPDATE couples SET shared_points = (SELECT COALESCE(SUM(points_change), 0) FROM couple_point_logs WHERE couple_id = @ah)
WHERE couple_id = @ah;

-- ---------------------------------------------------------------- (2) "Tuấn & Vy": 100 days minus 3 minutes ago
DECLARE @pairedTv DATETIME2(0) = DATEADD(minute, 3, DATEADD(day, -100, @now));
DECLARE @invitedTv DATETIME2(0) = DATEADD(minute, -25, @pairedTv);
INSERT INTO couples (owner_customer_id, partner_customer_id, couple_name, anniversary_date, shared_points, status,
                     created_at, updated_at, invited_phone, invited_customer_id, invite_expires_at, paired_at)
VALUES (@tuan, @vy, N'Tuấn & Vy', CAST(@pairedTv AS DATE), 0, 'active',
        @invitedTv, @pairedTv, NULL, @vy, DATEADD(day, 7, @invitedTv), @pairedTv);

-- ---------------------------------------------------------------- (3) "Minh & Lan": pending invitation by ID LoveTee, 7 days
INSERT INTO couples (owner_customer_id, couple_name, anniversary_date, shared_points, status,
                     created_at, updated_at, invited_phone, invited_customer_id, invite_expires_at)
VALUES (@minh, N'Minh & Lan', CAST(@now AS DATE), 0, 'pending', @now, @now, NULL, @lan, DATEADD(day, 7, @now));
INSERT INTO notifications (account_id, type, title, content, created_at)
SELECT account_id, 'system', N'Bạn có lời mời ghép đôi',
       N'Đặng Văn Minh mời bạn cùng tạo cặp đôi "Minh & Lan" trên LoveTee. Lời mời có hiệu lực 7 ngày.', @now
FROM customer_profiles WHERE customer_id = @lan AND account_id IS NOT NULL;

COMMIT TRANSACTION;

SELECT c.couple_id, c.couple_name, c.status, c.created_at, c.paired_at, c.invite_expires_at, c.shared_points,
       DATEDIFF_BIG(second, c.paired_at, @now) / 86400 AS love_days,
       (SELECT COUNT(*) FROM couple_milestone_rewards r WHERE r.couple_id = c.couple_id) AS rewards,
       (SELECT COUNT(*) FROM couple_milestone_rewards r WHERE r.couple_id = c.couple_id AND r.status = 'claimed') AS claimed
FROM couples c
WHERE c.couple_name IN (N'Anh & Hiền', N'Tuấn & Vy', N'Minh & Lan')
ORDER BY c.couple_id;
PRINT N'Love Day demo data reset.';
GO
SET NOEXEC OFF;
GO
