-- Dữ liệu mẫu khởi tạo (Idempotent: Không bị lỗi khi chạy nhiều lần)
-- Mật khẩu mặc định của tài khoản mẫu: '123456' (BCrypt, đã kiểm chứng bằng BCryptPasswordEncoder.matches)
-- Ba vai trò (accounts.role): customer, staff, admin. Cấu trúc v4 (migration 004_roles.sql) mới có vai trò staff
-- và bảng stock_movements; các lệnh cần v4 được chặn bằng OBJECT_ID('dbo.stock_movements') IS NOT NULL.
-- Tài khoản mẫu: admin@lovetee.com (admin), manager@lovetee.com (admin, có hồ sơ nhân viên ở cửa hàng 1),
--                pos1@lovetee.com (staff, cửa hàng 1 ST-HN-01), pos2@lovetee.com (staff, cửa hàng 2 ST-HCM-01),
--                cus1@gmail.com, cus2@gmail.com (customer, cặp "Anh & Hiền"),
--                love.minh / love.lan / love.khoa / love.tuan / love.vy @lovetee.demo (customer, xem mục Love Day)

IF NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'admin@lovetee.com') INSERT INTO accounts (email, password_hash, role, status) VALUES ('admin@lovetee.com', '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK', 'admin', 'active');
IF NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'manager@lovetee.com') INSERT INTO accounts (email, password_hash, role, status) VALUES ('manager@lovetee.com', '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK', 'admin', 'active');
IF OBJECT_ID('dbo.stock_movements') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'pos1@lovetee.com') INSERT INTO accounts (email, password_hash, role, status) VALUES ('pos1@lovetee.com', '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK', 'staff', 'active');
IF OBJECT_ID('dbo.stock_movements') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'pos2@lovetee.com') INSERT INTO accounts (email, password_hash, role, status) VALUES ('pos2@lovetee.com', '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK', 'staff', 'active');
IF NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'cus1@gmail.com') INSERT INTO accounts (email, password_hash, role, status) VALUES ('cus1@gmail.com', '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK', 'customer', 'active');
IF NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'cus2@gmail.com') INSERT INTO accounts (email, password_hash, role, status) VALUES ('cus2@gmail.com', '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK', 'customer', 'active');

-- Bản seed cũ dùng một chuỗi hash BCrypt không khớp '123456' nên không đăng nhập được.
-- Chỉ cập nhật những tài khoản còn giữ đúng chuỗi hash hỏng đó; mật khẩu người dùng đã đổi không bị ảnh hưởng.
UPDATE accounts SET password_hash = '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK', updated_at = GETDATE() WHERE password_hash = '$2a$10$wY6.72x8Yn0Vz9m9xI7Vp.4G/24O2L./8j2v2Vw5P1cTq1o.vVfA6';

IF NOT EXISTS (SELECT 1 FROM stores WHERE store_code = 'ST-HN-01') INSERT INTO stores (store_name, store_code, phone, address, is_warehouse) VALUES (N'LoveTee Flagship Store', 'ST-HN-01', '0123456789', N'123 Cầu Giấy, Hà Nội', 0);
IF NOT EXISTS (SELECT 1 FROM stores WHERE store_code = 'WH-HN-01') INSERT INTO stores (store_name, store_code, phone, address, is_warehouse) VALUES (N'Kho Trung Tâm HN', 'WH-HN-01', '0123456780', N'KCN Từ Liêm, Hà Nội', 1);
IF NOT EXISTS (SELECT 1 FROM stores WHERE store_code = 'ST-HCM-01') INSERT INTO stores (store_name, store_code, phone, address, is_warehouse) VALUES (N'LoveTee Sài Gòn', 'ST-HCM-01', '0283456789', N'45 Nguyễn Trãi, Quận 1, TP. Hồ Chí Minh', 0);

IF NOT EXISTS (SELECT 1 FROM staff_profiles WHERE staff_code = 'MGR001') INSERT INTO staff_profiles (account_id, store_id, staff_code, full_name, phone, position_name) VALUES ((SELECT account_id FROM accounts WHERE email = 'manager@lovetee.com'), (SELECT store_id FROM stores WHERE store_code = 'ST-HN-01'), 'MGR001', N'Trần Quản Lý', '0999999991', N'Store Manager');
IF EXISTS (SELECT 1 FROM accounts WHERE email = 'pos1@lovetee.com') AND NOT EXISTS (SELECT 1 FROM staff_profiles WHERE staff_code = 'POS001') INSERT INTO staff_profiles (account_id, store_id, staff_code, full_name, phone, position_name) VALUES ((SELECT account_id FROM accounts WHERE email = 'pos1@lovetee.com'), (SELECT store_id FROM stores WHERE store_code = 'ST-HN-01'), 'POS001', N'Lê Thu Ngân', '0999999992', N'Cashier');
IF EXISTS (SELECT 1 FROM accounts WHERE email = 'pos2@lovetee.com') AND NOT EXISTS (SELECT 1 FROM staff_profiles WHERE staff_code = 'POS002') INSERT INTO staff_profiles (account_id, store_id, staff_code, full_name, phone, position_name) VALUES ((SELECT account_id FROM accounts WHERE email = 'pos2@lovetee.com'), (SELECT store_id FROM stores WHERE store_code = 'ST-HCM-01'), 'POS002', N'Trịnh Văn Bán', '0999999993', N'Nhân viên bán hàng');

