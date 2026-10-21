-- =====================================================================
-- LoveTee migration 008 - Ví LoveTee: top-up, withdrawal, wallet payments, linked bank accounts (demo, ready for SePay)
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 007 (structure v7)
-- Result : same structure as LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql v8
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
--
-- What it does:
--   1. customer_profiles.wallet_balance DECIMAL(15,2) >= 0 (only WalletService changes it, with a ledger row)
--   2. wallet_transactions: the wallet ledger (wallet_balance = SUM(amount) per customer: checks/wallet_invariant.sql)
--   3. customer_bank_accounts: bank accounts linked by the customer (withdrawals and refunds), at most one default
--   4. wallet_topups (LTNAP000001): transfer orders to the shop's bank account, matched by the code in the transfer text
--   5. wallet_withdrawals (LTRUT000001): withdrawals to a linked bank account, processed by the admin
--   6. payment_webhook_events: every transaction received from the payment provider, once (UNIQUE provider + id)
--   7. payment_transactions.payment_method 'wallet'; notifications type 'wallet' and ref types wallet_topup /
--      wallet_withdrawal; store_settings bank_code / bank_name / bank_account_number / bank_account_holder (the account
--      that receives top-ups, the one to link with SePay)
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
IF COL_LENGTH('dbo.customer_profiles', 'love_id') IS NULL OR OBJECT_ID('dbo.love_id_changes') IS NULL
BEGIN
    RAISERROR(N'Migration 008 dừng, chưa thay đổi gì: database chưa ở cấu trúc v7. Hãy chạy migrations/007_my_account.sql trước.', 16, 1);
    SET NOEXEC ON;
END
GO

-- ---------------------------------------------------------------------
-- 1. customer_profiles.wallet_balance
-- ---------------------------------------------------------------------
PRINT N'[1] customer_profiles.wallet_balance';
IF COL_LENGTH('dbo.customer_profiles', 'wallet_balance') IS NULL
    ALTER TABLE dbo.customer_profiles ADD wallet_balance DECIMAL(15,2) NOT NULL
        CONSTRAINT DF_customer_profiles_wallet_balance DEFAULT 0 WITH VALUES;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_customer_profiles_wallet_balance')
    ALTER TABLE dbo.customer_profiles ADD CONSTRAINT CK_customer_profiles_wallet_balance CHECK (wallet_balance >= 0);
GO

-- ---------------------------------------------------------------------
-- 2. wallet_transactions
-- ---------------------------------------------------------------------
PRINT N'[2] wallet_transactions';
IF OBJECT_ID('dbo.wallet_transactions') IS NULL
BEGIN
    CREATE TABLE dbo.wallet_transactions (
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
        CONSTRAINT FK_wallet_transactions_customers FOREIGN KEY (customer_id) REFERENCES dbo.customer_profiles(customer_id),
        CONSTRAINT FK_wallet_transactions_accounts FOREIGN KEY (created_by_account_id) REFERENCES dbo.accounts(account_id),
        CONSTRAINT CK_wallet_transactions_type CHECK (type IN ('topup', 'withdraw', 'withdraw_reversal', 'payment_out',
            'payment_reversal', 'refund_in', 'admin_adjust')),
        CONSTRAINT CK_wallet_transactions_reference CHECK (reference_type IS NULL OR reference_type IN ('invoice', 'topup', 'withdrawal', 'adjust')),
        CONSTRAINT CK_wallet_transactions_amount CHECK (amount <> 0 AND balance_after >= 0)
    );
    CREATE INDEX IX_wallet_transactions_customer ON dbo.wallet_transactions(customer_id, created_at);
    CREATE INDEX IX_wallet_transactions_reference ON dbo.wallet_transactions(reference_type, reference_id);
END
GO

-- ---------------------------------------------------------------------
-- 3. customer_bank_accounts
-- ---------------------------------------------------------------------
PRINT N'[3] customer_bank_accounts';
IF OBJECT_ID('dbo.customer_bank_accounts') IS NULL
BEGIN
    CREATE TABLE dbo.customer_bank_accounts (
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
        CONSTRAINT FK_customer_bank_accounts_customers FOREIGN KEY (customer_id) REFERENCES dbo.customer_profiles(customer_id),
        CONSTRAINT CK_customer_bank_accounts_status CHECK (status IN ('pending_verification', 'verified', 'rejected')),
        CONSTRAINT CK_customer_bank_accounts_number CHECK (LEN(account_number) BETWEEN 6 AND 19 AND account_number NOT LIKE '%[^0-9]%')
    );
    CREATE UNIQUE INDEX UX_customer_bank_accounts_number ON dbo.customer_bank_accounts(customer_id, bank_code, account_number) WHERE is_active = 1;
    CREATE UNIQUE INDEX UX_customer_bank_accounts_default ON dbo.customer_bank_accounts(customer_id) WHERE is_default = 1 AND is_active = 1;
END
GO

-- ---------------------------------------------------------------------
-- 4. wallet_topups
-- ---------------------------------------------------------------------
PRINT N'[4] wallet_topups';
IF OBJECT_ID('dbo.wallet_topups') IS NULL
BEGIN
    CREATE TABLE dbo.wallet_topups (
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
        CONSTRAINT FK_wallet_topups_customers FOREIGN KEY (customer_id) REFERENCES dbo.customer_profiles(customer_id),
        CONSTRAINT FK_wallet_topups_accounts FOREIGN KEY (processed_by_account_id) REFERENCES dbo.accounts(account_id),
        CONSTRAINT CK_wallet_topups_status CHECK (status IN ('pending', 'completed', 'expired', 'cancelled', 'mismatch')),
        CONSTRAINT CK_wallet_topups_amount CHECK (amount > 0 AND (received_amount IS NULL OR received_amount > 0))
    );
    CREATE UNIQUE INDEX UX_wallet_topups_code ON dbo.wallet_topups(topup_code);
    CREATE UNIQUE INDEX UX_wallet_topups_provider_transaction ON dbo.wallet_topups(provider, provider_transaction_id)
        WHERE provider_transaction_id IS NOT NULL;
    CREATE INDEX IX_wallet_topups_customer ON dbo.wallet_topups(customer_id, created_at);
    CREATE INDEX IX_wallet_topups_status ON dbo.wallet_topups(status, expires_at);
