-- Counter cart reservations expire after 15 minutes. Existing carts receive a fresh 15-minute window.
USE CouplesClothingDB_Reviewed;
GO
IF OBJECT_ID('dbo.pos_carts','U') IS NULL
BEGIN
    ;THROW 51000, 'Migration 023 requires migration 022 (POS cart reservations).', 1;
END;
GO
IF COL_LENGTH('dbo.pos_carts','expires_at') IS NULL
BEGIN
    ALTER TABLE dbo.pos_carts
        ADD expires_at DATETIME2(0) NOT NULL
            CONSTRAINT DF_pos_carts_expires_at DEFAULT DATEADD(MINUTE,15,SYSUTCDATETIME());
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.pos_carts') AND name='IX_pos_carts_expiry')
    CREATE INDEX IX_pos_carts_expiry ON dbo.pos_carts(expires_at) WHERE paid=0;
GO
