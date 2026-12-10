-- =====================================================================
-- LoveTee migration 029 - voucher groups, channel, first order, gift items
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 028 (structure v28)
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   products.is_gift          : 1 = a gift item ("Quà tặng"): sold at 0 d, never listed in the shop, the cart, the POS
--                               sale list or the campaigns; it has one default variant whose stock, receipts (cost)
--                               and movements use the normal inventory tables.
--   vouchers.channel          : all | online | pos. Free-shipping vouchers are online only.
--   vouchers.first_order_only : 1 = only for a customer without any invoice (cancelled / refunded ones not counted).
--   vouchers.gift_variant_id  : gift vouchers: the gift item variant handed over with the order,
--   vouchers.gift_quantity      and how many (1-5). Required for gift vouchers, NULL for the others.
--   categories 'qua-tang-he-thong': hidden category of the gift items (products.category_id is required).
--   invoice_details.is_gift   : 1 = a gift line (unit price 0) added by a gift voucher.
--   Free-shipping and gift vouchers get discount_value 0 (only max_discount_amount counts for free shipping).
--   A gift voucher without a gift item (none in the reviewed data) is switched off.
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
IF OBJECT_ID('dbo.promotions', 'U') IS NULL OR OBJECT_ID('dbo.promotion_products', 'U') IS NULL
BEGIN
    RAISERROR(N'Migration 029 dừng, chưa thay đổi gì: database chưa đủ các migration trước. Hãy chạy đến migrations/028_promotions.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] products.is_gift';
IF COL_LENGTH('dbo.products', 'is_gift') IS NULL
    ALTER TABLE dbo.products ADD is_gift BIT NOT NULL CONSTRAINT DF_products_is_gift DEFAULT 0;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_products_is_gift' AND object_id = OBJECT_ID('dbo.products'))
    CREATE INDEX IX_products_is_gift ON dbo.products (is_gift, is_active);
GO

PRINT N'[1b] category of gift items';
-- gift items need a category (products.category_id NOT NULL): a hidden one, never shown in the shop
IF NOT EXISTS (SELECT 1 FROM dbo.categories WHERE slug = 'qua-tang-he-thong')
    INSERT INTO dbo.categories (category_name, slug, parent_id, is_active, image_url, created_at, updated_at)
    VALUES (N'Quà tặng (hệ thống)', 'qua-tang-he-thong', NULL, 0, NULL, SYSDATETIME(), SYSDATETIME());
GO

PRINT N'[2] vouchers: channel, first_order_only, gift';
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

PRINT N'[3] vouchers: existing data';
UPDATE dbo.vouchers SET channel = 'online' WHERE discount_type = 'free_shipping' AND channel <> 'online';
UPDATE dbo.vouchers SET discount_value = 0 WHERE discount_type IN ('free_shipping', 'gift') AND discount_value <> 0;
UPDATE dbo.vouchers SET is_active = 0 WHERE discount_type = 'gift' AND (gift_variant_id IS NULL OR gift_quantity IS NULL);
-- gift columns only on gift vouchers (rows created before this migration have them NULL already)
UPDATE dbo.vouchers SET gift_variant_id = NULL, gift_quantity = NULL
WHERE discount_type <> 'gift' AND (gift_variant_id IS NOT NULL OR gift_quantity IS NOT NULL);
GO

PRINT N'[4] vouchers: checks';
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
-- a gift voucher names its gift (an old one without a gift is switched off above and may stay without until edited);
-- the other types never carry a gift
IF OBJECT_ID('dbo.CK_vouchers_gift_columns', 'C') IS NULL
    ALTER TABLE dbo.vouchers ADD CONSTRAINT CK_vouchers_gift_columns
        CHECK ((discount_type = 'gift' AND ((gift_variant_id IS NOT NULL AND gift_quantity IS NOT NULL) OR is_active = 0))
            OR (discount_type <> 'gift' AND gift_variant_id IS NULL AND gift_quantity IS NULL));
GO

PRINT N'[5] invoice_details.is_gift';
IF COL_LENGTH('dbo.invoice_details', 'is_gift') IS NULL
    ALTER TABLE dbo.invoice_details ADD is_gift BIT NOT NULL CONSTRAINT DF_invoice_details_is_gift DEFAULT 0;
GO

PRINT N'Migration 029 done.';
GO
SET NOEXEC OFF;
GO
