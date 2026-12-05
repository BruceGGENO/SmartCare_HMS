SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Remove Billing clearance from discharge workflow and enforce Lab & Pharmacy clearance checks.
DELETE ds
FROM dbo.DischargeStep ds
INNER JOIN dbo.DischargeCase dc ON dc.DischargeId = ds.DischargeId
WHERE dc.Status = N'InProgress'
  AND ds.StepName = N'Billing clearance'
  AND ds.IsComplete = 0;
GO

CREATE OR ALTER PROCEDURE dbo.sp_InitiateDischarge
    @AdmissionId INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @PatientId INT, @Status NVARCHAR(30);
    SELECT @PatientId = PatientId, @Status = Status
    FROM dbo.Admission
    WHERE AdmissionId = @AdmissionId;

    IF @PatientId IS NULL THROW 50051, N'Admission not found.', 1;
    IF @Status <> N'Admitted' THROW 50052, N'Admission is not active.', 1;
    IF EXISTS (SELECT 1 FROM dbo.DischargeCase WHERE AdmissionId = @AdmissionId AND Status = N'InProgress')
        THROW 50053, N'Discharge already in progress for this admission.', 1;

    BEGIN TRANSACTION;
    INSERT INTO dbo.DischargeCase (AdmissionId, PatientId, Status)
    VALUES (@AdmissionId, @PatientId, N'InProgress');
    DECLARE @Id INT = SCOPE_IDENTITY();

    INSERT INTO dbo.DischargeStep (DischargeId, StepName, SortOrder) VALUES
        (@Id, N'Pharmacy clearance', 1),
        (@Id, N'Lab clearance', 2),
        (@Id, N'Ward nurse sign-off', 3);

    UPDATE dbo.Admission SET Status = N'DischargePending' WHERE AdmissionId = @AdmissionId;
    COMMIT TRANSACTION;

    EXEC dbo.sp_GetDischargeById @Id;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_CompleteDischargeStep
    @DischargeStepId INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DischargeId INT, @IsComplete BIT, @StepName NVARCHAR(100), @PatientId INT;
    SELECT
        @DischargeId = ds.DischargeId,
        @IsComplete = ds.IsComplete,
        @StepName = ds.StepName,
        @PatientId = dc.PatientId
    FROM dbo.DischargeStep ds
    INNER JOIN dbo.DischargeCase dc ON dc.DischargeId = ds.DischargeId
    WHERE ds.DischargeStepId = @DischargeStepId;

    IF @DischargeId IS NULL THROW 50054, N'Discharge step not found.', 1;
    IF @IsComplete = 1 THROW 50055, N'Step already complete.', 1;
    IF EXISTS (SELECT 1 FROM dbo.DischargeCase WHERE DischargeId = @DischargeId AND Status = N'Completed')
        THROW 50056, N'Discharge already completed.', 1;

    -- Enforce cross-department approvals: Nurse cannot bypass pending Lab or Pharmacy work.
    IF @StepName = N'Lab clearance'
       AND EXISTS (SELECT 1 FROM dbo.LabOrder WHERE PatientId = @PatientId AND Status = N'Ordered')
        THROW 50059, N'Lab clearance blocked: patient still has pending lab orders. Lab must file results first.', 1;

    IF @StepName = N'Pharmacy clearance'
       AND EXISTS (SELECT 1 FROM dbo.Prescription WHERE PatientId = @PatientId AND Status = N'Active')
        THROW 50060, N'Pharmacy clearance blocked: patient still has undispensed prescriptions. Pharmacy must dispense first.', 1;

    UPDATE dbo.DischargeStep
    SET IsComplete = 1, CompletedAtUtc = SYSDATETIMEOFFSET()
    WHERE DischargeStepId = @DischargeStepId;

    SELECT DischargeStepId, DischargeId, StepName, SortOrder, IsComplete, CompletedAtUtc
    FROM dbo.DischargeStep
    WHERE DischargeStepId = @DischargeStepId;
END;
GO

IF OBJECT_ID(N'dbo.SchemaMigration', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName = N'210_discharge_clearance_rules')
BEGIN
    INSERT INTO dbo.SchemaMigration (MigrationName) VALUES (N'210_discharge_clearance_rules');
END;
GO
