-- Counter reservations: additive and safe to run again.
USE CouplesClothingDB_Reviewed;
GO
IF OBJECT_ID('dbo.pos_carts','U') IS NULL
CREATE TABLE dbo.pos_carts (
 account_id INT NOT NULL REFERENCES accounts(account_id), cart_id VARCHAR(80) NOT NULL,
 paid BIT NOT NULL DEFAULT 0, PRIMARY KEY(account_id, cart_id)
);
GO
IF OBJECT_ID('dbo.pos_cart_items','U') IS NULL
BEGIN
 CREATE TABLE dbo.pos_cart_items (
  account_id INT NOT NULL, cart_id VARCHAR(80) NOT NULL,
  variant_id INT NOT NULL REFERENCES product_variants(variant_id),
  quantity INT NOT NULL CHECK(quantity BETWEEN 1 AND 999),
  PRIMARY KEY(account_id,cart_id,variant_id),
  FOREIGN KEY(account_id,cart_id) REFERENCES pos_carts(account_id,cart_id)
 );
 CREATE INDEX IX_pos_cart_items_variant ON dbo.pos_cart_items(variant_id) INCLUDE(quantity);
END;
GO