END
GO

-- ---------------------------------------------------------------------
-- 5. wallet_withdrawals
-- ---------------------------------------------------------------------
PRINT N'[5] wallet_withdrawals';
IF OBJECT_ID('dbo.wallet_withdrawals') IS NULL
BEGIN
    CREATE TABLE dbo.wallet_withdrawals (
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
        CONSTRAINT FK_wallet_withdrawals_customers FOREIGN KEY (customer_id) REFERENCES dbo.customer_profiles(customer_id),
        CONSTRAINT FK_wallet_withdrawals_bank_accounts FOREIGN KEY (bank_account_id) REFERENCES dbo.customer_bank_accounts(bank_account_id),
        CONSTRAINT FK_wallet_withdrawals_accounts FOREIGN KEY (processed_by_account_id) REFERENCES dbo.accounts(account_id),
        CONSTRAINT CK_wallet_withdrawals_status CHECK (status IN ('pending', 'approved', 'completed', 'rejected', 'cancelled')),
        CONSTRAINT CK_wallet_withdrawals_amount CHECK (amount > 0 AND fee >= 0)
    );
    CREATE UNIQUE INDEX UX_wallet_withdrawals_code ON dbo.wallet_withdrawals(withdrawal_code);
    CREATE INDEX IX_wallet_withdrawals_customer ON dbo.wallet_withdrawals(customer_id, created_at);
    CREATE INDEX IX_wallet_withdrawals_status ON dbo.wallet_withdrawals(status, created_at);
END
GO

-- ---------------------------------------------------------------------
-- 6. payment_webhook_events
-- ---------------------------------------------------------------------
PRINT N'[6] payment_webhook_events';
IF OBJECT_ID('dbo.payment_webhook_events') IS NULL
BEGIN
    CREATE TABLE dbo.payment_webhook_events (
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
        CONSTRAINT FK_payment_webhook_events_topups FOREIGN KEY (topup_id) REFERENCES dbo.wallet_topups(topup_id),
        CONSTRAINT CK_payment_webhook_events_result CHECK (result IN ('matched', 'mismatch', 'late', 'unmatched'))
    );
    CREATE UNIQUE INDEX UX_payment_webhook_events_transaction ON dbo.payment_webhook_events(provider, provider_transaction_id);
END
GO

-- ---------------------------------------------------------------------
-- 7. payment method 'wallet', notification types, receiving bank account of the shop
-- ---------------------------------------------------------------------
PRINT N'[7] payment method wallet, notifications, store_settings bank account';
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_payment_transactions_method' AND definition LIKE '%wallet%')
BEGIN
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_payment_transactions_method')
        ALTER TABLE dbo.payment_transactions DROP CONSTRAINT CK_payment_transactions_method;
    ALTER TABLE dbo.payment_transactions ADD CONSTRAINT CK_payment_transactions_method
        CHECK (payment_method IN ('cod', 'cash', 'bank_transfer', 'vnpay', 'momo', 'card_pos', 'wallet'));
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_notifications_type' AND definition LIKE '%''wallet''%')
BEGIN
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_notifications_type')
        ALTER TABLE dbo.notifications DROP CONSTRAINT CK_notifications_type;
    ALTER TABLE dbo.notifications ADD CONSTRAINT CK_notifications_type CHECK (type IN (
        'custom_submitted', 'custom_resubmitted', 'custom_approved', 'custom_revision_required',
        'custom_rejected', 'custom_printing', 'custom_completed', 'custom_expired', 'custom_cancelled',
        'invoice_status', 'milestone_reward', 'system', 'wallet'));
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_notifications_ref_type' AND definition LIKE '%wallet_topup%')
BEGIN
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_notifications_ref_type')
        ALTER TABLE dbo.notifications DROP CONSTRAINT CK_notifications_ref_type;
    ALTER TABLE dbo.notifications ADD CONSTRAINT CK_notifications_ref_type CHECK (
        ref_type IS NULL OR ref_type IN ('custom_request', 'invoice', 'customer_voucher', 'wallet_topup', 'wallet_withdrawal'));
END
GO
IF COL_LENGTH('dbo.store_settings', 'bank_code') IS NULL
    ALTER TABLE dbo.store_settings ADD bank_code VARCHAR(20) NULL;
IF COL_LENGTH('dbo.store_settings', 'bank_name') IS NULL
    ALTER TABLE dbo.store_settings ADD bank_name NVARCHAR(100) NULL;
IF COL_LENGTH('dbo.store_settings', 'bank_account_number') IS NULL
    ALTER TABLE dbo.store_settings ADD bank_account_number VARCHAR(19) NULL;
IF COL_LENGTH('dbo.store_settings', 'bank_account_holder') IS NULL
    ALTER TABLE dbo.store_settings ADD bank_account_holder VARCHAR(100) NULL;
GO

SET NOEXEC OFF;
GO
IF COL_LENGTH('dbo.customer_profiles', 'wallet_balance') IS NULL OR OBJECT_ID('dbo.payment_webhook_events') IS NULL
    PRINT N'Migration 008 NOT finished: read the error above, fix it and run the script again.';
ELSE
    PRINT N'Migration 008 finished. Check the wallets with database/checks/wallet_invariant.sql (expected: 0 rows).';
GO
