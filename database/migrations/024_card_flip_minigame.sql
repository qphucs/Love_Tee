-- Additive, rerunnable. One free card flip per customer per Vietnam calendar day.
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
