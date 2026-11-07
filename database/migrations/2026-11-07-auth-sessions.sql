/*
 * LoveTee secure authentication foundation (SQL Server).
 * Run once against the same database used by the backend before deploying the session-aware auth service.
 * Browser identity is represented by a random 256-bit opaque cookie; only its SHA-256 hash is stored here.
 */
IF OBJECT_ID(N'dbo.auth_sessions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.auth_sessions (
        session_id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_auth_sessions PRIMARY KEY,
        account_id INT NOT NULL,
        session_token_hash CHAR(64) NOT NULL,
        browser_key_hash CHAR(64) NOT NULL,
        auth_provider VARCHAR(20) NOT NULL CONSTRAINT DF_auth_sessions_provider DEFAULT ('email'),
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_auth_sessions_created DEFAULT SYSUTCDATETIME(),
        last_activity_at DATETIME2(0) NOT NULL,
        idle_expires_at DATETIME2(0) NOT NULL,
        absolute_expires_at DATETIME2(0) NOT NULL,
        revoked_at DATETIME2(0) NULL,
        CONSTRAINT FK_auth_sessions_accounts FOREIGN KEY (account_id)
            REFERENCES dbo.accounts(account_id),
        CONSTRAINT UQ_auth_sessions_token_hash UNIQUE (session_token_hash),
        CONSTRAINT CK_auth_sessions_provider CHECK (auth_provider IN ('email', 'google', 'facebook')),
        CONSTRAINT CK_auth_sessions_expiry CHECK (idle_expires_at <= absolute_expires_at)
    );

    CREATE INDEX IX_auth_sessions_account_active
        ON dbo.auth_sessions(account_id, revoked_at, idle_expires_at);

    /* One browser identity can have only one non-revoked session, regardless of account. */
    CREATE UNIQUE INDEX UX_auth_sessions_browser_active
        ON dbo.auth_sessions(browser_key_hash)
        WHERE revoked_at IS NULL;
END;
GO
