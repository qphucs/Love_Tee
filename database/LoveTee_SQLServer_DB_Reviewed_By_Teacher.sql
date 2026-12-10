-- =====================================================================
-- LoveTee SQL Server Database - Reviewed Version
-- Purpose:
--   Fix teacher feedback about:
--   1. User/account ambiguity: customer vs staff.
--   2. Rename orders/order_items to invoices/invoice_details.
--   3. Store receiver snapshot on invoice.
--   4. Support one invoice paid by multiple payment methods.
--
-- v2 (Custom Couple T-shirt):
--   custom_requests is split into custom_requests (one request = one couple set)
--   + custom_request_items (one row per shirt, max 2). New tables:
--   custom_request_histories, custom_fee_rules, notifications.
--   invoice_details.custom_request_item_id.
--   An existing v1 database is upgraded with database/migrations/002_custom_couple.sql
--   and then has exactly this structure.
--
-- v3 (Love Day):
--   couples.invited_phone / invited_customer_id / invite_expires_at / paired_at / ended_at,
--   couple statuses pending / active / declined / cancelled / expired / archived,
--   milestones.reward_points / created_at / updated_at + reward checks and one active
--   milestone per number of days, couple_milestone_rewards.fulfilled_at, vouchers.is_public,
--   customer_vouchers indexes. Upgrade a v2 database with database/migrations/003_love_day.sql.
--
-- v4 (three roles + stock ledger):
--   accounts.role is customer / staff / admin (manager -> admin, pos_staff -> staff),
--   stock_movements (one row per change of the stock quantity),
--   at most one open POS shift per staff member (UX_pos_shifts_staff_open).
--   Upgrade a v3 database with database/migrations/004_roles.sql.
--
-- v5 (admin CRUD, soft delete only):
--   generated codes (PERSISTED computed columns): categories.category_code (DM0001), products.product_code
--   (SP000001), stock_documents.document_code (PN / PK / PH + 6 digits); categories.image_url / created_at /
--   updated_at; stores.created_at / updated_at and one active warehouse (v5 only, removed in v6);
--   stock_documents (stock receipts, stocktakes, disposals) + stock_movements.document_id; stock movement types
--   dispose and discontinue; milestones.milestone_code (CM001). Upgrade a v4 database with
--   database/migrations/005_admin_crud.sql.
--
-- v6 (one shop, one stock):
--   no stores / warehouses any more: tables stores and store_inventories removed, store_id removed from
--   staff_profiles, pos_shifts, invoices, stock_documents and stock_movements. store_settings holds the one row of
--   shop information (name, phone, email, address, receipt footer); inventories holds one stock row per variant.
--   Indexes IX_invoices_created, IX_stock_documents_created, IX_stock_movements_variant. Upgrade a v5 database with
--   database/migrations/006_single_store.sql.
--
-- v7 ("Tài khoản của tôi"):
--   customer_profiles.avatar_url and love_id (ID LoveTee "LT-XXXXXX", unique, used to invite a partner),
--   love_id_changes (history of ID changes), accounts.password_changed_at (tokens issued before it are refused),
--   customer_addresses with the two-level units of 01/07/2025 (province_code / province_name / ward_code /
--   ward_name), label, label_name, soft delete (is_active), updated_at, at most one active default per customer.
--   Upgrade a v6 database with database/migrations/007_my_account.sql.
--
-- v8 (Ví LoveTee, demo mode ready for SePay):
--   customer_profiles.wallet_balance, wallet_transactions (ledger: wallet_balance = SUM(amount)), customer_bank_accounts,
--   wallet_topups (LTNAP000001), wallet_withdrawals (LTRUT000001), payment_webhook_events (each provider transaction once),
--   payment method 'wallet', notification type 'wallet' + ref types wallet_topup / wallet_withdrawal, store_settings
--   bank_code / bank_name / bank_account_number / bank_account_holder (account receiving top-ups, linked to SePay later).
--   Upgrade a v7 database with database/migrations/008_wallet.sql.
--
-- v9 (simple custom form, "Gửi ý tưởng áo custom"):
--   custom_inquiries (LTC000001: quick choices, description, note, phone + Zalo, optional sample snapshot,
--   pending -> accepted | cancelled with a reason, one inquiry per form via client_token), custom_inquiry_images
--   (private reference images), custom_samples ("Mẫu khách đã làm"), notification types custom_inquiry_submitted /
--   custom_inquiry_accepted / custom_inquiry_cancelled + ref type custom_inquiry. The former custom flow is kept for
--   the old data. Upgrade a v8 database with database/migrations/009_custom_inquiry.sql.
--
-- v10 (size and colour lists, "Size & màu sắc" of Quản lý sản phẩm):
--   product_sizes and product_colors (with the #RRGGBB code of each colour), filled with the usual sizes and colours.
--   Variants still store the size and colour as text; the lists decide what the admin can choose. Upgrade a v9
--   database with database/migrations/010_size_color_catalog.sql.
--
-- v11 (revenue dated by completion):
--   invoices.completed_at (online: the "completed" status change; POS: the sale) and IX_invoices_completed. The admin
--   dashboard counts revenue on this date. Upgrade a v10 database with database/migrations/011_invoice_completed_at.sql.
--
-- v12 (QR bank transfer at the counter):
--   pos_transfer_requests (LTQ000123, VietQR of the shop account, paid by the payment webhook, one invoice per transfer)
--   and payment_webhook_events.pos_transfer_id. Upgrade a v11 database with database/migrations/012_pos_transfer.sql.
--
-- v13 (purchase price and cost):
--   stock_movements.unit_cost (giá nhập of each receipt line) and product_variants.cost_price (giá vốn, weighted
--   average of the purchases). Upgrade a v12 database with database/migrations/013_cost_price.sql.
--
-- v14 (anniversary greetings):
--   couple_greetings (the shop greets a couple once per coming moment, with an optional shared voucher).
--   Upgrade a v13 database with database/migrations/014_couple_greetings.sql.
--
-- v15 (returns and exchanges at the counter):
--   pos_returns (TH000001) + pos_return_lines, stock movement type pos_return, payment method exchange.
--   Upgrade a v14 database with database/migrations/015_pos_returns.sql.
--
-- v16 ("Xuất nhập tồn"): stock document type export ("Phiếu xuất hàng", PX + 6 digits: goods leaving the stock for a
--   reason other than a sale or damage) and movement type export. The "Xuất nhập tồn" report reads stock_movements as it
--   is. Upgrade a v15 database with database/migrations/016_stock_export.sql.
--
-- v17 (payment hold): invoices.payment_expires_at (until when an online order waiting for a bank transfer keeps its goods;
--   the backend job cancels it after that) and UX_stock_movements_once (one online_sale / pos_sale / cancel_restore
--   movement per invoice and SKU: goods are never taken or given back twice).
--   Upgrade a v16 database with database/migrations/017_payment_hold_and_stock_guard.sql.
--
-- v18 (unique product names): dbo.fn_product_name_key, products.product_name_key (PERSISTED) and UX_products_name_key:
--   spaces and case do not count, discontinued products do. product_variants.barcode is no longer used (the column stays).
--   Upgrade a v17 database with database/migrations/018_product_name_unique.sql.
--
-- v19 (first stock at the product page, images per colour): stock_documents.declared_quantity ("Tổng số lượng nhập" of a
--   receipt) and product_images.color_id (NULL = main image, otherwise the image of one colour).
--   Upgrade a v18 database with database/migrations/019_stock_declared_and_color_images.sql.
--
-- v20 (buy as a pair): products.allow_pair and pair_price (NULL = 2 x price_base), cart_items.pair_group_id and
--   invoice_details.pair_group_id. product_bundles, bundle_items and bundle_id are no longer used.
--   Upgrade a v19 database with database/migrations/020_buy_as_pair.sql.
--
-- v21 (selling without cash-desk shifts): pos_returns.shift_id is NULL-able like invoices.shift_id; new counter invoices
--   and returns have no shift. pos_shifts and its rows stay (older invoices keep their shift). card_pos stays allowed
--   in the database for older invoices; the backend refuses it for new ones.
--   Upgrade a v20 database with database/migrations/021_pos_without_shifts.sql.
--
-- v22 (couple profile): couples.couple_photo_url (one shared photo); anniversary_date holds the relationship start date
--   the customers choose, shown on the profile only. Love days and milestones count from paired_at.
--   Upgrade a v21 database with database/migrations/022_couple_profile.sql.
--
-- Note (migration 023, data only): products are bought one by one. products.allow_pair, products.pair_price,
--   cart_items.pair_group_id and invoice_details.pair_group_id stay for older data but are no longer used.
--
-- v24 (admin confirms online orders): invoices.confirm_reminded_at (one reminder to the admins after 24 hours of
--   waiting). Online orders go pending -> confirmed -> shipping -> completed; 'processing' stays allowed for older rows.
--   Upgrade with database/migrations/024_admin_confirms_online_orders.sql.
--
-- v25 (shipping distance by map API): invoices.shipping_distance_m / shipping_duration_s / shipping_source keep the
--   route (or "estimate" when the map service could not answer) used for the shipping fee of an online order.
--   Upgrade with database/migrations/025_shipping_distance.sql.
--
-- v26 (single / pair collections, product sale prices): products.allow_pair / pair_price are used again (pair_price =
--   sale price of a pair of two shirts at the shared price, under 2 x price_base); products.sale_price (sale price of
--   one shirt, under price_base) with sale_starts_at / sale_ends_at, and pair_sale_starts_at / pair_sale_ends_at
--   (NULL = no limit); invoice_details.original_unit_price (original price of a unit sold at a discount).
--   cart_items.pair_group_id / invoice_details.pair_group_id hold the two lines of a pair again.
--   Upgrade with database/migrations/026_pair_and_sale_price.sql.
--
-- Note:
--   This script creates a review database to avoid overwriting old work.
--   After final approval, you can rename CouplesClothingDB_Reviewed
--   to CouplesClothingDB in this script.
-- =====================================================================

IF DB_ID(N'CouplesClothingDB_Reviewed') IS NULL
BEGIN
    CREATE DATABASE CouplesClothingDB_Reviewed;
END
GO

USE CouplesClothingDB_Reviewed;
GO
-- Filtered indexes need QUOTED_IDENTIFIER ON (default in SSMS, off in sqlcmd without -I).
-- Indexed computed columns need the same options (ARITHABORT, ANSI_WARNINGS...).
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET NUMERIC_ROUNDABORT OFF;
GO

-- =====================================================================
-- 1. ACCOUNTS, CUSTOMERS, SHOP, STAFF, COUPLES
-- =====================================================================

CREATE TABLE accounts (
    account_id INT IDENTITY(1,1) PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'customer',
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME2 NULL,
    -- v7: tokens issued before this moment are refused (password changed)
    password_changed_at DATETIME2(0) NULL,

    -- customer: shop; staff: counter of the shop (POS, invoices, stock, customers); admin: everything
    CONSTRAINT CK_accounts_role CHECK (role IN ('customer', 'admin', 'staff')),
    CONSTRAINT CK_accounts_status CHECK (status IN ('active', 'blocked', 'unverified', 'deleted'))
);

CREATE TABLE customer_profiles (
    customer_id INT IDENTITY(1,1) PRIMARY KEY,
    account_id INT NULL,
    customer_code VARCHAR(50) NOT NULL UNIQUE,
    full_name NVARCHAR(100) NOT NULL,
    phone VARCHAR(20) NULL,
    email VARCHAR(255) NULL,
    gender VARCHAR(10) NULL,
    dob DATE NULL,
    total_points INT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME2 NULL,
    -- v7: profile picture (/uploads/avatars/...) and ID LoveTee (random, never derived from customer_code)
    avatar_url VARCHAR(500) NULL,
    love_id VARCHAR(12) NULL,
    -- v8: changed only by WalletService, with a wallet_transactions row
    wallet_balance DECIMAL(15,2) NOT NULL CONSTRAINT DF_customer_profiles_wallet_balance DEFAULT 0,

    CONSTRAINT FK_customer_profiles_accounts
        FOREIGN KEY (account_id) REFERENCES accounts(account_id),
    CONSTRAINT CK_customer_profiles_gender CHECK (gender IS NULL OR gender IN ('male', 'female', 'other')),
    CONSTRAINT CK_customer_profiles_status CHECK (status IN ('active', 'blocked', 'deleted')),
    CONSTRAINT CK_customer_profiles_points CHECK (total_points >= 0),
    CONSTRAINT CK_customer_profiles_wallet_balance CHECK (wallet_balance >= 0),
    CONSTRAINT CK_customer_profiles_love_id
        CHECK (love_id IS NULL OR love_id LIKE 'LT-[2-9A-HJKMNP-Z][2-9A-HJKMNP-Z][2-9A-HJKMNP-Z][2-9A-HJKMNP-Z][2-9A-HJKMNP-Z][2-9A-HJKMNP-Z]')
);

CREATE UNIQUE INDEX UX_customer_profiles_account_not_null
ON customer_profiles(account_id)
WHERE account_id IS NOT NULL;

CREATE UNIQUE INDEX UX_customer_profiles_phone_not_null
ON customer_profiles(phone)
WHERE phone IS NOT NULL;

CREATE UNIQUE INDEX UX_customer_profiles_email_not_null
ON customer_profiles(email)
WHERE email IS NOT NULL;

CREATE UNIQUE INDEX UX_customer_profiles_love_id
ON customer_profiles(love_id)
WHERE love_id IS NOT NULL;

-- v7: every change of an ID LoveTee (the backend allows at most 3 a day)
CREATE TABLE love_id_changes (
    change_id INT IDENTITY(1,1) CONSTRAINT PK_love_id_changes PRIMARY KEY,
    customer_id INT NOT NULL,
    old_love_id VARCHAR(12) NULL,
    new_love_id VARCHAR(12) NOT NULL,
    changed_at DATETIME2(0) NOT NULL CONSTRAINT DF_love_id_changes_changed_at DEFAULT SYSDATETIME(),
    CONSTRAINT FK_love_id_changes_customers FOREIGN KEY (customer_id) REFERENCES customer_profiles(customer_id)
);

CREATE INDEX IX_love_id_changes_customer ON love_id_changes(customer_id, changed_at);

-- v7: address book. province / ward are the two-level units of 01/07/2025 (codes of the GSO list + name
-- snapshots); province_id / district_id / ward_code of rows written before v7 are kept (shown "Cần cập nhật").
CREATE TABLE customer_addresses (
    address_id INT IDENTITY(1,1) PRIMARY KEY,
    customer_id INT NOT NULL,
    recipient_name NVARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    province_id INT NULL,
    district_id INT NULL,
    ward_code VARCHAR(20) NULL,
    street_address NVARCHAR(MAX) NOT NULL,
    is_default BIT NOT NULL DEFAULT 0,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    province_code VARCHAR(10) NULL,
    province_name NVARCHAR(100) NULL,
    ward_name NVARCHAR(100) NULL,
    label VARCHAR(10) NOT NULL CONSTRAINT DF_customer_addresses_label DEFAULT 'home',
    label_name NVARCHAR(30) NULL,
    is_active BIT NOT NULL CONSTRAINT DF_customer_addresses_is_active DEFAULT 1,
    updated_at DATETIME2 NOT NULL CONSTRAINT DF_customer_addresses_updated_at DEFAULT GETDATE(),

    CONSTRAINT FK_customer_addresses_customers
        FOREIGN KEY (customer_id) REFERENCES customer_profiles(customer_id) ON DELETE CASCADE,
    CONSTRAINT CK_customer_addresses_label CHECK (label IN ('home', 'office', 'other'))
);

CREATE UNIQUE INDEX UX_customer_addresses_default
ON customer_addresses(customer_id)
WHERE is_default = 1 AND is_active = 1;

CREATE INDEX IX_customer_addresses_customer ON customer_addresses(customer_id, is_active);

-- v6: the one shop (online and counter): exactly one row, store_settings_id = 1.
CREATE TABLE store_settings (
    store_settings_id INT NOT NULL CONSTRAINT DF_store_settings_id DEFAULT 1,
    store_name NVARCHAR(100) NOT NULL,
    phone VARCHAR(20) NULL,
    email VARCHAR(255) NULL,
    address NVARCHAR(500) NULL,
    receipt_footer NVARCHAR(255) NULL,
    updated_at DATETIME2 NOT NULL CONSTRAINT DF_store_settings_updated_at DEFAULT GETDATE(),
    updated_by_account_id INT NULL,
    -- v8: the bank account that receives top-ups ("Tài khoản nhận tiền nạp", the one to link with SePay)
    bank_code VARCHAR(20) NULL,
    bank_name NVARCHAR(100) NULL,
    bank_account_number VARCHAR(19) NULL,
    bank_account_holder VARCHAR(100) NULL,

    CONSTRAINT PK_store_settings PRIMARY KEY (store_settings_id),
    CONSTRAINT CK_store_settings_single CHECK (store_settings_id = 1),
    CONSTRAINT FK_store_settings_accounts
        FOREIGN KEY (updated_by_account_id) REFERENCES accounts(account_id)
);

INSERT INTO store_settings (store_settings_id, store_name, receipt_footer)
VALUES (1, N'LoveTee', N'Cảm ơn quý khách. Hẹn gặp lại!');

CREATE TABLE staff_profiles (
    staff_id INT IDENTITY(1,1) PRIMARY KEY,
    account_id INT NOT NULL UNIQUE,
    staff_code VARCHAR(50) NOT NULL UNIQUE,
    full_name NVARCHAR(100) NOT NULL,
    phone VARCHAR(20) NULL,
    position_name NVARCHAR(100) NULL,
    is_active BIT NOT NULL DEFAULT 1,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    CONSTRAINT FK_staff_profiles_accounts
        FOREIGN KEY (account_id) REFERENCES accounts(account_id)
);

CREATE UNIQUE INDEX UX_staff_profiles_phone_not_null
ON staff_profiles(phone)
WHERE phone IS NOT NULL;

CREATE TABLE pos_shifts (
    shift_id INT IDENTITY(1,1) PRIMARY KEY,
    staff_id INT NOT NULL,
    opened_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    closed_at DATETIME2 NULL,
    initial_cash DECIMAL(15,2) NOT NULL DEFAULT 0,
    expected_cash DECIMAL(15,2) NULL,
    actual_cash DECIMAL(15,2) NULL,
    note NVARCHAR(MAX) NULL,

    CONSTRAINT FK_pos_shifts_staff
        FOREIGN KEY (staff_id) REFERENCES staff_profiles(staff_id),
    CONSTRAINT CK_pos_shifts_cash CHECK (
        initial_cash >= 0
        AND (expected_cash IS NULL OR expected_cash >= 0)
        AND (actual_cash IS NULL OR actual_cash >= 0)
    )
);

-- v4: a staff member has at most one open shift (several staff members may have one each: several counters).
CREATE UNIQUE INDEX UX_pos_shifts_staff_open
ON pos_shifts(staff_id)
WHERE closed_at IS NULL;

CREATE TABLE couples (
    couple_id INT IDENTITY(1,1) PRIMARY KEY,
    owner_customer_id INT NOT NULL,
    partner_customer_id INT NULL,
    couple_name NVARCHAR(100) NULL,
    anniversary_date DATE NOT NULL,
    couple_photo_url NVARCHAR(500) NULL,
    shared_points INT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    -- v3: invitation (status 'pending' until the invited customer answers) and pairing time
    invited_phone VARCHAR(20) NULL,
    invited_customer_id INT NULL,
    invite_expires_at DATETIME2(0) NULL,
    paired_at DATETIME2(0) NULL,
    ended_at DATETIME2(0) NULL,

    CONSTRAINT FK_couples_owner_customer
        FOREIGN KEY (owner_customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT FK_couples_partner_customer
        FOREIGN KEY (partner_customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT CK_couples_status CHECK (status IN ('pending', 'active', 'declined', 'cancelled', 'expired', 'archived')),
    CONSTRAINT CK_couples_points CHECK (shared_points >= 0),
    CONSTRAINT CK_couples_two_people CHECK (
        partner_customer_id IS NULL OR partner_customer_id <> owner_customer_id
    ),
    CONSTRAINT FK_couples_invited_customer
        FOREIGN KEY (invited_customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT CK_couples_invited_not_owner CHECK (
        invited_customer_id IS NULL OR invited_customer_id <> owner_customer_id
    ),
    CONSTRAINT CK_couples_active_paired CHECK (status <> 'active' OR paired_at IS NOT NULL)
);

CREATE INDEX IX_couples_owner_status
ON couples(owner_customer_id, status);

CREATE INDEX IX_couples_partner_status
ON couples(partner_customer_id, status);

CREATE INDEX IX_couples_invited_status
ON couples(invited_customer_id, status);

-- =====================================================================
-- 2. PRODUCTS, CATEGORIES, VARIANTS, INVENTORY, BUNDLES
-- =====================================================================

CREATE TABLE categories (
    category_id INT IDENTITY(1,1) PRIMARY KEY,
    category_name NVARCHAR(100) NOT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    parent_id INT NULL,
    is_active BIT NOT NULL DEFAULT 1,
    -- v5: image (required by the backend for new categories), dates and the generated code DM0001
    image_url VARCHAR(500) NULL,
    created_at DATETIME2 NOT NULL CONSTRAINT DF_categories_created_at DEFAULT GETDATE(),
    updated_at DATETIME2 NOT NULL CONSTRAINT DF_categories_updated_at DEFAULT GETDATE(),
    category_code AS ('DM' + RIGHT('0000' + CAST(category_id AS VARCHAR(10)), 4)) PERSISTED,

    CONSTRAINT FK_categories_parent
        FOREIGN KEY (parent_id) REFERENCES categories(category_id)
);

CREATE UNIQUE INDEX UX_categories_category_code ON categories(category_code);

GO
-- v18: a product name without spaces around it, single spaces inside, in lower case
CREATE FUNCTION dbo.fn_product_name_key (@name NVARCHAR(200))
RETURNS NVARCHAR(200)
WITH SCHEMABINDING
AS
BEGIN
    DECLARE @key NVARCHAR(200) = REPLACE(REPLACE(REPLACE(REPLACE(@name, NCHAR(9), N' '), NCHAR(10), N' '), NCHAR(13), N' '), NCHAR(160), N' ');
    WHILE CHARINDEX(N'  ', @key) > 0
        SET @key = REPLACE(@key, N'  ', N' ');
    RETURN LOWER(LTRIM(RTRIM(@key)));
END
GO

CREATE TABLE products (
    product_id INT IDENTITY(1,1) PRIMARY KEY,
    category_id INT NOT NULL,
    product_name NVARCHAR(200) NOT NULL,
    slug VARCHAR(200) NOT NULL UNIQUE,
    description NVARCHAR(MAX) NULL,
    price_base DECIMAL(15,2) NOT NULL,
    allow_customization BIT NOT NULL DEFAULT 0,
    -- v26: sale price of one shirt (NULL = no discount) and its optional window
    sale_price DECIMAL(15,2) NULL,
    sale_starts_at DATETIME2(0) NULL,
    sale_ends_at DATETIME2(0) NULL,
    -- v20/v26: also sold as a pair; pair_price = sale price of a pair (NULL = the two original prices), optional window
    allow_pair BIT NOT NULL CONSTRAINT DF_products_allow_pair DEFAULT 0,
    pair_price DECIMAL(15,2) NULL,
    pair_sale_starts_at DATETIME2(0) NULL,
    pair_sale_ends_at DATETIME2(0) NULL,
    is_active BIT NOT NULL DEFAULT 1,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME2 NULL,
    -- v5: generated code SP000001
    product_code AS ('SP' + RIGHT('000000' + CAST(product_id AS VARCHAR(10)), 6)) PERSISTED,
    -- v18: the key that makes a name unique
    product_name_key AS dbo.fn_product_name_key(product_name) PERSISTED,

    CONSTRAINT FK_products_categories
        FOREIGN KEY (category_id) REFERENCES categories(category_id),
    CONSTRAINT CK_products_price_base CHECK (price_base >= 0),
    CONSTRAINT CK_products_pair_price CHECK (pair_price IS NULL OR (pair_price > 0 AND pair_price < 2 * price_base)),
    CONSTRAINT CK_products_sale_price CHECK (sale_price IS NULL OR (sale_price > 0 AND sale_price < price_base)),
    CONSTRAINT CK_products_sale_window CHECK (sale_starts_at IS NULL OR sale_ends_at IS NULL OR sale_starts_at < sale_ends_at),
    CONSTRAINT CK_products_pair_sale_window
        CHECK (pair_sale_starts_at IS NULL OR pair_sale_ends_at IS NULL OR pair_sale_starts_at < pair_sale_ends_at)
);

CREATE UNIQUE INDEX UX_products_product_code ON products(product_code);
CREATE UNIQUE INDEX UX_products_name_key ON products(product_name_key);

CREATE TABLE product_images (
    image_id INT IDENTITY(1,1) PRIMARY KEY,
    product_id INT NOT NULL,
    image_url VARCHAR(MAX) NOT NULL,
    is_thumbnail BIT NOT NULL DEFAULT 0,
    display_order INT NOT NULL DEFAULT 0,
    -- 0 = image removed by admin (soft delete), see database/migrations/001_product_images_is_active.sql
    is_active BIT NOT NULL CONSTRAINT DF_product_images_is_active DEFAULT 1,
    -- v19: NULL = main image of the product, otherwise the image of this colour (foreign key after product_colors)
    color_id INT NULL,

    CONSTRAINT FK_product_images_products
        FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
);

CREATE TABLE product_variants (
    variant_id INT IDENTITY(1,1) PRIMARY KEY,
    product_id INT NOT NULL,
    sku VARCHAR(50) NOT NULL UNIQUE,
    barcode VARCHAR(50) NULL,
    gender VARCHAR(10) NOT NULL,
    size VARCHAR(10) NOT NULL,
    color NVARCHAR(50) NOT NULL,
    price_override DECIMAL(15,2) NULL,
    weight_g INT NOT NULL DEFAULT 300,
    is_active BIT NOT NULL DEFAULT 1,

    CONSTRAINT FK_product_variants_products
        FOREIGN KEY (product_id) REFERENCES products(product_id),
    CONSTRAINT CK_product_variants_gender CHECK (gender IN ('male', 'female', 'unisex')),
    CONSTRAINT CK_product_variants_price CHECK (price_override IS NULL OR price_override >= 0),
    CONSTRAINT CK_product_variants_weight CHECK (weight_g > 0)
);

CREATE UNIQUE INDEX UX_product_variants_barcode_not_null
ON product_variants(barcode)
WHERE barcode IS NOT NULL;

-- v6: one stock row per variant (the shop has one stock for the online shop and the counter).
CREATE TABLE inventories (
    inventory_id INT IDENTITY(1,1) NOT NULL,
    variant_id INT NOT NULL,
    stock_quantity INT NOT NULL CONSTRAINT DF_inventories_stock_quantity DEFAULT 0,
    shelf_location NVARCHAR(50) NULL,
    updated_at DATETIME2 NOT NULL CONSTRAINT DF_inventories_updated_at DEFAULT GETDATE(),

    CONSTRAINT PK_inventories PRIMARY KEY (inventory_id),
    CONSTRAINT UQ_inventories_variant UNIQUE (variant_id),
    CONSTRAINT FK_inventories_variants
        FOREIGN KEY (variant_id) REFERENCES product_variants(variant_id),
    CONSTRAINT CK_inventories_stock CHECK (stock_quantity >= 0)
);

CREATE TABLE product_bundles (
    bundle_id INT IDENTITY(1,1) PRIMARY KEY,
    bundle_name NVARCHAR(200) NOT NULL,
    bundle_price DECIMAL(15,2) NOT NULL,
    is_active BIT NOT NULL DEFAULT 1,

    CONSTRAINT CK_product_bundles_price CHECK (bundle_price >= 0)
);

CREATE TABLE bundle_items (
    bundle_item_id INT IDENTITY(1,1) PRIMARY KEY,
    bundle_id INT NOT NULL,
    product_id INT NOT NULL,
    required_gender VARCHAR(10) NOT NULL,
    quantity INT NOT NULL DEFAULT 1,

    CONSTRAINT FK_bundle_items_bundles
        FOREIGN KEY (bundle_id) REFERENCES product_bundles(bundle_id) ON DELETE CASCADE,
    CONSTRAINT FK_bundle_items_products
        FOREIGN KEY (product_id) REFERENCES products(product_id),
    CONSTRAINT CK_bundle_items_gender CHECK (required_gender IN ('male', 'female', 'unisex')),
    CONSTRAINT CK_bundle_items_quantity CHECK (quantity > 0)
);

-- =====================================================================
-- 3. CART, CUSTOM REQUESTS, COUPLE WISHLIST
-- =====================================================================

CREATE TABLE cart_items (
    cart_item_id INT IDENTITY(1,1) PRIMARY KEY,
    customer_id INT NOT NULL,
    variant_id INT NULL,
    bundle_id INT NULL,
    -- v20: the two lines of one pair share it
    pair_group_id VARCHAR(36) NULL,
    quantity INT NOT NULL DEFAULT 1,
    updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    CONSTRAINT FK_cart_items_customers
        FOREIGN KEY (customer_id) REFERENCES customer_profiles(customer_id) ON DELETE CASCADE,
    CONSTRAINT FK_cart_items_variants
        FOREIGN KEY (variant_id) REFERENCES product_variants(variant_id),
    CONSTRAINT FK_cart_items_bundles
        FOREIGN KEY (bundle_id) REFERENCES product_bundles(bundle_id),
    CONSTRAINT CK_cart_items_target CHECK (
        (variant_id IS NOT NULL AND bundle_id IS NULL)
        OR (variant_id IS NULL AND bundle_id IS NOT NULL)
    ),
    CONSTRAINT CK_cart_items_quantity CHECK (quantity > 0)
);
CREATE INDEX IX_cart_items_pair_group ON cart_items(customer_id, pair_group_id) WHERE pair_group_id IS NOT NULL;

-- One custom request = one set of 1 or 2 shirts of the same product.
-- Column order matches a v1 database upgraded by migration 002.
CREATE TABLE custom_requests (
    custom_request_id INT IDENTITY(1,1) PRIMARY KEY,
    customer_id INT NOT NULL,
    couple_id INT NULL,
    product_id INT NOT NULL,
    request_code VARCHAR(50) NOT NULL UNIQUE,
    customer_note NVARCHAR(1000) NULL,
    staff_note NVARCHAR(1000) NULL,
    extra_fee DECIMAL(15,2) NOT NULL DEFAULT 0,          -- final custom fee, set by staff on approval
    status VARCHAR(30) NOT NULL DEFAULT 'submitted',
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    estimated_fee DECIMAL(15,2) NOT NULL
        CONSTRAINT DF_custom_requests_estimated_fee DEFAULT 0,  -- computed by the system from custom_fee_rules
    revision_count INT NOT NULL
        CONSTRAINT DF_custom_requests_revision_count DEFAULT 0,
    handled_by_account_id INT NULL,
    approved_at DATETIME2 NULL,
    quote_expires_at DATETIME2 NULL,
    invoice_id INT NULL,                                 -- current invoice; FK added after invoices is created

    CONSTRAINT FK_custom_requests_customers
        FOREIGN KEY (customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT FK_custom_requests_couples
        FOREIGN KEY (couple_id) REFERENCES couples(couple_id),
    CONSTRAINT FK_custom_requests_products
        FOREIGN KEY (product_id) REFERENCES products(product_id),
    CONSTRAINT FK_custom_requests_handled_by
        FOREIGN KEY (handled_by_account_id) REFERENCES accounts(account_id),
    CONSTRAINT CK_custom_requests_status CHECK (status IN (
        'submitted', 'reviewing', 'revision_required', 'approved', 'rejected',
        'printing', 'completed', 'cancelled', 'expired'
    )),
    CONSTRAINT CK_custom_requests_fees CHECK (estimated_fee >= 0 AND extra_fee >= 0),
    CONSTRAINT CK_custom_requests_revision CHECK (revision_count >= 0)
);

CREATE INDEX IX_custom_requests_customer_status
ON custom_requests(customer_id, status, updated_at);

CREATE INDEX IX_custom_requests_status_created
ON custom_requests(status, created_at);

-- One row per shirt of a custom request (display_order 1 or 2).
CREATE TABLE custom_request_items (
    item_id INT IDENTITY(1,1) PRIMARY KEY,
    custom_request_id INT NOT NULL,
    display_order TINYINT NOT NULL DEFAULT 1,
    wearer_label NVARCHAR(50) NULL,
    variant_id INT NOT NULL,
    custom_type VARCHAR(20) NOT NULL,          -- print | embroidery
    placement VARCHAR(30) NOT NULL,            -- front_center | chest_left | back_center
    text_content NVARCHAR(100) NULL,
    font_style VARCHAR(50) NULL,
    text_color VARCHAR(7) NULL,                -- #RRGGBB
    image_url VARCHAR(500) NULL,
    preview_url VARCHAR(500) NULL,             -- PNG mockup the customer saw
    estimated_item_fee DECIMAL(15,2) NOT NULL DEFAULT 0,

    CONSTRAINT FK_custom_request_items_requests
        FOREIGN KEY (custom_request_id) REFERENCES custom_requests(custom_request_id) ON DELETE CASCADE,
    CONSTRAINT FK_custom_request_items_variants
        FOREIGN KEY (variant_id) REFERENCES product_variants(variant_id),
    CONSTRAINT UQ_custom_request_items_order UNIQUE (custom_request_id, display_order),
    CONSTRAINT CK_custom_request_items_order CHECK (display_order BETWEEN 1 AND 2),
    CONSTRAINT CK_custom_request_items_type CHECK (custom_type IN ('print', 'embroidery')),
    CONSTRAINT CK_custom_request_items_placement CHECK (placement IN ('front_center', 'chest_left', 'back_center')),
    CONSTRAINT CK_custom_request_items_content CHECK (text_content IS NOT NULL OR image_url IS NOT NULL),
    CONSTRAINT CK_custom_request_items_embroidery CHECK (custom_type <> 'embroidery' OR image_url IS NULL),
    CONSTRAINT CK_custom_request_items_fee CHECK (estimated_item_fee >= 0)
);

-- Status timeline of a custom request. changed_by_account_id NULL = system (expiry job).
CREATE TABLE custom_request_histories (
    history_id INT IDENTITY(1,1) PRIMARY KEY,
    custom_request_id INT NOT NULL,
    status_from VARCHAR(30) NULL,
    status_to VARCHAR(30) NOT NULL,
    changed_by_account_id INT NULL,
    note NVARCHAR(1000) NULL,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    CONSTRAINT FK_custom_request_histories_requests
        FOREIGN KEY (custom_request_id) REFERENCES custom_requests(custom_request_id) ON DELETE CASCADE,
    CONSTRAINT FK_custom_request_histories_accounts
        FOREIGN KEY (changed_by_account_id) REFERENCES accounts(account_id)
);

CREATE INDEX IX_custom_request_histories_request
ON custom_request_histories(custom_request_id, created_at);

-- Custom fees editable by admins.
CREATE TABLE custom_fee_rules (
    rule_id INT IDENTITY(1,1) PRIMARY KEY,
    rule_key VARCHAR(50) NOT NULL UNIQUE,
    rule_name NVARCHAR(100) NOT NULL,
    fee_amount DECIMAL(15,2) NOT NULL,
    is_active BIT NOT NULL DEFAULT 1,
    updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    CONSTRAINT CK_custom_fee_rules_key CHECK (rule_key IN (
        'print_text', 'print_image', 'print_text_image', 'embroidery_text', 'surcharge_back_center'
    )),
    CONSTRAINT CK_custom_fee_rules_fee CHECK (fee_amount >= 0)
);

INSERT INTO custom_fee_rules (rule_key, rule_name, fee_amount) VALUES
    ('print_text',            N'In chữ',              30000),
    ('print_image',           N'In hình',             50000),
    ('print_text_image',      N'In hình + chữ',       60000),
    ('embroidery_text',       N'Thêu chữ',            80000),
    ('surcharge_back_center', N'Phụ thu in mặt lưng', 10000);

CREATE TABLE couple_wishlists (
    wishlist_id INT IDENTITY(1,1) PRIMARY KEY,
    couple_id INT NOT NULL,
    product_id INT NOT NULL,
    added_by_customer_id INT NOT NULL,
    note NVARCHAR(255) NULL,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    CONSTRAINT FK_couple_wishlists_couples
        FOREIGN KEY (couple_id) REFERENCES couples(couple_id),
    CONSTRAINT FK_couple_wishlists_products
        FOREIGN KEY (product_id) REFERENCES products(product_id),
    CONSTRAINT FK_couple_wishlists_added_by
        FOREIGN KEY (added_by_customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT UQ_couple_wishlists UNIQUE (couple_id, product_id)
);

-- =====================================================================
-- 4. VOUCHERS, LOVE DAY MILESTONES, CUSTOMER VOUCHERS
-- =====================================================================

CREATE TABLE vouchers (
    voucher_id INT IDENTITY(1,1) PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    title NVARCHAR(200) NOT NULL,
    discount_type VARCHAR(20) NOT NULL,
    discount_value DECIMAL(15,2) NOT NULL,
    min_invoice_value DECIMAL(15,2) NOT NULL DEFAULT 0,
    max_discount_amount DECIMAL(15,2) NULL,
    usage_limit INT NOT NULL DEFAULT 0,
    used_count INT NOT NULL DEFAULT 0,
    is_couple_only BIT NOT NULL DEFAULT 0,
    start_date DATETIME2 NOT NULL,
    end_date DATETIME2 NOT NULL,
    is_active BIT NOT NULL DEFAULT 1,
    -- v3: 1 = public code any customer may type (once per customer), 0 = only when issued
    is_public BIT NOT NULL CONSTRAINT DF_vouchers_is_public DEFAULT 0,

    CONSTRAINT CK_vouchers_discount_type CHECK (discount_type IN ('percent', 'fixed', 'gift', 'free_shipping')),
    CONSTRAINT CK_vouchers_discount_value CHECK (discount_value >= 0),
    CONSTRAINT CK_vouchers_min_invoice CHECK (min_invoice_value >= 0),
    CONSTRAINT CK_vouchers_usage CHECK (usage_limit >= 0 AND used_count >= 0),
    CONSTRAINT CK_vouchers_date CHECK (end_date > start_date)
);

CREATE TABLE milestones (
    milestone_id INT IDENTITY(1,1) PRIMARY KEY,
    milestone_name NVARCHAR(100) NOT NULL,
    required_days INT NOT NULL,
    reward_type VARCHAR(20) NOT NULL DEFAULT 'voucher',
    voucher_id INT NULL,
    description NVARCHAR(255) NULL,
    is_active BIT NOT NULL DEFAULT 1,
    -- v3: reward settings and timestamps
    reward_points INT NULL,
    created_at DATETIME2 NOT NULL CONSTRAINT DF_milestones_created_at DEFAULT SYSDATETIME(),
    updated_at DATETIME2 NOT NULL CONSTRAINT DF_milestones_updated_at DEFAULT SYSDATETIME(),
    -- v5: generated code CM001
    milestone_code AS ('CM' + RIGHT('000' + CAST(milestone_id AS VARCHAR(10)), 3)) PERSISTED,

    CONSTRAINT FK_milestones_vouchers
        FOREIGN KEY (voucher_id) REFERENCES vouchers(voucher_id),
    CONSTRAINT CK_milestones_days CHECK (required_days > 0),
    CONSTRAINT CK_milestones_reward_type CHECK (reward_type IN ('voucher', 'gift', 'points')),
    CONSTRAINT CK_milestones_reward_points CHECK (reward_points IS NULL OR reward_points > 0),
    CONSTRAINT CK_milestones_reward_config CHECK (
        (reward_type <> 'voucher' OR voucher_id IS NOT NULL)
        AND (reward_type <> 'points' OR reward_points IS NOT NULL)
    )
);

-- One active milestone per number of days.
CREATE UNIQUE INDEX UX_milestones_required_days_active
ON milestones(required_days)
WHERE is_active = 1;

CREATE UNIQUE INDEX UX_milestones_milestone_code ON milestones(milestone_code);

CREATE TABLE customer_vouchers (
    customer_voucher_id INT IDENTITY(1,1) PRIMARY KEY,
    customer_id INT NOT NULL,
    couple_id INT NULL,
    voucher_id INT NOT NULL,
    milestone_id INT NULL,
    assigned_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    expires_at DATETIME2 NULL,
    used_at DATETIME2 NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'available',

    CONSTRAINT FK_customer_vouchers_customers
        FOREIGN KEY (customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT FK_customer_vouchers_couples
        FOREIGN KEY (couple_id) REFERENCES couples(couple_id),
    CONSTRAINT FK_customer_vouchers_vouchers
        FOREIGN KEY (voucher_id) REFERENCES vouchers(voucher_id),
    CONSTRAINT FK_customer_vouchers_milestones
        FOREIGN KEY (milestone_id) REFERENCES milestones(milestone_id),
    CONSTRAINT CK_customer_vouchers_status CHECK (status IN ('available', 'used', 'expired', 'cancelled')),
    CONSTRAINT CK_customer_vouchers_expiry CHECK (expires_at IS NULL OR expires_at > assigned_at)
);

CREATE INDEX IX_customer_vouchers_customer_status
ON customer_vouchers(customer_id, status);

CREATE INDEX IX_customer_vouchers_couple_status
ON customer_vouchers(couple_id, status);

CREATE TABLE couple_milestone_rewards (
    reward_id INT IDENTITY(1,1) PRIMARY KEY,
    couple_id INT NOT NULL,
    milestone_id INT NOT NULL,
    customer_voucher_id INT NULL,
    achieved_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    claimed_at DATETIME2 NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'achieved',
    -- v3: physical gift handed over by the shop
    fulfilled_at DATETIME2 NULL,

    CONSTRAINT FK_couple_milestone_rewards_couples
        FOREIGN KEY (couple_id) REFERENCES couples(couple_id),
    CONSTRAINT FK_couple_milestone_rewards_milestones
        FOREIGN KEY (milestone_id) REFERENCES milestones(milestone_id),
    CONSTRAINT FK_couple_milestone_rewards_customer_vouchers
        FOREIGN KEY (customer_voucher_id) REFERENCES customer_vouchers(customer_voucher_id),
    CONSTRAINT UQ_couple_milestone_rewards UNIQUE (couple_id, milestone_id),
    CONSTRAINT CK_couple_milestone_rewards_status CHECK (status IN ('achieved', 'claimed', 'expired'))
);

-- =====================================================================
-- 5. INVOICES, INVOICE DETAILS, PAYMENT TRANSACTIONS
-- =====================================================================

CREATE TABLE invoices (
    invoice_id INT IDENTITY(1,1) PRIMARY KEY,
    invoice_code VARCHAR(50) NOT NULL UNIQUE,
    invoice_channel VARCHAR(20) NOT NULL DEFAULT 'online',

    seller_staff_id INT NULL,
    shift_id INT NULL,

    customer_id INT NULL,
    couple_id INT NULL,

    buyer_name NVARCHAR(100) NULL,
    buyer_phone VARCHAR(20) NULL,

    receiver_name NVARCHAR(100) NULL,
    receiver_phone VARCHAR(20) NULL,
    receiver_full_address NVARCHAR(MAX) NULL,

    subtotal_amount DECIMAL(15,2) NOT NULL,
    customization_fee DECIMAL(15,2) NOT NULL DEFAULT 0,
    discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    shipping_fee DECIMAL(15,2) NOT NULL DEFAULT 0,
    shipping_distance_m INT NULL,                  -- v25: driving distance from the shop (metres), from the map API
    shipping_duration_s INT NULL,                  -- v25: driving time of that route (seconds)
    shipping_source VARCHAR(20) NULL,              -- v25: goong | osrm | estimate
    grand_total DECIMAL(15,2) NOT NULL,

    invoice_status VARCHAR(30) NOT NULL DEFAULT 'pending',
    payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid',
    shipping_status VARCHAR(30) NOT NULL DEFAULT 'not_required',
    carrier_name NVARCHAR(100) NULL,
    tracking_code VARCHAR(100) NULL,
    payment_expires_at DATETIME2(0) NULL,       -- v12: online order waiting for a transfer keeps its goods until then
    confirm_reminded_at DATETIME2(0) NULL,      -- v24: the admins were reminded the order still waits for confirmation

    note NVARCHAR(MAX) NULL,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    -- v11: when the invoice became completed (revenue date)
    completed_at DATETIME2 NULL,

    CONSTRAINT FK_invoices_staff
        FOREIGN KEY (seller_staff_id) REFERENCES staff_profiles(staff_id),
    CONSTRAINT FK_invoices_shifts
        FOREIGN KEY (shift_id) REFERENCES pos_shifts(shift_id),
    CONSTRAINT FK_invoices_customers
        FOREIGN KEY (customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT FK_invoices_couples
        FOREIGN KEY (couple_id) REFERENCES couples(couple_id),
    CONSTRAINT CK_invoices_channel CHECK (invoice_channel IN ('online', 'pos')),
    CONSTRAINT CK_invoices_status CHECK (
        invoice_status IN ('pending', 'confirmed', 'processing', 'shipping', 'completed', 'cancelled', 'refunded')
    ),
    CONSTRAINT CK_invoices_payment_status CHECK (payment_status IN ('unpaid', 'partial', 'paid', 'refunded')),
    CONSTRAINT CK_invoices_shipping_status CHECK (
        shipping_status IN ('not_required', 'pending', 'shipping', 'delivered', 'failed', 'returned')
    ),
    CONSTRAINT CK_invoices_amounts CHECK (
        subtotal_amount >= 0
        AND customization_fee >= 0
        AND discount_amount >= 0
        AND shipping_fee >= 0
        AND grand_total >= 0
    )
);

CREATE INDEX IX_invoices_customer_created
ON invoices(customer_id, created_at);

CREATE INDEX IX_invoices_created
ON invoices(created_at);

CREATE INDEX IX_invoices_completed
ON invoices(completed_at);
CREATE INDEX IX_invoices_payment_expiry
ON invoices(payment_expires_at)
WHERE payment_expires_at IS NOT NULL;

CREATE TABLE invoice_details (
    invoice_detail_id INT IDENTITY(1,1) PRIMARY KEY,
    invoice_id INT NOT NULL,
    variant_id INT NULL,
    bundle_id INT NULL,
    custom_request_id INT NULL,
    -- v20: the two lines of one pair share it
    pair_group_id VARCHAR(36) NULL,

    product_name_snapshot NVARCHAR(200) NOT NULL,
    sku_snapshot VARCHAR(50) NULL,
    option_snapshot NVARCHAR(255) NULL,

    quantity INT NOT NULL,
    unit_price DECIMAL(15,2) NOT NULL,
    line_total DECIMAL(15,2) NOT NULL,
    original_unit_price DECIMAL(15,2) NULL,     -- v26: original price of a unit sold at a discount
    custom_request_item_id INT NULL,            -- shirt of a custom request (v2)

    CONSTRAINT FK_invoice_details_invoices
        FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id) ON DELETE CASCADE,
    CONSTRAINT FK_invoice_details_variants
        FOREIGN KEY (variant_id) REFERENCES product_variants(variant_id),
    CONSTRAINT FK_invoice_details_bundles
        FOREIGN KEY (bundle_id) REFERENCES product_bundles(bundle_id),
    CONSTRAINT FK_invoice_details_custom_requests
        FOREIGN KEY (custom_request_id) REFERENCES custom_requests(custom_request_id),
    CONSTRAINT FK_invoice_details_custom_request_items
        FOREIGN KEY (custom_request_item_id) REFERENCES custom_request_items(item_id),
    CONSTRAINT CK_invoice_details_target CHECK (
        (variant_id IS NOT NULL AND bundle_id IS NULL)
        OR (variant_id IS NULL AND bundle_id IS NOT NULL)
    ),
    CONSTRAINT CK_invoice_details_quantity CHECK (quantity > 0),
    CONSTRAINT CK_invoice_details_price CHECK (unit_price >= 0 AND line_total >= 0)
);

CREATE INDEX IX_invoice_details_custom_request
ON invoice_details(custom_request_id)
WHERE custom_request_id IS NOT NULL;

-- invoices is created after custom_requests, so this FK is added here.
ALTER TABLE custom_requests ADD CONSTRAINT FK_custom_requests_invoices
    FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id);

CREATE TABLE invoice_vouchers (
    invoice_voucher_id INT IDENTITY(1,1) PRIMARY KEY,
    invoice_id INT NOT NULL,
    voucher_id INT NOT NULL,
    customer_voucher_id INT NULL,
    discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0,

    CONSTRAINT FK_invoice_vouchers_invoices
        FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id) ON DELETE CASCADE,
    CONSTRAINT FK_invoice_vouchers_vouchers
        FOREIGN KEY (voucher_id) REFERENCES vouchers(voucher_id),
    CONSTRAINT FK_invoice_vouchers_customer_vouchers
        FOREIGN KEY (customer_voucher_id) REFERENCES customer_vouchers(customer_voucher_id),
    CONSTRAINT CK_invoice_vouchers_discount CHECK (discount_amount >= 0)
);

CREATE TABLE payment_transactions (
    payment_transaction_id INT IDENTITY(1,1) PRIMARY KEY,
    invoice_id INT NOT NULL,
    payment_method VARCHAR(30) NOT NULL,
    amount DECIMAL(15,2) NOT NULL,
    cash_given DECIMAL(15,2) NULL,
    change_amount DECIMAL(15,2) NULL,
    provider_transaction_id VARCHAR(100) NULL,
    transaction_note NVARCHAR(255) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    paid_at DATETIME2 NULL,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    CONSTRAINT FK_payment_transactions_invoices
        FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id) ON DELETE CASCADE,
    CONSTRAINT CK_payment_transactions_method CHECK (
        payment_method IN ('cod', 'cash', 'bank_transfer', 'vnpay', 'momo', 'card_pos', 'wallet', 'exchange')
    ),
    CONSTRAINT CK_payment_transactions_status CHECK (status IN ('pending', 'success', 'failed', 'refunded')),
    CONSTRAINT CK_payment_transactions_amount CHECK (
        amount > 0
        AND (cash_given IS NULL OR cash_given >= 0)
        AND (change_amount IS NULL OR change_amount >= 0)
    )
);

CREATE INDEX IX_payment_transactions_invoice
ON payment_transactions(invoice_id);

CREATE UNIQUE INDEX UX_payment_transactions_provider_not_null
ON payment_transactions(provider_transaction_id)
WHERE provider_transaction_id IS NOT NULL;

CREATE TABLE invoice_histories (
    history_id INT IDENTITY(1,1) PRIMARY KEY,
    invoice_id INT NOT NULL,
    status_from VARCHAR(30) NULL,
    status_to VARCHAR(30) NOT NULL,
    updated_by_account_id INT NULL,
    note NVARCHAR(MAX) NULL,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    CONSTRAINT FK_invoice_histories_invoices
        FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id) ON DELETE CASCADE,
    CONSTRAINT FK_invoice_histories_accounts
        FOREIGN KEY (updated_by_account_id) REFERENCES accounts(account_id)
);

-- v5: stock documents. A receipt (PN), stocktake (PK) or disposal (PH) of the stock; its lines are the
-- stock_movements rows carrying its document_id. v11: issues (PX).
CREATE TABLE stock_documents (
    document_id INT IDENTITY(1,1) PRIMARY KEY,
    document_code AS (CASE document_type WHEN 'import' THEN 'PN' WHEN 'export' THEN 'PX' WHEN 'adjust' THEN 'PK' ELSE 'PH' END
        + RIGHT('000000' + CAST(document_id AS VARCHAR(10)), 6)) PERSISTED,
    document_type VARCHAR(20) NOT NULL,
    supplier_name NVARCHAR(150) NULL,
    note NVARCHAR(255) NULL,
    -- v19: "Tổng số lượng nhập" of a receipt; the backend requires its lines to add up to it
    declared_quantity INT NULL,
    created_by_account_id INT NOT NULL,
    created_at DATETIME2(0) NOT NULL CONSTRAINT DF_stock_documents_created_at DEFAULT SYSDATETIME(),

    CONSTRAINT FK_stock_documents_accounts
        FOREIGN KEY (created_by_account_id) REFERENCES accounts(account_id),
    CONSTRAINT CK_stock_documents_declared_quantity CHECK (declared_quantity IS NULL OR declared_quantity > 0),
    CONSTRAINT CK_stock_documents_type CHECK (document_type IN ('import', 'export', 'adjust', 'dispose'))
);

CREATE UNIQUE INDEX UX_stock_documents_code ON stock_documents(document_code);
CREATE INDEX IX_stock_documents_created ON stock_documents(created_at);

-- v4: stock ledger. Every change of inventories.stock_quantity writes one row in the same transaction.
-- v5: document_id, types dispose (xuất huỷ) and discontinue (ngừng kinh doanh).
CREATE TABLE stock_movements (
    movement_id INT IDENTITY(1,1) PRIMARY KEY,
    variant_id INT NOT NULL,
    change_qty INT NOT NULL,
    qty_after INT NOT NULL,
    type VARCHAR(20) NOT NULL,
    reason NVARCHAR(255) NULL,
    invoice_id INT NULL,
    created_by_account_id INT NOT NULL,
    created_at DATETIME2(0) NOT NULL CONSTRAINT DF_stock_movements_created_at DEFAULT SYSDATETIME(),
    document_id INT NULL,

    CONSTRAINT FK_stock_movements_variants
        FOREIGN KEY (variant_id) REFERENCES product_variants(variant_id),
    CONSTRAINT FK_stock_movements_invoices
        FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id),
    CONSTRAINT FK_stock_movements_accounts
        FOREIGN KEY (created_by_account_id) REFERENCES accounts(account_id),
    CONSTRAINT FK_stock_movements_documents
        FOREIGN KEY (document_id) REFERENCES stock_documents(document_id),
    CONSTRAINT CK_stock_movements_type CHECK (
        type IN ('import', 'export', 'adjust', 'dispose', 'discontinue', 'pos_sale', 'online_sale', 'cancel_restore', 'pos_return')
    ),
    CONSTRAINT CK_stock_movements_qty CHECK (change_qty <> 0 AND qty_after >= 0)
);

CREATE INDEX IX_stock_movements_variant
ON stock_movements(variant_id, created_at);

CREATE INDEX IX_stock_movements_invoice
ON stock_movements(invoice_id)
WHERE invoice_id IS NOT NULL;

CREATE INDEX IX_stock_movements_document
ON stock_movements(document_id)
WHERE document_id IS NOT NULL;

-- v12: an invoice takes / gives back the goods of a SKU once
CREATE UNIQUE INDEX UX_stock_movements_once
ON stock_movements(invoice_id, variant_id, type)
WHERE invoice_id IS NOT NULL AND type IN ('online_sale', 'pos_sale', 'cancel_restore');

CREATE TABLE couple_point_logs (
    log_id INT IDENTITY(1,1) PRIMARY KEY,
    couple_id INT NOT NULL,
    invoice_id INT NULL,
    points_change INT NOT NULL,
    reason NVARCHAR(255) NULL,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    CONSTRAINT FK_couple_point_logs_couples
        FOREIGN KEY (couple_id) REFERENCES couples(couple_id),
    CONSTRAINT FK_couple_point_logs_invoices
        FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id)
);

-- =====================================================================
-- 6. NOTIFICATIONS (shared by all modules)
-- =====================================================================

CREATE TABLE notifications (
    notification_id INT IDENTITY(1,1) PRIMARY KEY,
    account_id INT NOT NULL,
    type VARCHAR(40) NOT NULL,
    title NVARCHAR(200) NOT NULL,
    content NVARCHAR(500) NULL,
    ref_type VARCHAR(30) NULL,
    ref_id INT NULL,
    is_read BIT NOT NULL DEFAULT 0,
    read_at DATETIME2 NULL,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    CONSTRAINT FK_notifications_accounts
        FOREIGN KEY (account_id) REFERENCES accounts(account_id),
    CONSTRAINT CK_notifications_type CHECK (type IN (
        'custom_submitted', 'custom_resubmitted', 'custom_approved', 'custom_revision_required',
        'custom_rejected', 'custom_printing', 'custom_completed', 'custom_expired', 'custom_cancelled',
        'custom_inquiry_submitted', 'custom_inquiry_accepted', 'custom_inquiry_cancelled',
        'invoice_status', 'milestone_reward', 'system', 'wallet'
    )),
    CONSTRAINT CK_notifications_ref_type CHECK (
        ref_type IS NULL OR ref_type IN ('custom_request', 'custom_inquiry', 'invoice', 'customer_voucher',
                                         'wallet_topup', 'wallet_withdrawal')
    )
);

CREATE INDEX IX_notifications_account_read
ON notifications(account_id, is_read, created_at DESC);

-- =====================================================================
-- 7. RETURNS AND REVIEWS - PHASE 2
-- =====================================================================

CREATE TABLE invoice_returns (
    return_id INT IDENTITY(1,1) PRIMARY KEY,
    invoice_id INT NOT NULL,
    customer_id INT NOT NULL,
    reason NVARCHAR(100) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'requested',
    refund_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    note NVARCHAR(MAX) NULL,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    CONSTRAINT FK_invoice_returns_invoices
        FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id),
    CONSTRAINT FK_invoice_returns_customers
        FOREIGN KEY (customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT CK_invoice_returns_status CHECK (status IN ('requested', 'approved', 'rejected', 'completed')),
    CONSTRAINT CK_invoice_returns_refund CHECK (refund_amount >= 0)
);

CREATE TABLE invoice_return_items (
    return_item_id INT IDENTITY(1,1) PRIMARY KEY,
    return_id INT NOT NULL,
    invoice_detail_id INT NOT NULL,
    quantity INT NOT NULL,
    new_variant_id INT NULL,

    CONSTRAINT FK_invoice_return_items_returns
        FOREIGN KEY (return_id) REFERENCES invoice_returns(return_id),
    CONSTRAINT FK_invoice_return_items_invoice_details
        FOREIGN KEY (invoice_detail_id) REFERENCES invoice_details(invoice_detail_id),
    CONSTRAINT FK_invoice_return_items_variants
        FOREIGN KEY (new_variant_id) REFERENCES product_variants(variant_id),
    CONSTRAINT CK_invoice_return_items_quantity CHECK (quantity > 0)
);

CREATE TABLE reviews (
    review_id INT IDENTITY(1,1) PRIMARY KEY,
    product_id INT NOT NULL,
    customer_id INT NOT NULL,
    invoice_id INT NOT NULL,
    rating INT NOT NULL,
    comment NVARCHAR(MAX) NULL,
    is_approved BIT NOT NULL DEFAULT 1,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    CONSTRAINT FK_reviews_products
        FOREIGN KEY (product_id) REFERENCES products(product_id),
    CONSTRAINT FK_reviews_customers
        FOREIGN KEY (customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT FK_reviews_invoices
        FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id),
    CONSTRAINT CK_reviews_rating CHECK (rating BETWEEN 1 AND 5),
    CONSTRAINT UQ_reviews_customer_invoice_product UNIQUE (customer_id, invoice_id, product_id)
);

-- =====================================================================
-- v8: Ví LoveTee
-- =====================================================================

CREATE TABLE wallet_transactions (
    wallet_transaction_id INT IDENTITY(1,1) CONSTRAINT PK_wallet_transactions PRIMARY KEY,
    customer_id INT NOT NULL,
    type VARCHAR(30) NOT NULL,
    amount DECIMAL(15,2) NOT NULL,          -- signed: + into the wallet, - out of it
    balance_after DECIMAL(15,2) NOT NULL,
    reference_type VARCHAR(20) NULL,
    reference_id INT NULL,
    note NVARCHAR(255) NULL,
    created_by_account_id INT NULL,
    created_at DATETIME2(0) NOT NULL CONSTRAINT DF_wallet_transactions_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT FK_wallet_transactions_customers FOREIGN KEY (customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT FK_wallet_transactions_accounts FOREIGN KEY (created_by_account_id) REFERENCES accounts(account_id),
    CONSTRAINT CK_wallet_transactions_type CHECK (type IN ('topup', 'withdraw', 'withdraw_reversal', 'payment_out',
        'payment_reversal', 'refund_in', 'admin_adjust')),
    CONSTRAINT CK_wallet_transactions_reference CHECK (reference_type IS NULL OR reference_type IN ('invoice', 'topup', 'withdrawal', 'adjust')),
    CONSTRAINT CK_wallet_transactions_amount CHECK (amount <> 0 AND balance_after >= 0)
);
CREATE INDEX IX_wallet_transactions_customer ON wallet_transactions(customer_id, created_at);
CREATE INDEX IX_wallet_transactions_reference ON wallet_transactions(reference_type, reference_id);

CREATE TABLE customer_bank_accounts (
    bank_account_id INT IDENTITY(1,1) CONSTRAINT PK_customer_bank_accounts PRIMARY KEY,
    customer_id INT NOT NULL,
    bank_code VARCHAR(20) NOT NULL,
    bank_name NVARCHAR(100) NOT NULL,
    account_number VARCHAR(19) NOT NULL,
    account_holder VARCHAR(100) NOT NULL,   -- IN HOA KHÔNG DẤU, as printed by the bank
    is_default BIT NOT NULL CONSTRAINT DF_customer_bank_accounts_is_default DEFAULT 0,
    status VARCHAR(30) NOT NULL CONSTRAINT DF_customer_bank_accounts_status DEFAULT 'pending_verification',
    is_active BIT NOT NULL CONSTRAINT DF_customer_bank_accounts_is_active DEFAULT 1,
    verified_at DATETIME2(0) NULL,
    created_at DATETIME2(0) NOT NULL CONSTRAINT DF_customer_bank_accounts_created_at DEFAULT SYSDATETIME(),
    updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_customer_bank_accounts_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT FK_customer_bank_accounts_customers FOREIGN KEY (customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT CK_customer_bank_accounts_status CHECK (status IN ('pending_verification', 'verified', 'rejected')),
    CONSTRAINT CK_customer_bank_accounts_number CHECK (LEN(account_number) BETWEEN 6 AND 19 AND account_number NOT LIKE '%[^0-9]%')
);
CREATE UNIQUE INDEX UX_customer_bank_accounts_number ON customer_bank_accounts(customer_id, bank_code, account_number) WHERE is_active = 1;
CREATE UNIQUE INDEX UX_customer_bank_accounts_default ON customer_bank_accounts(customer_id) WHERE is_default = 1 AND is_active = 1;

CREATE TABLE wallet_topups (
    topup_id INT IDENTITY(1,1) CONSTRAINT PK_wallet_topups PRIMARY KEY,
    topup_code AS ('LTNAP' + RIGHT('000000' + CAST(topup_id AS VARCHAR(10)), 6)) PERSISTED,
    customer_id INT NOT NULL,
    amount DECIMAL(15,2) NOT NULL,
    status VARCHAR(20) NOT NULL CONSTRAINT DF_wallet_topups_status DEFAULT 'pending',
    provider VARCHAR(20) NOT NULL,
    provider_transaction_id VARCHAR(100) NULL,
    received_amount DECIMAL(15,2) NULL,
    late_payment BIT NOT NULL CONSTRAINT DF_wallet_topups_late_payment DEFAULT 0,
    admin_note NVARCHAR(255) NULL,
    processed_by_account_id INT NULL,
    expires_at DATETIME2(0) NOT NULL,
    completed_at DATETIME2(0) NULL,
    created_at DATETIME2(0) NOT NULL CONSTRAINT DF_wallet_topups_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT FK_wallet_topups_customers FOREIGN KEY (customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT FK_wallet_topups_accounts FOREIGN KEY (processed_by_account_id) REFERENCES accounts(account_id),
    CONSTRAINT CK_wallet_topups_status CHECK (status IN ('pending', 'completed', 'expired', 'cancelled', 'mismatch')),
    CONSTRAINT CK_wallet_topups_amount CHECK (amount > 0 AND (received_amount IS NULL OR received_amount > 0))
);
CREATE UNIQUE INDEX UX_wallet_topups_code ON wallet_topups(topup_code);
CREATE UNIQUE INDEX UX_wallet_topups_provider_transaction ON wallet_topups(provider, provider_transaction_id)
    WHERE provider_transaction_id IS NOT NULL;
CREATE INDEX IX_wallet_topups_customer ON wallet_topups(customer_id, created_at);
CREATE INDEX IX_wallet_topups_status ON wallet_topups(status, expires_at);

CREATE TABLE wallet_withdrawals (
    withdrawal_id INT IDENTITY(1,1) CONSTRAINT PK_wallet_withdrawals PRIMARY KEY,
    withdrawal_code AS ('LTRUT' + RIGHT('000000' + CAST(withdrawal_id AS VARCHAR(10)), 6)) PERSISTED,
    customer_id INT NOT NULL,
    bank_account_id INT NOT NULL,
    bank_code VARCHAR(20) NOT NULL,             -- snapshots: a later change of the bank account does not touch it
    bank_name NVARCHAR(100) NOT NULL,
    account_number VARCHAR(19) NOT NULL,
    account_holder VARCHAR(100) NOT NULL,
    amount DECIMAL(15,2) NOT NULL,
    fee DECIMAL(15,2) NOT NULL CONSTRAINT DF_wallet_withdrawals_fee DEFAULT 0,
    status VARCHAR(20) NOT NULL CONSTRAINT DF_wallet_withdrawals_status DEFAULT 'pending',
    reject_reason NVARCHAR(255) NULL,
    transfer_reference VARCHAR(100) NULL,
    processed_by_account_id INT NULL,
    processed_at DATETIME2(0) NULL,
    created_at DATETIME2(0) NOT NULL CONSTRAINT DF_wallet_withdrawals_created_at DEFAULT SYSDATETIME(),
    updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_wallet_withdrawals_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT FK_wallet_withdrawals_customers FOREIGN KEY (customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT FK_wallet_withdrawals_bank_accounts FOREIGN KEY (bank_account_id) REFERENCES customer_bank_accounts(bank_account_id),
    CONSTRAINT FK_wallet_withdrawals_accounts FOREIGN KEY (processed_by_account_id) REFERENCES accounts(account_id),
    CONSTRAINT CK_wallet_withdrawals_status CHECK (status IN ('pending', 'approved', 'completed', 'rejected', 'cancelled')),
    CONSTRAINT CK_wallet_withdrawals_amount CHECK (amount > 0 AND fee >= 0)
);
CREATE UNIQUE INDEX UX_wallet_withdrawals_code ON wallet_withdrawals(withdrawal_code);
CREATE INDEX IX_wallet_withdrawals_customer ON wallet_withdrawals(customer_id, created_at);
CREATE INDEX IX_wallet_withdrawals_status ON wallet_withdrawals(status, created_at);

CREATE TABLE payment_webhook_events (
    event_id INT IDENTITY(1,1) CONSTRAINT PK_payment_webhook_events PRIMARY KEY,
    provider VARCHAR(20) NOT NULL,
    provider_transaction_id VARCHAR(100) NOT NULL,
    amount DECIMAL(15,2) NOT NULL,
    content NVARCHAR(500) NULL,
    receiving_account VARCHAR(30) NULL,
    transaction_time DATETIME2(0) NULL,
    result VARCHAR(20) NOT NULL,                -- matched | mismatch | late | unmatched
    topup_id INT NULL,
    received_at DATETIME2(0) NOT NULL CONSTRAINT DF_payment_webhook_events_received_at DEFAULT SYSDATETIME(),
    CONSTRAINT FK_payment_webhook_events_topups FOREIGN KEY (topup_id) REFERENCES wallet_topups(topup_id),
    CONSTRAINT CK_payment_webhook_events_result CHECK (result IN ('matched', 'mismatch', 'late', 'unmatched'))
);
CREATE UNIQUE INDEX UX_payment_webhook_events_transaction ON payment_webhook_events(provider, provider_transaction_id);

-- =====================================================================
-- v9: simple custom form ("Gửi ý tưởng áo custom"). The shop accepts the idea (then calls the customer and works
-- outside the website) or cancels it with a reason; the customer is notified either way.
-- =====================================================================

-- "Mẫu khách đã làm" shown on the custom page (admin adds / hides them, never deletes)
CREATE TABLE custom_samples (
    sample_id INT IDENTITY(1,1) CONSTRAINT PK_custom_samples PRIMARY KEY,
    title NVARCHAR(150) NOT NULL,
    image_url NVARCHAR(500) NOT NULL,
    display_order INT NOT NULL CONSTRAINT DF_custom_samples_display_order DEFAULT 0,
    is_active BIT NOT NULL CONSTRAINT DF_custom_samples_is_active DEFAULT 1,
    created_at DATETIME2(0) NOT NULL CONSTRAINT DF_custom_samples_created_at DEFAULT SYSDATETIME(),
    updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_custom_samples_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT CK_custom_samples_display_order CHECK (display_order >= 0)
);

CREATE TABLE custom_inquiries (
    inquiry_id INT IDENTITY(1,1) CONSTRAINT PK_custom_inquiries PRIMARY KEY,
    inquiry_code AS ('LTC' + RIGHT('000000' + CAST(inquiry_id AS VARCHAR(10)), 6)) PERSISTED,
    customer_id INT NOT NULL,
    status VARCHAR(20) NOT NULL CONSTRAINT DF_custom_inquiries_status DEFAULT 'pending',
    quantity_type VARCHAR(10) NOT NULL,
    group_size INT NULL,
    sizes NVARCHAR(200) NULL,
    shirt_color NVARCHAR(50) NULL,
    custom_style VARCHAR(20) NULL,
    needed_by DATE NULL,
    description NVARCHAR(2000) NOT NULL,
    note NVARCHAR(1000) NULL,
    contact_name NVARCHAR(100) NOT NULL,
    contact_phone VARCHAR(15) NOT NULL,
    zalo_phone VARCHAR(15) NULL,
    sample_id INT NULL,
    sample_title NVARCHAR(150) NULL,          -- snapshots: the sample may be edited or hidden later
    sample_image_url NVARCHAR(500) NULL,
    cancel_reason NVARCHAR(500) NULL,
    processed_by_account_id INT NULL,
    processed_at DATETIME2(0) NULL,
    client_token VARCHAR(36) NULL,
    created_at DATETIME2(0) NOT NULL CONSTRAINT DF_custom_inquiries_created_at DEFAULT SYSDATETIME(),
    updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_custom_inquiries_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT FK_custom_inquiries_customers FOREIGN KEY (customer_id) REFERENCES customer_profiles(customer_id),
    CONSTRAINT FK_custom_inquiries_samples FOREIGN KEY (sample_id) REFERENCES custom_samples(sample_id),
    CONSTRAINT FK_custom_inquiries_accounts FOREIGN KEY (processed_by_account_id) REFERENCES accounts(account_id),
    CONSTRAINT CK_custom_inquiries_status CHECK (status IN ('pending', 'accepted', 'cancelled')),
    CONSTRAINT CK_custom_inquiries_quantity CHECK (
        (quantity_type IN ('single', 'couple') AND group_size IS NULL)
        OR (quantity_type = 'group' AND group_size BETWEEN 3 AND 500)),
    CONSTRAINT CK_custom_inquiries_style CHECK (
        custom_style IS NULL OR custom_style IN ('print_text', 'print_image', 'embroidery', 'unsure')),
    CONSTRAINT CK_custom_inquiries_cancel_reason CHECK (status <> 'cancelled' OR cancel_reason IS NOT NULL),
    CONSTRAINT CK_custom_inquiries_processed CHECK (status = 'pending' OR processed_at IS NOT NULL)
);
CREATE UNIQUE INDEX UX_custom_inquiries_code ON custom_inquiries(inquiry_code);
-- the same form sent twice (double click, lost answer) creates one inquiry
CREATE UNIQUE INDEX UX_custom_inquiries_client_token ON custom_inquiries(customer_id, client_token)
    WHERE client_token IS NOT NULL;
CREATE INDEX IX_custom_inquiries_customer ON custom_inquiries(customer_id, status, created_at);
CREATE INDEX IX_custom_inquiries_status ON custom_inquiries(status, created_at);

-- reference images: the files are private (not served under /uploads/**), only the owner and the admin read them
CREATE TABLE custom_inquiry_images (
    image_id INT IDENTITY(1,1) CONSTRAINT PK_custom_inquiry_images PRIMARY KEY,
    inquiry_id INT NOT NULL,
    storage_key NVARCHAR(300) NOT NULL,       -- path inside the private upload folder
    content_type VARCHAR(50) NOT NULL,
    file_size BIGINT NOT NULL,
    display_order INT NOT NULL,
    CONSTRAINT FK_custom_inquiry_images_inquiries FOREIGN KEY (inquiry_id) REFERENCES custom_inquiries(inquiry_id),
    CONSTRAINT CK_custom_inquiry_images_order CHECK (display_order >= 1),
    CONSTRAINT CK_custom_inquiry_images_size CHECK (file_size > 0)
);
CREATE INDEX IX_custom_inquiry_images_inquiry ON custom_inquiry_images(inquiry_id, display_order);


-- v10: the sizes and colours the admin can choose for a product ("Size & màu sắc" of Quản lý sản phẩm). Variants keep the
-- size and colour as text (the SKU is built from it); these lists decide what can be chosen. Never deleted: is_active = 0
-- hides an entry from the product form while the variants that use it keep it.
CREATE TABLE product_sizes (
    size_id INT IDENTITY(1,1) CONSTRAINT PK_product_sizes PRIMARY KEY,
    size_name VARCHAR(10) NOT NULL,
    display_order INT NOT NULL CONSTRAINT DF_product_sizes_display_order DEFAULT 0,
    is_active BIT NOT NULL CONSTRAINT DF_product_sizes_is_active DEFAULT 1,
    created_at DATETIME2(0) NOT NULL CONSTRAINT DF_product_sizes_created_at DEFAULT SYSDATETIME(),
    updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_product_sizes_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT CK_product_sizes_name CHECK (LEN(LTRIM(RTRIM(size_name))) > 0),
    CONSTRAINT CK_product_sizes_display_order CHECK (display_order >= 0)
);
CREATE UNIQUE INDEX UX_product_sizes_name ON product_sizes(size_name);

CREATE TABLE product_colors (
    color_id INT IDENTITY(1,1) CONSTRAINT PK_product_colors PRIMARY KEY,
    color_name NVARCHAR(50) NOT NULL,
    hex_code VARCHAR(7) NOT NULL,              -- #RRGGBB, the swatch shown in the shop
    display_order INT NOT NULL CONSTRAINT DF_product_colors_display_order DEFAULT 0,
    is_active BIT NOT NULL CONSTRAINT DF_product_colors_is_active DEFAULT 1,
    created_at DATETIME2(0) NOT NULL CONSTRAINT DF_product_colors_created_at DEFAULT SYSDATETIME(),
    updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_product_colors_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT CK_product_colors_name CHECK (LEN(LTRIM(RTRIM(color_name))) > 0),
    CONSTRAINT CK_product_colors_hex CHECK (hex_code LIKE '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'),
    CONSTRAINT CK_product_colors_display_order CHECK (display_order >= 0)
);
CREATE UNIQUE INDEX UX_product_colors_name ON product_colors(color_name);
-- v19: images per colour
ALTER TABLE product_images ADD CONSTRAINT FK_product_images_colors FOREIGN KEY (color_id) REFERENCES product_colors(color_id);
CREATE INDEX IX_product_images_product_color ON product_images(product_id, color_id);

-- v12: QR bank transfer at the counter. A request LTQ000123 of the exact amount is shown as a VietQR of the shop account;
-- the payment webhook (shared with the wallet top-ups) reports the money (paid); one paid transfer pays one counter invoice.
CREATE TABLE pos_transfer_requests (
    transfer_id INT IDENTITY(1,1) CONSTRAINT PK_pos_transfer_requests PRIMARY KEY,
    transfer_code AS ('LTQ' + RIGHT('000000' + CAST(transfer_id AS VARCHAR(10)), 6)) PERSISTED,
    amount DECIMAL(15,2) NOT NULL,
    status VARCHAR(20) NOT NULL CONSTRAINT DF_pos_transfer_requests_status DEFAULT 'pending',
    created_by_account_id INT NOT NULL,
    provider VARCHAR(30) NULL,
    provider_transaction_id VARCHAR(100) NULL,
    received_amount DECIMAL(15,2) NULL,
    paid_at DATETIME2(0) NULL,
    invoice_id INT NULL,
    created_at DATETIME2(0) NOT NULL CONSTRAINT DF_pos_transfer_requests_created_at DEFAULT SYSDATETIME(),
    expires_at DATETIME2(0) NOT NULL,
    CONSTRAINT CK_pos_transfer_requests_amount CHECK (amount > 0),
    CONSTRAINT CK_pos_transfer_requests_status CHECK (status IN ('pending', 'paid', 'mismatch', 'used', 'expired', 'cancelled')),
    CONSTRAINT FK_pos_transfer_requests_account FOREIGN KEY (created_by_account_id) REFERENCES accounts(account_id),
    CONSTRAINT FK_pos_transfer_requests_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id)
);
CREATE UNIQUE INDEX UX_pos_transfer_requests_code ON pos_transfer_requests(transfer_code);
CREATE UNIQUE INDEX UX_pos_transfer_requests_invoice ON pos_transfer_requests(invoice_id) WHERE invoice_id IS NOT NULL;
ALTER TABLE payment_webhook_events ADD pos_transfer_id INT NULL
    CONSTRAINT FK_payment_webhook_events_pos_transfer FOREIGN KEY REFERENCES pos_transfer_requests(transfer_id);

-- v13: purchase price and cost. unit_cost = giá nhập of a receipt line; cost_price = giá vốn, the weighted average of
-- the purchases (NULL = never bought with a price). A sale price under it needs the admin's confirmation.
ALTER TABLE stock_movements ADD unit_cost DECIMAL(15,2) NULL
    CONSTRAINT CK_stock_movements_unit_cost CHECK (unit_cost IS NULL OR unit_cost >= 0);
ALTER TABLE product_variants ADD cost_price DECIMAL(15,2) NULL
    CONSTRAINT CK_product_variants_cost_price CHECK (cost_price IS NULL OR cost_price >= 0);

-- v14: "Lịch kỷ niệm". The shop greets a couple once per coming moment (a Love Milestone or a whole year together):
-- both members are notified, optionally with a voucher shared by the couple.
CREATE TABLE couple_greetings (
    greeting_id INT IDENTITY(1,1) PRIMARY KEY,
    couple_id INT NOT NULL,
    moment_name NVARCHAR(150) NOT NULL,
    moment_days INT NOT NULL,
    message NVARCHAR(500) NOT NULL,
    customer_voucher_id INT NULL,
    sent_by_account_id INT NULL,
    sent_at DATETIME2(0) NOT NULL CONSTRAINT DF_couple_greetings_sent_at DEFAULT SYSDATETIME(),
    CONSTRAINT FK_couple_greetings_couple FOREIGN KEY (couple_id) REFERENCES couples(couple_id),
    CONSTRAINT FK_couple_greetings_customer_voucher FOREIGN KEY (customer_voucher_id)
        REFERENCES customer_vouchers(customer_voucher_id),
    CONSTRAINT FK_couple_greetings_account FOREIGN KEY (sent_by_account_id) REFERENCES accounts(account_id),
    CONSTRAINT CK_couple_greetings_moment_days CHECK (moment_days > 0)
);
CREATE INDEX IX_couple_greetings_couple ON couple_greetings(couple_id, moment_days);

-- v15: returns and exchanges at the counter (within 7 days of a counter sale; v21: shift_id NULL, no shift any more). returned_value =
-- value of the goods given back; refund_amount = money given back (cash / bank transfer) after an exchange took its part.
CREATE TABLE pos_returns (
    return_id INT IDENTITY(1,1) CONSTRAINT PK_pos_returns PRIMARY KEY,
    return_code AS ('TH' + RIGHT('000000' + CAST(return_id AS VARCHAR(10)), 6)) PERSISTED,
    invoice_id INT NOT NULL,
    shift_id INT NULL,
    staff_id INT NOT NULL,
    returned_value DECIMAL(15,2) NOT NULL,
    refund_amount DECIMAL(15,2) NOT NULL,
    refund_method VARCHAR(20) NULL,
    exchange_invoice_id INT NULL,
    reason NVARCHAR(255) NOT NULL,
    created_by_account_id INT NOT NULL,
    created_at DATETIME2(0) NOT NULL CONSTRAINT DF_pos_returns_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT FK_pos_returns_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id),
    CONSTRAINT FK_pos_returns_shift FOREIGN KEY (shift_id) REFERENCES pos_shifts(shift_id),
    CONSTRAINT FK_pos_returns_exchange_invoice FOREIGN KEY (exchange_invoice_id) REFERENCES invoices(invoice_id),
    CONSTRAINT FK_pos_returns_account FOREIGN KEY (created_by_account_id) REFERENCES accounts(account_id),
    CONSTRAINT CK_pos_returns_amounts CHECK (returned_value > 0 AND refund_amount >= 0 AND refund_amount <= returned_value),
    CONSTRAINT CK_pos_returns_refund_method CHECK (
        (refund_amount = 0 AND refund_method IS NULL) OR (refund_amount > 0 AND refund_method IN ('cash', 'bank_transfer')))
);
CREATE UNIQUE INDEX UX_pos_returns_code ON pos_returns(return_code);
CREATE INDEX IX_pos_returns_invoice ON pos_returns(invoice_id);
CREATE INDEX IX_pos_returns_shift ON pos_returns(shift_id);
CREATE TABLE pos_return_lines (
    return_line_id INT IDENTITY(1,1) CONSTRAINT PK_pos_return_lines PRIMARY KEY,
    return_id INT NOT NULL,
    invoice_detail_id INT NOT NULL,
    variant_id INT NOT NULL,
    quantity INT NOT NULL,
    returned_value DECIMAL(15,2) NOT NULL,
    CONSTRAINT FK_pos_return_lines_return FOREIGN KEY (return_id) REFERENCES pos_returns(return_id),
    CONSTRAINT FK_pos_return_lines_detail FOREIGN KEY (invoice_detail_id) REFERENCES invoice_details(invoice_detail_id),
    CONSTRAINT FK_pos_return_lines_variant FOREIGN KEY (variant_id) REFERENCES product_variants(variant_id),
    CONSTRAINT CK_pos_return_lines_quantity CHECK (quantity > 0),
    CONSTRAINT CK_pos_return_lines_value CHECK (returned_value >= 0)
);
CREATE INDEX IX_pos_return_lines_detail ON pos_return_lines(invoice_detail_id);

INSERT INTO product_sizes (size_name, display_order)
VALUES ('S', 1), ('M', 2), ('L', 3), ('XL', 4), ('XXL', 5), ('Free', 6);

INSERT INTO product_colors (color_name, hex_code, display_order)
VALUES (N'Trắng', '#FFFFFF', 1), (N'Đen', '#111827', 2), (N'Hồng', '#FBCFE8', 3), (N'Đỏ', '#E11D48', 4),
       (N'Xanh', '#3B82F6', 5), (N'Vàng', '#FACC15', 6);

-- =====================================================================
-- IMPORTANT BUSINESS RULES FOR APPLICATION LAYER
-- =====================================================================
-- 1. One invoice can have many payment_transactions.
--    Example POS split payment:
--      invoice grand_total = 500000
--      payment_transactions row 1: cash, amount = 200000
--      payment_transactions row 2: bank_transfer, amount = 300000
--
-- 2. payment_status should be updated by service logic:
--      success payment sum = 0            -> unpaid
--      success payment sum < grand_total  -> partial
--      success payment sum >= grand_total -> paid
--
-- 3. receiver_name, receiver_phone, receiver_full_address are invoice snapshots.
--    If customer updates address later, old invoice data must not change.
--
-- 4. product_name_snapshot, sku_snapshot, option_snapshot are invoice detail
--    snapshots. If product name, SKU, size, or color changes later, old invoice
--    details still keep the original sold information.
-- =====================================================================
-- v27 (lật thẻ nhận voucher): card_flip_plays, one free flip per customer per Vietnam day; the prize is a private
--   single-use voucher issued in the same transaction. Upgrade with database/migrations/027_card_flip_minigame.sql.
USE CouplesClothingDB_Reviewed;
GO
IF OBJECT_ID('dbo.card_flip_plays', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.card_flip_plays (
        play_id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        customer_id INT NOT NULL REFERENCES dbo.customer_profiles(customer_id),
        played_on DATE NOT NULL,
        played_at DATETIME2(0) NOT NULL,
        card_index INT NOT NULL CHECK (card_index BETWEEN 0 AND 5),
        customer_voucher_id INT NOT NULL REFERENCES dbo.customer_vouchers(customer_voucher_id),
        CONSTRAINT UQ_card_flip_customer_day UNIQUE (customer_id, played_on),
        CONSTRAINT UQ_card_flip_reward UNIQUE (customer_voucher_id)
    );
END;
GO

-- v28 (chương trình giảm giá): promotions (code KM + 6 digits, one percentage off 1-90, window [starts_at, ends_at),
--   on/off) and promotion_products. The price before vouchers = original x (100 - percent) / 100 rounded to 1.000 d.
--   products.sale_price / sale_starts_at / sale_ends_at are retired (kept, always NULL).
--   Upgrade with database/migrations/028_promotions.sql.
IF OBJECT_ID('dbo.promotions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.promotions (
        promotion_id INT IDENTITY(1,1) NOT NULL,
        promotion_code AS ('KM' + RIGHT('000000' + CAST(promotion_id AS VARCHAR(10)), 6)) PERSISTED,
        promotion_name NVARCHAR(200) NOT NULL,
        discount_percent INT NOT NULL,
        starts_at DATETIME2(0) NOT NULL,
        ends_at DATETIME2(0) NOT NULL,
        is_active BIT NOT NULL CONSTRAINT DF_promotions_is_active DEFAULT 1,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_promotions_created_at DEFAULT SYSDATETIME(),
        updated_at DATETIME2(0) NULL,
        created_by_account_id INT NULL,
        CONSTRAINT PK_promotions PRIMARY KEY (promotion_id),
        CONSTRAINT CK_promotions_percent CHECK (discount_percent BETWEEN 1 AND 90),
        CONSTRAINT CK_promotions_window CHECK (ends_at > starts_at),
        CONSTRAINT FK_promotions_created_by FOREIGN KEY (created_by_account_id) REFERENCES dbo.accounts(account_id)
    );
    CREATE UNIQUE INDEX UX_promotions_code ON dbo.promotions(promotion_code);
    CREATE INDEX IX_promotions_window ON dbo.promotions(is_active, starts_at, ends_at);
END;
GO
IF OBJECT_ID('dbo.promotion_products', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.promotion_products (
        promotion_id INT NOT NULL,
        product_id INT NOT NULL,
        CONSTRAINT PK_promotion_products PRIMARY KEY (promotion_id, product_id),
        CONSTRAINT FK_promotion_products_promotion FOREIGN KEY (promotion_id) REFERENCES dbo.promotions(promotion_id) ON DELETE CASCADE,
        CONSTRAINT FK_promotion_products_product FOREIGN KEY (product_id) REFERENCES dbo.products(product_id)
    );
    CREATE INDEX IX_promotion_products_product ON dbo.promotion_products(product_id);
END;
GO

-- =====================================================================
-- v29: voucher groups (discount / free shipping / gift), channel, first order only, gift items (products.is_gift).
-- Same as migrations/029_voucher_groups_and_gifts.sql.
-- =====================================================================
IF COL_LENGTH('dbo.products', 'is_gift') IS NULL
    ALTER TABLE dbo.products ADD is_gift BIT NOT NULL CONSTRAINT DF_products_is_gift DEFAULT 0;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_products_is_gift' AND object_id = OBJECT_ID('dbo.products'))
    CREATE INDEX IX_products_is_gift ON dbo.products (is_gift, is_active);
GO
-- gift items need a category (products.category_id NOT NULL): a hidden one, never shown in the shop
IF NOT EXISTS (SELECT 1 FROM dbo.categories WHERE slug = 'qua-tang-he-thong')
    INSERT INTO dbo.categories (category_name, slug, parent_id, is_active, image_url, created_at, updated_at)
    VALUES (N'Quà tặng (hệ thống)', 'qua-tang-he-thong', NULL, 0, NULL, SYSDATETIME(), SYSDATETIME());
GO

IF COL_LENGTH('dbo.vouchers', 'channel') IS NULL
    ALTER TABLE dbo.vouchers ADD channel VARCHAR(10) NOT NULL CONSTRAINT DF_vouchers_channel DEFAULT 'all';
GO
IF COL_LENGTH('dbo.vouchers', 'first_order_only') IS NULL
    ALTER TABLE dbo.vouchers ADD first_order_only BIT NOT NULL CONSTRAINT DF_vouchers_first_order_only DEFAULT 0;
GO
IF COL_LENGTH('dbo.vouchers', 'gift_variant_id') IS NULL
    ALTER TABLE dbo.vouchers ADD gift_variant_id INT NULL
        CONSTRAINT FK_vouchers_gift_variant FOREIGN KEY REFERENCES dbo.product_variants (variant_id);
GO
IF COL_LENGTH('dbo.vouchers', 'gift_quantity') IS NULL
    ALTER TABLE dbo.vouchers ADD gift_quantity INT NULL;
GO
UPDATE dbo.vouchers SET channel = 'online' WHERE discount_type = 'free_shipping' AND channel <> 'online';
UPDATE dbo.vouchers SET discount_value = 0 WHERE discount_type IN ('free_shipping', 'gift') AND discount_value <> 0;
UPDATE dbo.vouchers SET is_active = 0 WHERE discount_type = 'gift' AND (gift_variant_id IS NULL OR gift_quantity IS NULL);
GO
IF OBJECT_ID('dbo.CK_vouchers_channel', 'C') IS NULL
    ALTER TABLE dbo.vouchers ADD CONSTRAINT CK_vouchers_channel CHECK (channel IN ('all', 'online', 'pos'));
GO
IF OBJECT_ID('dbo.CK_vouchers_free_shipping_online', 'C') IS NULL
    ALTER TABLE dbo.vouchers ADD CONSTRAINT CK_vouchers_free_shipping_online
        CHECK (discount_type <> 'free_shipping' OR channel = 'online');
GO
IF OBJECT_ID('dbo.CK_vouchers_gift_quantity', 'C') IS NULL
    ALTER TABLE dbo.vouchers ADD CONSTRAINT CK_vouchers_gift_quantity
        CHECK (gift_quantity IS NULL OR gift_quantity BETWEEN 1 AND 5);
GO
IF OBJECT_ID('dbo.CK_vouchers_gift_columns', 'C') IS NULL
    ALTER TABLE dbo.vouchers ADD CONSTRAINT CK_vouchers_gift_columns
        CHECK ((discount_type = 'gift' AND ((gift_variant_id IS NOT NULL AND gift_quantity IS NOT NULL) OR is_active = 0))
            OR (discount_type <> 'gift' AND gift_variant_id IS NULL AND gift_quantity IS NULL));
GO
IF COL_LENGTH('dbo.invoice_details', 'is_gift') IS NULL
    ALTER TABLE dbo.invoice_details ADD is_gift BIT NOT NULL CONSTRAINT DF_invoice_details_is_gift DEFAULT 0;
GO

-- v30 (gắp gấu): card_flip_plays gets play_no (3 free plays per customer per Vietnam day) and prize_type
--   (voucher | gift | miss, a miss has no voucher). Upgrade with database/migrations/030_claw_machine.sql.
IF COL_LENGTH('dbo.card_flip_plays', 'play_no') IS NULL
    ALTER TABLE dbo.card_flip_plays ADD play_no TINYINT NOT NULL CONSTRAINT DF_card_flip_play_no DEFAULT 1;
GO
IF COL_LENGTH('dbo.card_flip_plays', 'prize_type') IS NULL
    ALTER TABLE dbo.card_flip_plays ADD prize_type VARCHAR(10) NOT NULL CONSTRAINT DF_card_flip_prize_type DEFAULT 'voucher';
GO
IF OBJECT_ID('dbo.CK_card_flip_play_no', 'C') IS NULL
    ALTER TABLE dbo.card_flip_plays ADD CONSTRAINT CK_card_flip_play_no CHECK (play_no BETWEEN 1 AND 3);
GO
IF OBJECT_ID('dbo.CK_card_flip_prize_type', 'C') IS NULL
    ALTER TABLE dbo.card_flip_plays ADD CONSTRAINT CK_card_flip_prize_type CHECK (prize_type IN ('voucher', 'gift', 'miss'));
GO

IF OBJECT_ID('dbo.UQ_card_flip_customer_day', 'UQ') IS NOT NULL
    ALTER TABLE dbo.card_flip_plays DROP CONSTRAINT UQ_card_flip_customer_day;
GO
IF OBJECT_ID('dbo.UQ_card_flip_customer_day_play', 'UQ') IS NULL
    ALTER TABLE dbo.card_flip_plays ADD CONSTRAINT UQ_card_flip_customer_day_play UNIQUE (customer_id, played_on, play_no);
GO

IF OBJECT_ID('dbo.UQ_card_flip_reward', 'UQ') IS NOT NULL
    ALTER TABLE dbo.card_flip_plays DROP CONSTRAINT UQ_card_flip_reward;
GO
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.card_flip_plays')
           AND name = 'customer_voucher_id' AND is_nullable = 0)
    ALTER TABLE dbo.card_flip_plays ALTER COLUMN customer_voucher_id INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_card_flip_reward' AND object_id = OBJECT_ID('dbo.card_flip_plays'))
    CREATE UNIQUE INDEX UX_card_flip_reward ON dbo.card_flip_plays (customer_voucher_id) WHERE customer_voucher_id IS NOT NULL;
GO
IF OBJECT_ID('dbo.CK_card_flip_reward', 'C') IS NULL
    ALTER TABLE dbo.card_flip_plays ADD CONSTRAINT CK_card_flip_reward
        CHECK ((prize_type = 'miss' AND customer_voucher_id IS NULL) OR (prize_type <> 'miss' AND customer_voucher_id IS NOT NULL));
GO
