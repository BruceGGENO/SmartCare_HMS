SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Resolve the active department name for a staff user (Doctor, Nurse, etc.)
CREATE OR ALTER PROCEDURE dbo.sp_GetUserDepartment
    @UserId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP 1 d.Name AS DepartmentName
    FROM dbo.Staff s
    INNER JOIN dbo.Department d ON d.DepartmentId = s.DepartmentId
    WHERE s.UserId = @UserId
      AND s.IsActive = 1
      AND d.IsActive = 1;
END;
GO

-- 2. Reception phone/code check-in: normalize whitespace/dashes and initialize waiting queue defaults
CREATE OR ALTER PROCEDURE dbo.sp_CheckInAppointment
    @CheckInCode NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Lookup NVARCHAR(30) = LTRIM(RTRIM(@CheckInCode));
    DECLARE @Normalized NVARCHAR(30) = REPLACE(REPLACE(@Lookup, N' ', N''), N'-', N'');
    DECLARE @Id INT;

    SELECT TOP 1 @Id = a.AppointmentId
    FROM dbo.Appointment a
    INNER JOIN dbo.Patient p ON p.PatientId = a.PatientId
    WHERE a.Status = N'Booked'
      AND (
          REPLACE(REPLACE(LTRIM(RTRIM(ISNULL(p.Phone, N''))), N' ', N''), N'-', N'') = @Normalized
          OR a.CheckInCode = @Lookup
      )
    ORDER BY a.ScheduledAtUtc ASC;

    IF @Id IS NULL
        RETURN;

    UPDATE dbo.Appointment
    SET Status = N'CheckedIn',
        QueueStation = ISNULL(QueueStation, N'Registration'),
        QueueEnteredAtUtc = ISNULL(QueueEnteredAtUtc, SYSUTCDATETIME())
    WHERE AppointmentId = @Id;

    SELECT
        a.AppointmentId,
        a.PublicId,
        a.PatientId,
        p.FullName AS PatientName,
        p.Mrn AS PatientMrn,
        a.DoctorUserId,
        u.DisplayName AS DoctorName,
        a.Department,
        a.ScheduledAtUtc,
        a.Status,
        a.CancelReason,
        a.CheckInCode
    FROM dbo.Appointment a
    INNER JOIN dbo.Patient p ON p.PatientId = a.PatientId
    INNER JOIN dbo.[User] u ON u.UserId = a.DoctorUserId
    WHERE a.AppointmentId = @Id;
END;
GO

-- 3. Support department filtering on appointments (for Nurses assisting Doctors in the same department)
CREATE OR ALTER PROCEDURE dbo.sp_ListAppointments
    @DoctorUserId UNIQUEIDENTIFIER = NULL,
    @PatientId    INT = NULL,
    @Department   NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT
        a.AppointmentId,
        a.PublicId,
        a.PatientId,
        p.FullName AS PatientName,
        p.Mrn AS PatientMrn,
        a.DoctorUserId,
        u.DisplayName AS DoctorName,
        a.Department,
        a.ScheduledAtUtc,
        a.Status,
        a.CancelReason,
        a.CheckInCode
    FROM dbo.Appointment a
    INNER JOIN dbo.Patient p ON p.PatientId = a.PatientId
    INNER JOIN dbo.[User] u ON u.UserId = a.DoctorUserId
    WHERE (@DoctorUserId IS NULL OR a.DoctorUserId = @DoctorUserId)
      AND (@PatientId IS NULL OR a.PatientId = @PatientId)
      AND (@Department IS NULL OR a.Department = @Department)
    ORDER BY a.ScheduledAtUtc DESC;
END;
GO

-- 4. Support department filtering on patient search (so Nurses & Doctors only see patients in their department)
CREATE OR ALTER PROCEDURE dbo.sp_SearchPatients
    @Query      NVARCHAR(100) = NULL,
    @Department NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP (100)
        p.PatientId, p.UserId, p.Mrn, p.FullName, p.DateOfBirth, p.Phone, p.Sex, p.CreatedAtUtc
    FROM dbo.Patient p
    WHERE (
            @Query IS NULL
            OR @Query = N''
            OR p.Mrn LIKE N'%' + @Query + N'%'
            OR p.FullName LIKE N'%' + @Query + N'%'
            OR p.Phone LIKE N'%' + @Query + N'%'
          )
      AND (
            @Department IS NULL
            OR EXISTS (
                SELECT 1
                FROM dbo.Appointment a
                WHERE a.PatientId = p.PatientId
                  AND a.Department = @Department
            )
          )
    ORDER BY p.FullName;
END;
GO

IF OBJECT_ID(N'dbo.SchemaMigration', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName = N'230_department_scoping_and_consultation_flow')
BEGIN
    INSERT INTO dbo.SchemaMigration (MigrationName) VALUES (N'230_department_scoping_and_consultation_flow');
END;
GO
