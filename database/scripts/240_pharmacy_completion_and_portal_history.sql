SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Track when an appointment/visit was completed (e.g., medication dispensed / patient left hospital)
IF COL_LENGTH(N'dbo.Appointment', N'CompletedAtUtc') IS NULL
    ALTER TABLE dbo.Appointment ADD CompletedAtUtc DATETIME2(0) NULL;
GO

-- 2. When Pharmacy dispenses the last active prescription for a patient, mark their active appointment Completed
CREATE OR ALTER PROCEDURE dbo.sp_DispensePrescription
    @PrescriptionId INT,
    @DispensedByUserId UNIQUEIDENTIFIER = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @PatientId INT, @DrugId INT, @Qty INT, @Status NVARCHAR(30), @Stock INT;

    BEGIN TRANSACTION;
    SELECT @PatientId = PatientId, @DrugId = DrugId, @Qty = Quantity, @Status = Status
    FROM dbo.Prescription WITH (UPDLOCK, HOLDLOCK)
    WHERE PrescriptionId = @PrescriptionId;

    IF @DrugId IS NULL THROW 50034, N'Prescription not found.', 1;
    IF @Status <> N'Active' THROW 50035, N'Prescription is not active.', 1;

    SELECT @Stock = StockQty FROM dbo.Drug WITH (UPDLOCK, HOLDLOCK) WHERE DrugId = @DrugId;
    IF @Stock < @Qty THROW 50036, N'Insufficient stock.', 1;

    UPDATE dbo.Drug SET StockQty = StockQty - @Qty WHERE DrugId = @DrugId;

    UPDATE dbo.Prescription
    SET Status = N'Dispensed',
        DispensedAtUtc = SYSDATETIMEOFFSET(),
        DispensedByUserId = @DispensedByUserId
    WHERE PrescriptionId = @PrescriptionId;

    -- If the patient has no remaining Active prescriptions, complete their active consultation appointment
    IF NOT EXISTS (
        SELECT 1
        FROM dbo.Prescription
        WHERE PatientId = @PatientId
          AND Status = N'Active'
    )
    BEGIN
        UPDATE dbo.Appointment
        SET Status = N'Completed',
            CompletedAtUtc = ISNULL(CompletedAtUtc, SYSUTCDATETIME())
        WHERE PatientId = @PatientId
          AND Status IN (N'Called', N'InQueue', N'CheckedIn');
    END;

    COMMIT TRANSACTION;

    EXEC dbo.sp_GetPrescriptionById @PrescriptionId;
END;
GO

-- Backfill: complete any Called/InQueue/CheckedIn appointment whose patient already had all prescriptions dispensed
UPDATE a
SET a.Status = N'Completed',
    a.CompletedAtUtc = ISNULL(a.CompletedAtUtc, (
        SELECT MAX(CAST(p.DispensedAtUtc AS DATETIME2(0)))
        FROM dbo.Prescription p
        WHERE p.PatientId = a.PatientId AND p.Status = N'Dispensed'
    ))
FROM dbo.Appointment a
WHERE a.Status IN (N'Called', N'InQueue', N'CheckedIn')
  AND EXISTS (SELECT 1 FROM dbo.Prescription p WHERE p.PatientId = a.PatientId AND p.Status = N'Dispensed')
  AND NOT EXISTS (SELECT 1 FROM dbo.Prescription p WHERE p.PatientId = a.PatientId AND p.Status = N'Active');
GO

-- 3. For department-scoped users (Doctor/Nurse), only show patients with an active (non-completed) appointment in their department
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
                  AND a.Status IN (N'Booked', N'CheckedIn', N'InQueue', N'Called')
            )
          )
    ORDER BY p.FullName;
END;
GO

-- 4. Include CheckedInAtUtc, CalledAtUtc, CompletedAtUtc in Patient Portal appointment history
CREATE OR ALTER PROCEDURE dbo.sp_ListAppointmentHistory
    @PatientId INT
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
        a.CheckInCode,
        a.QueueEnteredAtUtc AS CheckedInAtUtc,
        a.CalledAtUtc,
        a.CompletedAtUtc
    FROM dbo.Appointment a
    INNER JOIN dbo.Patient p ON p.PatientId = a.PatientId
    INNER JOIN dbo.[User] u ON u.UserId = a.DoctorUserId
    WHERE a.PatientId = @PatientId
    ORDER BY a.ScheduledAtUtc DESC;
END;
GO

-- 5. List prescribed medications for a patient (for Patient Portal history)
CREATE OR ALTER PROCEDURE dbo.sp_ListPatientPrescriptions
    @PatientId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT
        pr.PrescriptionId,
        pr.PatientId,
        p.FullName AS PatientName,
        p.Mrn AS PatientMrn,
        pr.DrugId,
        d.Code AS DrugCode,
        d.Name AS DrugName,
        d.Strength,
        pr.Dose,
        pr.Quantity,
        pr.PrescribedByUserId,
        pr.Status,
        pr.PrescribedAtUtc,
        pr.DispensedAtUtc,
        pr.DispensedByUserId
    FROM dbo.Prescription pr
    INNER JOIN dbo.Patient p ON p.PatientId = pr.PatientId
    INNER JOIN dbo.Drug d ON d.DrugId = pr.DrugId
    WHERE pr.PatientId = @PatientId
    ORDER BY pr.PrescribedAtUtc DESC;
END;
GO

IF OBJECT_ID(N'dbo.SchemaMigration', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName = N'240_pharmacy_completion_and_portal_history')
BEGIN
    INSERT INTO dbo.SchemaMigration (MigrationName) VALUES (N'240_pharmacy_completion_and_portal_history');
END;
GO
