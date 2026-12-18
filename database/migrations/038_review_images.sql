-- =====================================================================
-- LoveTee migration 038 - đánh giá sản phẩm kèm hình ảnh
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 037
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
-- - reviews.updated_at: lần sửa gần nhất (khách sửa được trong 30 ngày kể từ lúc gửi), NULL = chưa sửa.
-- - review_images: tối đa 5 ảnh đang dùng mỗi đánh giá (kiểm tra ở backend). Khách gỡ ảnh = is_active 0,
--   admin ẩn ảnh vi phạm = is_hidden 1. Không xoá cứng dòng nào.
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

IF COL_LENGTH('dbo.reviews', 'updated_at') IS NULL
    ALTER TABLE dbo.reviews ADD updated_at DATETIME2(0) NULL;
GO

IF OBJECT_ID('dbo.review_images') IS NULL
BEGIN
    CREATE TABLE dbo.review_images (
        image_id      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_review_images PRIMARY KEY,
        review_id     INT NOT NULL CONSTRAINT FK_review_images_review REFERENCES dbo.reviews(review_id),
        image_url     NVARCHAR(500) NOT NULL,
        display_order INT NOT NULL CONSTRAINT CK_review_images_order CHECK (display_order >= 1),
        is_active     BIT NOT NULL CONSTRAINT DF_review_images_active DEFAULT 1,
        is_hidden     BIT NOT NULL CONSTRAINT DF_review_images_hidden DEFAULT 0,
        created_at    DATETIME2(0) NOT NULL CONSTRAINT DF_review_images_created DEFAULT SYSDATETIME(),
        removed_at    DATETIME2(0) NULL,
        hidden_by_account_id INT NULL CONSTRAINT FK_review_images_hidden_by REFERENCES dbo.accounts(account_id),
        hidden_at     DATETIME2(0) NULL,
        CONSTRAINT CK_review_images_removed CHECK ((is_active = 1 AND removed_at IS NULL) OR (is_active = 0 AND removed_at IS NOT NULL)),
        CONSTRAINT CK_review_images_hidden CHECK ((is_hidden = 0 AND hidden_at IS NULL) OR (is_hidden = 1 AND hidden_at IS NOT NULL))
    );
    CREATE INDEX IX_review_images_review ON dbo.review_images(review_id, is_active, display_order);
END
GO
PRINT N'038: đánh giá kèm hình ảnh - xong.';
GO
