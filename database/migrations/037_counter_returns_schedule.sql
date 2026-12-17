-- =====================================================================
-- LoveTee migration 037 - đổi/trả tại quầy có admin duyệt, lịch làm, bảng công, lương giờ
-- Target : CouplesClothingDB_Reviewed after migrations 001 to 036
--
-- Safe to run multiple times (idempotent). BACK UP THE DATABASE BEFORE RUNNING.
-- Không đổi dữ liệu cũ (yêu cầu trả hàng cũ là channel = online).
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

-- ---------------------------------------------------------------- yêu cầu đổi/trả tại quầy (cùng bảng với online)
IF COL_LENGTH('dbo.return_requests', 'channel') IS NULL
    ALTER TABLE dbo.return_requests ADD channel VARCHAR(10) NOT NULL
        CONSTRAINT DF_return_requests_channel DEFAULT 'online'
        CONSTRAINT CK_return_requests_channel CHECK (channel IN ('online', 'counter'));
GO
IF COL_LENGTH('dbo.return_requests', 'created_by_staff_id') IS NULL
    ALTER TABLE dbo.return_requests ADD created_by_staff_id INT NULL
        CONSTRAINT FK_return_requests_staff REFERENCES dbo.staff_profiles(staff_id);
GO
IF COL_LENGTH('dbo.return_requests', 'refund_bank_name') IS NULL
    ALTER TABLE dbo.return_requests ADD
        refund_bank_name        NVARCHAR(100) NULL,
        refund_account_number   VARCHAR(30) NULL,
        refund_account_holder   NVARCHAR(100) NULL,
        exchange_items          NVARCHAR(MAX) NULL,
        completed_by_account_id INT NULL,
        completed_at            DATETIME2(0) NULL;
GO
-- hoá đơn quầy cũ của "Khách lẻ" không có khách
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.return_requests') AND name = 'customer_id' AND is_nullable = 0)
    ALTER TABLE dbo.return_requests ALTER COLUMN customer_id INT NULL;
GO
-- tại quầy: lý do ghi tự do (reason_type = other), hoàn tiền mặt từ két
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_return_requests_reason'
           AND definition NOT LIKE '%other%')
BEGIN
    ALTER TABLE dbo.return_requests DROP CONSTRAINT CK_return_requests_reason;
    ALTER TABLE dbo.return_requests ADD CONSTRAINT CK_return_requests_reason
        CHECK (reason_type IN ('defective', 'wrong_item', 'change_mind', 'other'));
END
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_return_requests_method'
           AND definition NOT LIKE '%cash%')
BEGIN
    ALTER TABLE dbo.return_requests DROP CONSTRAINT CK_return_requests_method;
    ALTER TABLE dbo.return_requests ADD CONSTRAINT CK_return_requests_method
        CHECK (refund_method IN ('wallet', 'bank_transfer', 'cash'));
END
GO
IF COL_LENGTH('dbo.return_request_lines', 'defective') IS NULL
    ALTER TABLE dbo.return_request_lines ADD defective BIT NOT NULL
        CONSTRAINT DF_return_request_lines_defective DEFAULT 0;
GO
-- đơn online trả tại quầy có thể hoàn tiền mặt (phiếu hoàn xong ngay)
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_invoice_refunds_method'
           AND definition NOT LIKE '%cash%')
BEGIN
    ALTER TABLE dbo.invoice_refunds DROP CONSTRAINT CK_invoice_refunds_method;
    ALTER TABLE dbo.invoice_refunds ADD CONSTRAINT CK_invoice_refunds_method
        CHECK (method IN ('wallet', 'bank_transfer', 'cash'));
END
GO

-- ---------------------------------------------------------------- lịch làm
IF OBJECT_ID('dbo.work_shift_templates', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.work_shift_templates (
        template_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_work_shift_templates PRIMARY KEY,
        name        NVARCHAR(50) NOT NULL,
        start_time  TIME(0) NOT NULL,
        end_time    TIME(0) NOT NULL,
        is_active   BIT NOT NULL CONSTRAINT DF_work_shift_templates_active DEFAULT 1,
        CONSTRAINT CK_work_shift_templates_time CHECK (end_time > start_time)
    );
    INSERT INTO dbo.work_shift_templates(name, start_time, end_time) VALUES
        (N'Ca sáng', '08:00', '16:00'),
        (N'Ca chiều', '14:00', '22:00');
END
GO

IF OBJECT_ID('dbo.work_schedules', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.work_schedules (
        schedule_id         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_work_schedules PRIMARY KEY,
        staff_id            INT NOT NULL CONSTRAINT FK_work_schedules_staff REFERENCES dbo.staff_profiles(staff_id),
        work_date           DATE NOT NULL,
        template_id         INT NULL CONSTRAINT FK_work_schedules_template REFERENCES dbo.work_shift_templates(template_id),
        shift_name          NVARCHAR(50) NOT NULL,
        start_time          TIME(0) NOT NULL,
        end_time            TIME(0) NOT NULL,
        status              VARCHAR(20) NOT NULL,
        source              VARCHAR(10) NOT NULL,
        note                NVARCHAR(255) NULL,
        decided_by_account_id INT NULL,
        decided_at          DATETIME2(0) NULL,
        created_at          DATETIME2(0) NOT NULL,
        CONSTRAINT CK_work_schedules_time CHECK (end_time > start_time),
        CONSTRAINT CK_work_schedules_status CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
        CONSTRAINT CK_work_schedules_source CHECK (source IN ('admin', 'staff'))
    );
    -- một nhân viên không có hai lần cùng một ca mẫu trong một ngày (trừ lịch đã huỷ / từ chối)
    CREATE UNIQUE INDEX UX_work_schedules_slot ON dbo.work_schedules(staff_id, work_date, template_id)
        WHERE status IN ('pending', 'approved') AND template_id IS NOT NULL;
    CREATE INDEX IX_work_schedules_date ON dbo.work_schedules(work_date, staff_id);
END
GO

-- ---------------------------------------------------------------- ca bán hàng gắn lịch, bảng công, lương giờ
IF COL_LENGTH('dbo.pos_shifts', 'schedule_id') IS NULL
    ALTER TABLE dbo.pos_shifts ADD
        schedule_id         INT NULL CONSTRAINT FK_pos_shifts_schedule REFERENCES dbo.work_schedules(schedule_id),
        overdue_notified_at DATETIME2(0) NULL;
GO
IF COL_LENGTH('dbo.staff_profiles', 'hourly_wage') IS NULL
    ALTER TABLE dbo.staff_profiles ADD hourly_wage DECIMAL(15,2) NULL
        CONSTRAINT CK_staff_profiles_hourly_wage CHECK (hourly_wage IS NULL OR hourly_wage >= 0);
GO
IF OBJECT_ID('dbo.timesheet_adjustments', 'U') IS NULL
    CREATE TABLE dbo.timesheet_adjustments (
        adjustment_id         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_timesheet_adjustments PRIMARY KEY,
        staff_id              INT NOT NULL CONSTRAINT FK_timesheet_adjustments_staff REFERENCES dbo.staff_profiles(staff_id),
        work_date             DATE NOT NULL,
        minutes               INT NOT NULL CONSTRAINT CK_timesheet_adjustments_minutes CHECK (minutes <> 0 AND minutes BETWEEN -1440 AND 1440),
        reason                NVARCHAR(255) NOT NULL,
        created_by_account_id INT NOT NULL,
        created_at            DATETIME2(0) NOT NULL
    );
GO
PRINT N'Migration 037 xong.';
GO