IF NOT EXISTS (SELECT 1 FROM customer_profiles WHERE customer_code = 'CUS001') INSERT INTO customer_profiles (account_id, customer_code, full_name, phone, email, gender, total_points) VALUES ((SELECT account_id FROM accounts WHERE email = 'cus1@gmail.com'), 'CUS001', N'Nguyễn Trọng Anh', '0901234567', 'cus1@gmail.com', 'male', 150);
IF NOT EXISTS (SELECT 1 FROM customer_profiles WHERE customer_code = 'CUS002') INSERT INTO customer_profiles (account_id, customer_code, full_name, phone, email, gender, total_points) VALUES ((SELECT account_id FROM accounts WHERE email = 'cus2@gmail.com'), 'CUS002', N'Phạm Thu Hiền', '0901234568', 'cus2@gmail.com', 'female', 50);
IF NOT EXISTS (SELECT 1 FROM customer_profiles WHERE customer_code = 'CUS003') INSERT INTO customer_profiles (customer_code, full_name, phone, gender, total_points) VALUES ('CUS003', N'Khách vãng lai 1', '0909999999', 'other', 0);

-- ======================================================================================================
-- Love Day (cần cấu trúc v3: script cài mới hoặc database/migrations/003_love_day.sql).
-- Các lệnh dùng cột v3 được bọc trong IF COL_LENGTH(...) + EXEC nên DB chưa chạy migration vẫn khởi động được.
-- Mỗi khách chỉ nằm trong MỘT cặp. Khách demo (mật khẩu 123456):
--   love.minh@lovetee.demo  Đặng Văn Minh  0966100001  -> đang mời Lan ("Minh & Lan", pending 7 ngày)
--   love.lan@lovetee.demo   Ngô Thị Lan    0966100002  -> được Minh mời, chưa có cặp
--   love.khoa@lovetee.demo  Bùi Anh Khoa   0966100003  -> chưa có cặp (thử "Mời số khác")
--   love.tuan@lovetee.demo  Lê Minh Tuấn   0966100004  \ "Tuấn & Vy": ghép đôi cách lúc seed 100 ngày - 3 phút,
--   love.vy@lovetee.demo    Trần Thảo Vy   0966100005  /  khoảng 3 phút sau sẽ đạt mốc 100 ngày
-- Seed lại từ đầu khi demo: database/seed_love_day_reset.sql.
-- ======================================================================================================
IF NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'love.minh@lovetee.demo') INSERT INTO accounts (email, password_hash, role, status) VALUES ('love.minh@lovetee.demo', '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK', 'customer', 'active');
IF NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'love.lan@lovetee.demo') INSERT INTO accounts (email, password_hash, role, status) VALUES ('love.lan@lovetee.demo', '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK', 'customer', 'active');
IF NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'love.khoa@lovetee.demo') INSERT INTO accounts (email, password_hash, role, status) VALUES ('love.khoa@lovetee.demo', '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK', 'customer', 'active');
IF NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'love.tuan@lovetee.demo') INSERT INTO accounts (email, password_hash, role, status) VALUES ('love.tuan@lovetee.demo', '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK', 'customer', 'active');
IF NOT EXISTS (SELECT 1 FROM accounts WHERE email = 'love.vy@lovetee.demo') INSERT INTO accounts (email, password_hash, role, status) VALUES ('love.vy@lovetee.demo', '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK', 'customer', 'active');
IF NOT EXISTS (SELECT 1 FROM customer_profiles WHERE customer_code = 'CUSLOVE01' OR phone = '0966100001') INSERT INTO customer_profiles (account_id, customer_code, full_name, phone, email, gender, total_points) VALUES ((SELECT account_id FROM accounts WHERE email = 'love.minh@lovetee.demo'), 'CUSLOVE01', N'Đặng Văn Minh', '0966100001', 'love.minh@lovetee.demo', 'male', 0);
IF NOT EXISTS (SELECT 1 FROM customer_profiles WHERE customer_code = 'CUSLOVE02' OR phone = '0966100002') INSERT INTO customer_profiles (account_id, customer_code, full_name, phone, email, gender, total_points) VALUES ((SELECT account_id FROM accounts WHERE email = 'love.lan@lovetee.demo'), 'CUSLOVE02', N'Ngô Thị Lan', '0966100002', 'love.lan@lovetee.demo', 'female', 0);
IF NOT EXISTS (SELECT 1 FROM customer_profiles WHERE customer_code = 'CUSLOVE03' OR phone = '0966100003') INSERT INTO customer_profiles (account_id, customer_code, full_name, phone, email, gender, total_points) VALUES ((SELECT account_id FROM accounts WHERE email = 'love.khoa@lovetee.demo'), 'CUSLOVE03', N'Bùi Anh Khoa', '0966100003', 'love.khoa@lovetee.demo', 'male', 0);
IF NOT EXISTS (SELECT 1 FROM customer_profiles WHERE customer_code = 'CUSLOVE04' OR phone = '0966100004') INSERT INTO customer_profiles (account_id, customer_code, full_name, phone, email, gender, total_points) VALUES ((SELECT account_id FROM accounts WHERE email = 'love.tuan@lovetee.demo'), 'CUSLOVE04', N'Lê Minh Tuấn', '0966100004', 'love.tuan@lovetee.demo', 'male', 0);
IF NOT EXISTS (SELECT 1 FROM customer_profiles WHERE customer_code = 'CUSLOVE05' OR phone = '0966100005') INSERT INTO customer_profiles (account_id, customer_code, full_name, phone, email, gender, total_points) VALUES ((SELECT account_id FROM accounts WHERE email = 'love.vy@lovetee.demo'), 'CUSLOVE05', N'Trần Thảo Vy', '0966100005', 'love.vy@lovetee.demo', 'female', 0);

