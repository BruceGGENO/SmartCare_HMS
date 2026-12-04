SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- Allow reception check-in using the patient's registered Phone Number (or fallback CheckInCode).
CREATE OR ALTER PROCEDURE dbo.sp_CheckInAppointment
    @CheckInCode NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Lookup NVARCHAR(30) = LTRIM(RTRIM(@CheckInCode));
    DECLARE @Id INT;

    -- Match by patient phone number first (earliest upcoming Booked appointment),
    -- or fall back to exact CheckInCode.
    SELECT TOP 1 @Id = a.AppointmentId
    FROM dbo.Appointment a
    INNER JOIN dbo.Patient p ON p.PatientId = a.PatientId
    WHERE a.Status = N'Booked'
      AND (p.Phone = @Lookup OR a.CheckInCode = @Lookup)
    ORDER BY a.ScheduledAtUtc ASC;

    IF @Id IS NULL
        RETURN;

    UPDATE dbo.Appointment
    SET Status = N'CheckedIn'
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

IF OBJECT_ID(N'dbo.SchemaMigration', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName = N'190_phone_checkin')
BEGIN
    INSERT INTO dbo.SchemaMigration (MigrationName) VALUES (N'190_phone_checkin');
END;
GO
