-- Couple Profile: the relationship start date is customer-selected, and couples may add one shared profile image.
-- Idempotent: safe to run on installations with or without this column.
SET QUOTED_IDENTIFIER ON;
GO

IF COL_LENGTH('dbo.couples', 'couple_photo_url') IS NULL
BEGIN
    ALTER TABLE dbo.couples ADD couple_photo_url NVARCHAR(500) NULL;
END;
GO
