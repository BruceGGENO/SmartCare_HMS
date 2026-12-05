SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- Enforce patient booking business rules:
-- 1) Maximum 2 active appointments (Booked/CheckedIn) per patient per Kigali day (UTC+2).
-- 2) Minimum 1-hour (60-minute) interval between active appointments for the same patient.

CREATE OR ALTER PROCEDURE dbo.sp_InsertAppointment
    @PublicId       UNIQUEIDENTIFIER,
    @PatientId      INT,
    @DoctorUserId   UNIQUEIDENTIFIER,
    @Department     NVARCHAR(100),
    @ScheduledAtUtc DATETIME2(0),
    @CheckInCode    CHAR(8)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @DayCount INT;
    SELECT @DayCount = COUNT(1)
    FROM dbo.Appointment WITH (UPDLOCK, HOLDLOCK)
    WHERE PatientId = @PatientId
      AND Status IN (N'Booked', N'CheckedIn')
      AND CAST(DATEADD(HOUR, 2, ScheduledAtUtc) AS DATE) = CAST(DATEADD(HOUR, 2, @ScheduledAtUtc) AS DATE);

    IF @DayCount >= 2
        THROW 51300, N'A patient can book at most 2 appointments per day.', 1;

    IF EXISTS (
        SELECT 1
        FROM dbo.Appointment WITH (UPDLOCK, HOLDLOCK)
        WHERE PatientId = @PatientId
          AND Status IN (N'Booked', N'CheckedIn')
          AND ABS(DATEDIFF(MINUTE, ScheduledAtUtc, @ScheduledAtUtc)) < 60
    )
        THROW 51300, N'Appointments for the same patient must be at least 1 hour apart.', 1;

    INSERT INTO dbo.Appointment
        (PublicId, PatientId, DoctorUserId, Department, ScheduledAtUtc, Status, CheckInCode)
    VALUES
        (@PublicId, @PatientId, @DoctorUserId, @Department, @ScheduledAtUtc, N'Booked', @CheckInCode);

    COMMIT;

    SELECT CAST(SCOPE_IDENTITY() AS INT) AS AppointmentId;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_RescheduleAppointment
    @AppointmentId  INT,
    @ScheduledAtUtc DATETIME2(0)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @PatientId INT;
    SELECT @PatientId = PatientId
    FROM dbo.Appointment WITH (UPDLOCK, HOLDLOCK)
    WHERE AppointmentId = @AppointmentId
      AND Status IN (N'Booked', N'CheckedIn');

    IF @PatientId IS NOT NULL
    BEGIN
        DECLARE @DayCount INT;
        SELECT @DayCount = COUNT(1)
        FROM dbo.Appointment WITH (UPDLOCK, HOLDLOCK)
        WHERE PatientId = @PatientId
          AND AppointmentId <> @AppointmentId
          AND Status IN (N'Booked', N'CheckedIn')
          AND CAST(DATEADD(HOUR, 2, ScheduledAtUtc) AS DATE) = CAST(DATEADD(HOUR, 2, @ScheduledAtUtc) AS DATE);

        IF @DayCount >= 2
            THROW 51300, N'A patient can book at most 2 appointments per day.', 1;

        IF EXISTS (
            SELECT 1
            FROM dbo.Appointment WITH (UPDLOCK, HOLDLOCK)
            WHERE PatientId = @PatientId
              AND AppointmentId <> @AppointmentId
              AND Status IN (N'Booked', N'CheckedIn')
              AND ABS(DATEDIFF(MINUTE, ScheduledAtUtc, @ScheduledAtUtc)) < 60
        )
            THROW 51300, N'Appointments for the same patient must be at least 1 hour apart.', 1;

        UPDATE dbo.Appointment
        SET ScheduledAtUtc = @ScheduledAtUtc
        WHERE AppointmentId = @AppointmentId
          AND Status IN (N'Booked', N'CheckedIn');
    END

    COMMIT;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_PublicBook
    @UserId   UNIQUEIDENTIFIER,
    @DoctorId UNIQUEIDENTIFIER,
    @At       DATETIME2,
    @Code     CHAR(8)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @pid INT, @dept NVARCHAR(100), @start INT, @end INT, @local DATETIME2 = DATEADD(HOUR, 2, @At);

    SELECT @pid = PatientId
    FROM dbo.Patient
    WHERE UserId = @UserId;

    SELECT
        @dept = d.Name,
        @start = p.StartHour,
        @end = p.EndHour
    FROM dbo.DoctorProfile p
    JOIN dbo.[User] u ON u.UserId = p.UserId
    JOIN dbo.Staff s ON s.UserId = u.UserId
    JOIN dbo.Department d ON d.DepartmentId = s.DepartmentId
    JOIN dbo.UserRole r ON r.UserId = u.UserId AND r.RoleName = N'Doctor'
    WHERE p.UserId = @DoctorId
      AND u.IsActive = 1
      AND s.IsActive = 1
      AND d.IsActive = 1;

    IF @pid IS NULL OR @dept IS NULL OR @At <= SYSUTCDATETIME() OR @At > DATEADD(DAY, 60, SYSUTCDATETIME())
       OR DATEPART(HOUR, @local) < @start OR DATEPART(HOUR, @local) >= @end
       OR DATEPART(MINUTE, @local) NOT IN (0, 30) OR DATEPART(SECOND, @local) <> 0
        THROW 51300, N'Invalid appointment slot.', 1;

    IF EXISTS (
        SELECT 1
        FROM dbo.Appointment WITH (UPDLOCK, HOLDLOCK)
        WHERE Status IN (N'Booked', N'CheckedIn')
          AND (DoctorUserId = @DoctorId OR PatientId = @pid)
          AND ScheduledAtUtc > DATEADD(MINUTE, -30, @At)
          AND ScheduledAtUtc < DATEADD(MINUTE, 30, @At)
    )
        THROW 51300, N'Slot unavailable.', 1;

    DECLARE @DayCount INT;
    SELECT @DayCount = COUNT(1)
    FROM dbo.Appointment WITH (UPDLOCK, HOLDLOCK)
    WHERE PatientId = @pid
      AND Status IN (N'Booked', N'CheckedIn')
      AND CAST(DATEADD(HOUR, 2, ScheduledAtUtc) AS DATE) = CAST(@local AS DATE);

    IF @DayCount >= 2
        THROW 51300, N'A patient can book at most 2 appointments per day.', 1;

    IF EXISTS (
        SELECT 1
        FROM dbo.Appointment WITH (UPDLOCK, HOLDLOCK)
        WHERE PatientId = @pid
          AND Status IN (N'Booked', N'CheckedIn')
          AND ABS(DATEDIFF(MINUTE, ScheduledAtUtc, @At)) < 60
    )
        THROW 51300, N'Appointments for the same patient must be at least 1 hour apart.', 1;

    INSERT INTO dbo.Appointment (PatientId, DoctorUserId, Department, ScheduledAtUtc, CheckInCode)
    VALUES (@pid, @DoctorId, @dept, @At, @Code);

    COMMIT;

    SELECT @Code;
END;
GO

IF OBJECT_ID(N'dbo.SchemaMigration', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName = N'180_appointment_business_rules')
BEGIN
    INSERT INTO dbo.SchemaMigration (MigrationName) VALUES (N'180_appointment_business_rules');
END;
GO