-- Voucher: LOVE10 / FREESHIP là mã công khai; LOVE100/365/500/1000 chỉ có được khi nhận quà cột mốc (dành cho cặp đôi).
IF COL_LENGTH('dbo.vouchers', 'is_public') IS NOT NULL EXEC(N'
INSERT INTO vouchers (code, title, discount_type, discount_value, min_invoice_value, max_discount_amount,
                      usage_limit, used_count, is_couple_only, start_date, end_date, is_active, is_public)
SELECT v.code, v.title, v.discount_type, v.discount_value, v.min_value, v.max_discount, v.usage_limit, 0,
       v.couple_only, ''2023-01-01'', ''2027-12-31 23:59:59'', 1, v.is_public
FROM (VALUES
    (''LOVE10'',   N''Giảm 10% đơn từ 500k'',         ''percent'',       10,    500000, 100000, 100, 0, 1),
    (''FREESHIP'', N''Freeship 30k'',                 ''free_shipping'', 30000, 200000, 30000,  500, 0, 1),
    (''LOVE100'',  N''Quà 100 ngày yêu - giảm 5%'',   ''percent'',       5,     0,      50000,  0,   1, 0),
    (''LOVE365'',  N''Quà 1 năm yêu - giảm 10%'',     ''percent'',       10,    0,      100000, 0,   1, 0),
    (''LOVE500'',  N''Quà 500 ngày yêu - giảm 12%'',  ''percent'',       12,    0,      150000, 0,   1, 0),
    (''LOVE1000'', N''Quà 1000 ngày yêu - giảm 20%'', ''percent'',       20,    0,      300000, 0,   1, 0)
) AS v(code, title, discount_type, discount_value, min_value, max_discount, usage_limit, couple_only, is_public)
WHERE NOT EXISTS (SELECT 1 FROM vouchers x WHERE x.code = v.code)');

-- 6 cột mốc (bỏ qua mốc đã có cột mốc đang bật cùng số ngày).
IF COL_LENGTH('dbo.milestones', 'reward_points') IS NOT NULL EXEC(N'
INSERT INTO milestones (milestone_name, required_days, reward_type, voucher_id, description, is_active, reward_points)
SELECT v.milestone_name, v.required_days, v.reward_type, vo.voucher_id, v.description, 1, v.reward_points
FROM (VALUES
    (N''100 ngày yêu'',      100,  ''voucher'', ''LOVE100'',  N''Kỷ niệm 100 ngày bên nhau'',           NULL),
    (N''200 ngày bên nhau'', 200,  ''points'',  NULL,         N''Cộng 200 điểm chung cho cặp đôi'',     200),
    (N''1 năm yêu nhau'',    365,  ''voucher'', ''LOVE365'',  N''Tròn một năm yêu nhau'',               NULL),
    (N''500 ngày yêu'',      500,  ''voucher'', ''LOVE500'',  N''Nửa chặng đường nghìn ngày'',          NULL),
    (N''2 năm - quà tặng'',  730,  ''gift'',    NULL,         N''Shop tặng cặp móc khóa khắc tên'',     NULL),
    (N''1000 ngày yêu'',     1000, ''voucher'', ''LOVE1000'', N''Một nghìn ngày thương nhau'',          NULL)
) AS v(milestone_name, required_days, reward_type, voucher_code, description, reward_points)
LEFT JOIN vouchers vo ON vo.code = v.voucher_code
WHERE (v.voucher_code IS NULL OR vo.voucher_id IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM milestones m WHERE m.required_days = v.required_days AND m.is_active = 1)');

-- (1) "Anh & Hiền" (CUS001 + CUS002): tạo lời mời 01/01/2023 19:40:00, ghép đôi 01/01/2023 20:15:30, đạt đủ 6 mốc
--     (achieved_at = paired_at + số ngày). Mốc 100 đã nhận (LOVE100 đã hết hạn), mốc 200 đã nhận (+200 điểm có nhật ký),
--     các mốc 365 / 500 / 730 / 1000 đang chờ nhận. shared_points = tổng nhật ký điểm.
--     Cặp "Anh & Hiền" của bản seed cũ (chưa có cột mốc lẫn nhật ký điểm) được sửa lại cho khớp; khi cặp đã có dữ liệu
--     Love Day (cột mốc hoặc nhật ký điểm), đã kết thúc hoặc một trong hai người đang ở cặp khác thì không đụng tới.
IF COL_LENGTH('dbo.couples', 'paired_at') IS NOT NULL AND COL_LENGTH('dbo.couple_milestone_rewards', 'fulfilled_at') IS NOT NULL EXEC(N'
DECLARE @anh INT = (SELECT customer_id FROM customer_profiles WHERE customer_code = ''CUS001'');
DECLARE @hien INT = (SELECT customer_id FROM customer_profiles WHERE customer_code = ''CUS002'');
IF @anh IS NULL OR @hien IS NULL RETURN;
DECLARE @couple INT = (SELECT TOP 1 couple_id FROM couples WHERE couple_name = N''Anh & Hiền'' AND status = ''active''
                       AND owner_customer_id = @anh AND partner_customer_id = @hien ORDER BY couple_id);
IF @couple IS NULL AND EXISTS (SELECT 1 FROM couples WHERE couple_name = N''Anh & Hiền'') RETURN;
IF @couple IS NOT NULL AND (EXISTS (SELECT 1 FROM couple_milestone_rewards WHERE couple_id = @couple)
                            OR EXISTS (SELECT 1 FROM couple_point_logs WHERE couple_id = @couple)) RETURN;
IF EXISTS (SELECT 1 FROM couples WHERE status IN (''pending'', ''active'') AND couple_id <> ISNULL(@couple, 0)
           AND (owner_customer_id IN (@anh, @hien) OR partner_customer_id IN (@anh, @hien))) RETURN;
DECLARE @now DATETIME2(0) = CAST(SWITCHOFFSET(SYSDATETIMEOFFSET(), ''+07:00'') AS DATETIME2(0));
DECLARE @paired DATETIME2(0) = ''2023-01-01 20:15:30'';
IF @couple IS NULL
BEGIN
    INSERT INTO couples (owner_customer_id, partner_customer_id, couple_name, anniversary_date, shared_points, status,
                         created_at, updated_at, invited_phone, invited_customer_id, invite_expires_at, paired_at)
    VALUES (@anh, @hien, N''Anh & Hiền'', CAST(@paired AS DATE), 0, ''active'',
            ''2023-01-01 19:40:00'', @paired, ''0901234568'', @hien, ''2023-01-08 19:40:00'', @paired);
    SET @couple = SCOPE_IDENTITY();
END
ELSE
    UPDATE couples
    SET anniversary_date = CAST(@paired AS DATE), shared_points = 0, created_at = ''2023-01-01 19:40:00'', updated_at = @paired,
        invited_phone = ''0901234568'', invited_customer_id = @hien, invite_expires_at = ''2023-01-08 19:40:00'',
        paired_at = @paired, ended_at = NULL
    WHERE couple_id = @couple;
INSERT INTO couple_milestone_rewards (couple_id, milestone_id, achieved_at, status)
SELECT @couple, m.milestone_id, DATEADD(day, m.required_days, @paired), ''achieved''
FROM milestones m
WHERE m.is_active = 1 AND DATEADD(day, m.required_days, @paired) <= @now;
DECLARE @m100 INT = (SELECT milestone_id FROM milestones WHERE required_days = 100 AND is_active = 1 AND reward_type = ''voucher'');
DECLARE @love100 INT = (SELECT voucher_id FROM milestones WHERE milestone_id = @m100);
IF @m100 IS NOT NULL AND @love100 IS NOT NULL
BEGIN
    DECLARE @claim100 DATETIME2(0) = DATEADD(minute, 30, DATEADD(day, 100, @paired));
    INSERT INTO customer_vouchers (customer_id, couple_id, voucher_id, milestone_id, assigned_at, expires_at, status)
    VALUES (@anh, @couple, @love100, @m100, @claim100, DATEADD(day, 30, @claim100), ''expired'');
    DECLARE @cv100 INT = SCOPE_IDENTITY();
    UPDATE couple_milestone_rewards SET status = ''claimed'', claimed_at = @claim100, customer_voucher_id = @cv100
    WHERE couple_id = @couple AND milestone_id = @m100;
END
DECLARE @m200 INT = (SELECT milestone_id FROM milestones WHERE required_days = 200 AND is_active = 1 AND reward_type = ''points'');
IF @m200 IS NOT NULL
BEGIN
    DECLARE @claim200 DATETIME2(0) = DATEADD(hour, 2, DATEADD(day, 200, @paired));
    UPDATE couple_milestone_rewards SET status = ''claimed'', claimed_at = @claim200
    WHERE couple_id = @couple AND milestone_id = @m200;
    INSERT INTO couple_point_logs (couple_id, points_change, reason, created_at)
    SELECT @couple, reward_points, N''Thưởng cột mốc '' + milestone_name, @claim200 FROM milestones WHERE milestone_id = @m200;
    UPDATE couples SET updated_at = @claim200 WHERE couple_id = @couple;
END
UPDATE couples SET shared_points = (SELECT COALESCE(SUM(points_change), 0) FROM couple_point_logs WHERE couple_id = @couple)
WHERE couple_id = @couple');

-- (2) "Tuấn & Vy": ghép đôi cách lúc seed (100 ngày - 3 phút), làm tròn đến giây. Khoảng 3 phút sau đạt mốc 100 ngày.
IF COL_LENGTH('dbo.couples', 'paired_at') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM couples WHERE couple_name = N'Tuấn & Vy') EXEC(N'
DECLARE @tuan INT = (SELECT customer_id FROM customer_profiles WHERE customer_code = ''CUSLOVE04'');
DECLARE @vy INT = (SELECT customer_id FROM customer_profiles WHERE customer_code = ''CUSLOVE05'');
IF @tuan IS NULL OR @vy IS NULL RETURN;
IF EXISTS (SELECT 1 FROM couples WHERE status IN (''pending'', ''active'')
           AND (owner_customer_id IN (@tuan, @vy) OR partner_customer_id IN (@tuan, @vy))) RETURN;
DECLARE @now DATETIME2(0) = CAST(SWITCHOFFSET(SYSDATETIMEOFFSET(), ''+07:00'') AS DATETIME2(0));
DECLARE @paired DATETIME2(0) = DATEADD(minute, 3, DATEADD(day, -100, @now));
DECLARE @invited DATETIME2(0) = DATEADD(minute, -25, @paired);
INSERT INTO couples (owner_customer_id, partner_customer_id, couple_name, anniversary_date, shared_points, status,
                     created_at, updated_at, invited_phone, invited_customer_id, invite_expires_at, paired_at)
VALUES (@tuan, @vy, N''Tuấn & Vy'', CAST(@paired AS DATE), 0, ''active'',
        @invited, @paired, ''0966100005'', @vy, DATEADD(day, 7, @invited), @paired)');

-- (3) "Minh & Lan": Minh vừa mời số của Lan (chưa có cặp), đang chờ trả lời, hạn = lúc tạo + 7 ngày. Lan có thông báo.
IF COL_LENGTH('dbo.couples', 'paired_at') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM couples WHERE couple_name = N'Minh & Lan') EXEC(N'
DECLARE @minh INT = (SELECT customer_id FROM customer_profiles WHERE customer_code = ''CUSLOVE01'');
DECLARE @lan INT = (SELECT customer_id FROM customer_profiles WHERE customer_code = ''CUSLOVE02'');
IF @minh IS NULL OR @lan IS NULL RETURN;
IF EXISTS (SELECT 1 FROM couples WHERE (status IN (''pending'', ''active'') AND (owner_customer_id = @minh OR partner_customer_id = @minh))
           OR (status = ''active'' AND (owner_customer_id = @lan OR partner_customer_id = @lan))) RETURN;
DECLARE @now DATETIME2(0) = CAST(SWITCHOFFSET(SYSDATETIMEOFFSET(), ''+07:00'') AS DATETIME2(0));
INSERT INTO couples (owner_customer_id, couple_name, anniversary_date, shared_points, status,
                     created_at, updated_at, invited_phone, invited_customer_id, invite_expires_at)
VALUES (@minh, N''Minh & Lan'', CAST(@now AS DATE), 0, ''pending'', @now, @now, ''0966100002'', @lan, DATEADD(day, 7, @now));
INSERT INTO notifications (account_id, type, title, content, created_at)
SELECT account_id, ''system'', N''Bạn có lời mời ghép đôi'',
       N''Đặng Văn Minh mời bạn cùng tạo cặp đôi "Minh & Lan" trên LoveTee. Lời mời có hiệu lực 7 ngày.'', @now
FROM customer_profiles WHERE customer_id = @lan AND account_id IS NOT NULL');

IF NOT EXISTS (SELECT 1 FROM categories WHERE slug = 'ao-thun-doi') INSERT INTO categories (category_name, slug, parent_id) VALUES (N'Áo Thun Đôi', 'ao-thun-doi', NULL);
IF NOT EXISTS (SELECT 1 FROM categories WHERE slug = 'ao-hoodie-doi') INSERT INTO categories (category_name, slug, parent_id) VALUES (N'Áo Hoodie Đôi', 'ao-hoodie-doi', NULL);
IF NOT EXISTS (SELECT 1 FROM categories WHERE slug = 'phu-kien-cap-doi') INSERT INTO categories (category_name, slug, parent_id) VALUES (N'Phụ Kiện Cặp Đôi', 'phu-kien-cap-doi', NULL);

IF NOT EXISTS (SELECT 1 FROM products WHERE slug = 'ao-thun-tinh-yeu') INSERT INTO products (category_id, product_name, slug, description, price_base, allow_customization) VALUES ((SELECT category_id FROM categories WHERE slug = 'ao-thun-doi'), N'Áo Thun Tình Yêu', 'ao-thun-tinh-yeu', N'Chất cotton 100%, mềm mịn, thấm hút mồ hôi.', 250000, 1);
IF NOT EXISTS (SELECT 1 FROM product_images WHERE image_url = 'https://images.unsplash.com/photo-1517423568366-8b83523034fd') INSERT INTO product_images (product_id, image_url, is_thumbnail, display_order) VALUES ((SELECT product_id FROM products WHERE slug = 'ao-thun-tinh-yeu'), 'https://images.unsplash.com/photo-1517423568366-8b83523034fd', 1, 0);

IF NOT EXISTS (SELECT 1 FROM product_variants WHERE sku = 'ATTY-M-W') INSERT INTO product_variants (product_id, sku, barcode, gender, size, color) VALUES ((SELECT product_id FROM products WHERE slug = 'ao-thun-tinh-yeu'), 'ATTY-M-W', '8930001', 'male', 'M', 'White');
IF NOT EXISTS (SELECT 1 FROM product_variants WHERE sku = 'ATTY-L-W') INSERT INTO product_variants (product_id, sku, barcode, gender, size, color) VALUES ((SELECT product_id FROM products WHERE slug = 'ao-thun-tinh-yeu'), 'ATTY-L-W', '8930002', 'male', 'L', 'White');
IF NOT EXISTS (SELECT 1 FROM product_variants WHERE sku = 'ATTY-S-W') INSERT INTO product_variants (product_id, sku, barcode, gender, size, color) VALUES ((SELECT product_id FROM products WHERE slug = 'ao-thun-tinh-yeu'), 'ATTY-S-W', '8930003', 'female', 'S', 'White');

IF NOT EXISTS (SELECT 1 FROM products WHERE slug = 'hoodie-mua-dong-am-ap') INSERT INTO products (category_id, product_name, slug, description, price_base, allow_customization) VALUES ((SELECT category_id FROM categories WHERE slug = 'ao-hoodie-doi'), N'Hoodie Mùa Đông Ấm Áp', 'hoodie-mua-dong-am-ap', N'Chất nỉ bông dày dặn', 450000, 1);
IF NOT EXISTS (SELECT 1 FROM product_variants WHERE sku = 'HD-M-B') INSERT INTO product_variants (product_id, sku, barcode, gender, size, color) VALUES ((SELECT product_id FROM products WHERE slug = 'hoodie-mua-dong-am-ap'), 'HD-M-B', '8930004', 'unisex', 'M', 'Black');
IF NOT EXISTS (SELECT 1 FROM product_variants WHERE sku = 'HD-L-B') INSERT INTO product_variants (product_id, sku, barcode, gender, size, color) VALUES ((SELECT product_id FROM products WHERE slug = 'hoodie-mua-dong-am-ap'), 'HD-L-B', '8930005', 'unisex', 'L', 'Black');

IF NOT EXISTS (SELECT 1 FROM products WHERE slug = 'moc-khoa-doi-khac-ten') INSERT INTO products (category_id, product_name, slug, description, price_base, allow_customization) VALUES ((SELECT category_id FROM categories WHERE slug = 'phu-kien-cap-doi'), N'Móc Khóa Đôi Khắc Tên', 'moc-khoa-doi-khac-ten', N'Móc khóa gỗ khắc tên theo yêu cầu', 50000, 1);
IF NOT EXISTS (SELECT 1 FROM product_variants WHERE sku = 'MK-WOOD') INSERT INTO product_variants (product_id, sku, barcode, gender, size, color) VALUES ((SELECT product_id FROM products WHERE slug = 'moc-khoa-doi-khac-ten'), 'MK-WOOD', '8930006', 'unisex', 'Free', 'Wood');

-- Tồn kho mẫu tại kho trung tâm để khách có thể thêm sản phẩm vào giỏ.
IF NOT EXISTS (SELECT 1 FROM store_inventories WHERE variant_id = (SELECT variant_id FROM product_variants WHERE sku = 'ATTY-M-W') AND store_id = (SELECT store_id FROM stores WHERE store_code = 'WH-HN-01')) INSERT INTO store_inventories (store_id, variant_id, stock_quantity, shelf_location) VALUES ((SELECT store_id FROM stores WHERE store_code = 'WH-HN-01'), (SELECT variant_id FROM product_variants WHERE sku = 'ATTY-M-W'), 50, N'Kệ A');
IF NOT EXISTS (SELECT 1 FROM store_inventories WHERE variant_id = (SELECT variant_id FROM product_variants WHERE sku = 'ATTY-L-W') AND store_id = (SELECT store_id FROM stores WHERE store_code = 'WH-HN-01')) INSERT INTO store_inventories (store_id, variant_id, stock_quantity, shelf_location) VALUES ((SELECT store_id FROM stores WHERE store_code = 'WH-HN-01'), (SELECT variant_id FROM product_variants WHERE sku = 'ATTY-L-W'), 50, N'Kệ A');
IF NOT EXISTS (SELECT 1 FROM store_inventories WHERE variant_id = (SELECT variant_id FROM product_variants WHERE sku = 'ATTY-S-W') AND store_id = (SELECT store_id FROM stores WHERE store_code = 'WH-HN-01')) INSERT INTO store_inventories (store_id, variant_id, stock_quantity, shelf_location) VALUES ((SELECT store_id FROM stores WHERE store_code = 'WH-HN-01'), (SELECT variant_id FROM product_variants WHERE sku = 'ATTY-S-W'), 50, N'Kệ A');
IF NOT EXISTS (SELECT 1 FROM store_inventories WHERE variant_id = (SELECT variant_id FROM product_variants WHERE sku = 'HD-M-B') AND store_id = (SELECT store_id FROM stores WHERE store_code = 'WH-HN-01')) INSERT INTO store_inventories (store_id, variant_id, stock_quantity, shelf_location) VALUES ((SELECT store_id FROM stores WHERE store_code = 'WH-HN-01'), (SELECT variant_id FROM product_variants WHERE sku = 'HD-M-B'), 50, N'Kệ A');
IF NOT EXISTS (SELECT 1 FROM store_inventories WHERE variant_id = (SELECT variant_id FROM product_variants WHERE sku = 'HD-L-B') AND store_id = (SELECT store_id FROM stores WHERE store_code = 'WH-HN-01')) INSERT INTO store_inventories (store_id, variant_id, stock_quantity, shelf_location) VALUES ((SELECT store_id FROM stores WHERE store_code = 'WH-HN-01'), (SELECT variant_id FROM product_variants WHERE sku = 'HD-L-B'), 50, N'Kệ A');
IF NOT EXISTS (SELECT 1 FROM store_inventories WHERE variant_id = (SELECT variant_id FROM product_variants WHERE sku = 'MK-WOOD') AND store_id = (SELECT store_id FROM stores WHERE store_code = 'WH-HN-01')) INSERT INTO store_inventories (store_id, variant_id, stock_quantity, shelf_location) VALUES ((SELECT store_id FROM stores WHERE store_code = 'WH-HN-01'), (SELECT variant_id FROM product_variants WHERE sku = 'MK-WOOD'), 50, N'Kệ A');

-- Tồn kho mẫu tại 2 cửa hàng bán tại quầy. Có SKU sắp hết (<= 5) và hết hàng (0) để thử bộ lọc kho.
INSERT INTO store_inventories (store_id, variant_id, stock_quantity, shelf_location)
SELECT s.store_id, v.variant_id, x.qty, x.shelf
FROM (VALUES
    ('ST-HN-01', 'ATTY-M-W', 20, N'Quầy A1'), ('ST-HN-01', 'ATTY-L-W', 4, N'Quầy A1'), ('ST-HN-01', 'ATTY-S-W', 0, N'Quầy A2'),
    ('ST-HN-01', 'HD-M-B', 15, N'Quầy B1'), ('ST-HN-01', 'HD-L-B', 3, N'Quầy B1'), ('ST-HN-01', 'MK-WOOD', 30, N'Quầy C'),
    ('ST-HCM-01', 'ATTY-M-W', 12, N'Kệ 1'), ('ST-HCM-01', 'ATTY-L-W', 10, N'Kệ 1'), ('ST-HCM-01', 'ATTY-S-W', 5, N'Kệ 2'),
    ('ST-HCM-01', 'HD-M-B', 0, N'Kệ 3'), ('ST-HCM-01', 'HD-L-B', 8, N'Kệ 3'), ('ST-HCM-01', 'MK-WOOD', 2, N'Kệ 4')
) AS x(store_code, sku, qty, shelf)
JOIN stores s ON s.store_code = x.store_code
JOIN product_variants v ON v.sku = x.sku
WHERE NOT EXISTS (SELECT 1 FROM store_inventories i WHERE i.store_id = s.store_id AND i.variant_id = v.variant_id);

-- Sổ kho (v4): mỗi dòng tồn kho chưa có biến động nào nhận một dòng nhập "số dư đầu kỳ" (do admin đầu tiên ghi),
-- để lịch sử từng SKU bắt đầu từ đúng số tồn hiện tại. Chạy lại không thêm gì.
IF OBJECT_ID('dbo.stock_movements') IS NOT NULL EXEC(N'
DECLARE @admin INT = (SELECT TOP 1 account_id FROM accounts WHERE role = ''admin'' AND deleted_at IS NULL ORDER BY account_id);
IF @admin IS NULL RETURN;
INSERT INTO stock_movements (store_id, variant_id, change_qty, qty_after, type, reason, created_by_account_id, created_at)
SELECT i.store_id, i.variant_id, i.stock_quantity, i.stock_quantity, ''import'', N''Số dư đầu kỳ'', @admin,
       CAST(SWITCHOFFSET(SYSDATETIMEOFFSET(), ''+07:00'') AS DATETIME2(0))
FROM store_inventories i
WHERE i.stock_quantity > 0
  AND NOT EXISTS (SELECT 1 FROM stock_movements m WHERE m.store_id = i.store_id AND m.variant_id = i.variant_id)');

IF NOT EXISTS (SELECT 1 FROM vouchers WHERE code = 'LOVE10') INSERT INTO vouchers (code, title, discount_type, discount_value, min_invoice_value, max_discount_amount, usage_limit, start_date, end_date) VALUES ('LOVE10', N'Giảm 10% đơn từ 500k', 'percent', 10, 500000, 100000, 100, GETDATE(), DATEADD(month, 1, GETDATE()));
IF NOT EXISTS (SELECT 1 FROM vouchers WHERE code = 'FREESHIP') INSERT INTO vouchers (code, title, discount_type, discount_value, min_invoice_value, max_discount_amount, usage_limit, start_date, end_date) VALUES ('FREESHIP', N'Freeship 30k', 'free_shipping', 30000, 200000, 30000, 500, GETDATE(), DATEADD(month, 1, GETDATE()));

IF NOT EXISTS (SELECT 1 FROM invoices WHERE invoice_code = 'INV-ONL-001') INSERT INTO invoices (invoice_code, invoice_channel, customer_id, couple_id, buyer_name, buyer_phone, receiver_name, receiver_phone, receiver_full_address, subtotal_amount, customization_fee, discount_amount, shipping_fee, grand_total, invoice_status, payment_status, shipping_status) VALUES ('INV-ONL-001', 'online', (SELECT customer_id FROM customer_profiles WHERE customer_code = 'CUS001'), (SELECT couple_id FROM couples WHERE couple_name = N'Anh & Hiền'), N'Nguyễn Trọng Anh', '0901234567', N'Phạm Thu Hiền', '0901234568', N'Số 1 Đại Cồ Việt, Bách Khoa, Hai Bà Trưng, Hà Nội', 500000, 0, 50000, 30000, 480000, 'completed', 'paid', 'delivered');

IF NOT EXISTS (SELECT 1 FROM invoice_details WHERE product_name_snapshot = N'Áo Thun Tình Yêu' AND sku_snapshot = 'ATTY-M-W' AND invoice_id = (SELECT invoice_id FROM invoices WHERE invoice_code = 'INV-ONL-001')) INSERT INTO invoice_details (invoice_id, variant_id, product_name_snapshot, sku_snapshot, quantity, unit_price, line_total) VALUES ((SELECT invoice_id FROM invoices WHERE invoice_code = 'INV-ONL-001'), (SELECT variant_id FROM product_variants WHERE sku = 'ATTY-M-W'), N'Áo Thun Tình Yêu', 'ATTY-M-W', 1, 250000, 250000);
IF NOT EXISTS (SELECT 1 FROM invoice_details WHERE product_name_snapshot = N'Áo Thun Tình Yêu' AND sku_snapshot = 'ATTY-S-W' AND invoice_id = (SELECT invoice_id FROM invoices WHERE invoice_code = 'INV-ONL-001')) INSERT INTO invoice_details (invoice_id, variant_id, product_name_snapshot, sku_snapshot, quantity, unit_price, line_total) VALUES ((SELECT invoice_id FROM invoices WHERE invoice_code = 'INV-ONL-001'), (SELECT variant_id FROM product_variants WHERE sku = 'ATTY-S-W'), N'Áo Thun Tình Yêu', 'ATTY-S-W', 1, 250000, 250000);
IF NOT EXISTS (SELECT 1 FROM payment_transactions WHERE provider_transaction_id = 'VNPAY_123456') INSERT INTO payment_transactions (invoice_id, payment_method, amount, status, provider_transaction_id) VALUES ((SELECT invoice_id FROM invoices WHERE invoice_code = 'INV-ONL-001'), 'vnpay', 480000, 'success', 'VNPAY_123456');

IF NOT EXISTS (SELECT 1 FROM invoices WHERE invoice_code = 'INV-POS-001') INSERT INTO invoices (invoice_code, invoice_channel, store_id, seller_staff_id, customer_id, buyer_name, subtotal_amount, grand_total, invoice_status, payment_status, shipping_status) VALUES ('INV-POS-001', 'pos', (SELECT store_id FROM stores WHERE store_code = 'ST-HN-01'), (SELECT staff_id FROM staff_profiles WHERE staff_code = 'POS001'), (SELECT customer_id FROM customer_profiles WHERE customer_code = 'CUS003'), N'Khách vãng lai 1', 450000, 450000, 'completed', 'paid', 'not_required');
IF NOT EXISTS (SELECT 1 FROM invoice_details WHERE sku_snapshot = 'HD-L-B' AND invoice_id = (SELECT invoice_id FROM invoices WHERE invoice_code = 'INV-POS-001')) INSERT INTO invoice_details (invoice_id, variant_id, product_name_snapshot, sku_snapshot, quantity, unit_price, line_total) VALUES ((SELECT invoice_id FROM invoices WHERE invoice_code = 'INV-POS-001'), (SELECT variant_id FROM product_variants WHERE sku = 'HD-L-B'), N'Hoodie Mùa Đông Ấm Áp', 'HD-L-B', 1, 450000, 450000);
IF NOT EXISTS (SELECT 1 FROM payment_transactions WHERE payment_method = 'cash' AND invoice_id = (SELECT invoice_id FROM invoices WHERE invoice_code = 'INV-POS-001')) INSERT INTO payment_transactions (invoice_id, payment_method, amount, cash_given, change_amount, status) VALUES ((SELECT invoice_id FROM invoices WHERE invoice_code = 'INV-POS-001'), 'cash', 200000, 200000, 0, 'success');
IF NOT EXISTS (SELECT 1 FROM payment_transactions WHERE provider_transaction_id = 'BANK_654321') INSERT INTO payment_transactions (invoice_id, payment_method, amount, provider_transaction_id, status) VALUES ((SELECT invoice_id FROM invoices WHERE invoice_code = 'INV-POS-001'), 'bank_transfer', 250000, 'BANK_654321', 'success');

