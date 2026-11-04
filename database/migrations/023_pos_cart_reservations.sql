-- Hold POS cart quantities in shared inventory until the tab is paid, removed, or expires.
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID('dbo.pos_cart_reservations', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.pos_cart_reservations (
        seller_staff_id INT NOT NULL,
        cart_id VARCHAR(80) NOT NULL,
        variant_id INT NOT NULL,
        quantity INT NOT NULL,
        expires_at DATETIME2(0) NOT NULL,
        updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_pos_cart_reservations_updated_at DEFAULT SYSDATETIME(),
        CONSTRAINT PK_pos_cart_reservations PRIMARY KEY (seller_staff_id, cart_id, variant_id),
        CONSTRAINT FK_pos_cart_reservations_staff FOREIGN KEY (seller_staff_id) REFERENCES dbo.staff_profiles(staff_id),
        CONSTRAINT FK_pos_cart_reservations_variant FOREIGN KEY (variant_id) REFERENCES dbo.product_variants(variant_id),
        CONSTRAINT CK_pos_cart_reservations_quantity CHECK (quantity > 0)
    );
    CREATE INDEX IX_pos_cart_reservations_variant_expiry
        ON dbo.pos_cart_reservations(variant_id, expires_at) INCLUDE (quantity);
END;
GO
