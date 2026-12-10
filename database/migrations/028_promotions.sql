-- =====================================================================
-- LoveTee migration 028 - "Chương trình giảm giá" (promotions)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 027 (structure v27)
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   promotions          : a sale campaign (code KM + 6 digits, name, one percentage off 1-90, window [starts_at, ends_at),
--                         on/off). The price of its products before vouchers = original price x (100 - percent) / 100,
--                         rounded to 1.000 d; vouchers still apply on top of that price.
--   promotion_products  : the products of a campaign (a product is in at most one enabled campaign at a time; the
--                         backend checks overlapping windows).
--   The single sale of the product form (products.sale_price / sale_starts_at / sale_ends_at) is retired: every product
--   with a sale price becomes part of a campaign "Giảm giá chuyển từ sản phẩm" (grouped by percentage and window), then
--   the three columns are cleared. They are kept (unused) like other retired columns. Nothing else is changed.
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
IF OBJECT_ID('dbo.products') IS NULL OR COL_LENGTH('dbo.products', 'sale_price') IS NULL
   OR OBJECT_ID('dbo.card_flip_plays', 'U') IS NULL
BEGIN
    RAISERROR(N'Migration 028 dừng, chưa thay đổi gì: database chưa đủ các migration trước. Hãy chạy đến migrations/027_card_flip_minigame.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

PRINT N'[1] promotions';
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
END
GO

PRINT N'[2] promotion_products';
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
END
GO

PRINT N'[3] product sale prices become campaigns';
IF EXISTS (SELECT 1 FROM dbo.products WHERE sale_price IS NOT NULL)
BEGIN
    BEGIN TRANSACTION;
    DECLARE @groups TABLE (pct INT, starts_at DATETIME2(0), ends_at DATETIME2(0));
    INSERT INTO @groups (pct, starts_at, ends_at)
    SELECT DISTINCT
        CASE WHEN p.pct < 1 THEN 1 WHEN p.pct > 90 THEN 90 ELSE p.pct END,
        COALESCE(p.sale_starts_at, CAST(SYSDATETIME() AS DATETIME2(0))),
        COALESCE(p.sale_ends_at, DATEADD(YEAR, 1, CAST(SYSDATETIME() AS DATETIME2(0))))
    FROM (SELECT CAST(ROUND((1 - sale_price / price_base) * 100, 0) AS INT) AS pct, sale_starts_at, sale_ends_at
          FROM dbo.products WHERE sale_price IS NOT NULL AND price_base > 0) p;

    DELETE FROM @groups WHERE ends_at <= starts_at;

    INSERT INTO dbo.promotions (promotion_name, discount_percent, starts_at, ends_at, is_active)
    SELECT N'Giảm giá chuyển từ sản phẩm (-' + CAST(pct AS NVARCHAR(3)) + N'%)', pct, starts_at, ends_at,
           CASE WHEN ends_at > SYSDATETIME() THEN 1 ELSE 0 END
    FROM @groups;

    INSERT INTO dbo.promotion_products (promotion_id, product_id)
    SELECT DISTINCT pr.promotion_id, p.product_id
    FROM dbo.products p
    CROSS APPLY (SELECT CASE WHEN x.pct < 1 THEN 1 WHEN x.pct > 90 THEN 90 ELSE x.pct END AS pct
                 FROM (SELECT CAST(ROUND((1 - p.sale_price / p.price_base) * 100, 0) AS INT) AS pct) x) c
    JOIN dbo.promotions pr ON pr.discount_percent = c.pct
         AND pr.starts_at = COALESCE(p.sale_starts_at, pr.starts_at)
         AND pr.ends_at = COALESCE(p.sale_ends_at, pr.ends_at)
         AND pr.promotion_name LIKE N'Giảm giá chuyển từ sản phẩm%'
    WHERE p.sale_price IS NOT NULL AND p.price_base > 0
      AND NOT EXISTS (SELECT 1 FROM dbo.promotion_products pp WHERE pp.product_id = p.product_id AND pp.promotion_id = pr.promotion_id);

    UPDATE dbo.products SET sale_price = NULL, sale_starts_at = NULL, sale_ends_at = NULL WHERE sale_price IS NOT NULL;
    COMMIT TRANSACTION;
END
GO

PRINT N'Migration 028 xong.';
GO
SET NOEXEC OFF;
GO
