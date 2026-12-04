SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- Enforce pharmacy stock availability, quantity limits, and duplicate active prescription checks at prescription time.
CREATE OR ALTER PROCEDURE dbo.sp_CreatePrescription
    @PatientId INT,
    @DrugId INT,
    @Dose NVARCHAR(80),
    @Quantity INT,
    @PrescribedByUserId UNIQUEIDENTIFIER = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Patient WHERE PatientId = @PatientId)
        THROW 50031, N'Patient not found.', 1;

    DECLARE @StockQty INT;
    SELECT @StockQty = StockQty
    FROM dbo.Drug WITH (UPDLOCK, HOLDLOCK)
    WHERE DrugId = @DrugId;

    IF @StockQty IS NULL
        THROW 50032, N'Drug not found.', 1;

    IF @Quantity <= 0 OR @Quantity > 500
        THROW 50033, N'Quantity must be between 1 and 500 units.', 1;

    IF @StockQty <= 0
        THROW 50035, N'Cannot prescribe: this medication is currently out of stock.', 1;

    DECLARE @ReservedQty INT = 0;
    SELECT @ReservedQty = ISNULL(SUM(Quantity), 0)
    FROM dbo.Prescription
    WHERE DrugId = @DrugId
      AND Status = N'Active';

    IF (@Quantity + @ReservedQty) > @StockQty
    BEGIN
        DECLARE @Remaining INT = @StockQty - @ReservedQty;
        IF @Remaining < 0 SET @Remaining = 0;
        DECLARE @Msg NVARCHAR(200) = CONCAT(N'Insufficient available stock. Only ', @Remaining, N' unreserved unit(s) available.');
        THROW 50035, @Msg, 1;
    END

    IF EXISTS (
        SELECT 1
        FROM dbo.Prescription
        WHERE PatientId = @PatientId
          AND DrugId = @DrugId
          AND Status = N'Active'
    )
        THROW 50037, N'Patient already has an active undispensed prescription for this medication.', 1;

    INSERT INTO dbo.Prescription (PatientId, DrugId, Dose, Quantity, PrescribedByUserId, Status)
    VALUES (@PatientId, @DrugId, LTRIM(RTRIM(@Dose)), @Quantity, @PrescribedByUserId, N'Active');

    DECLARE @Id INT = SCOPE_IDENTITY();
    EXEC dbo.sp_GetPrescriptionById @Id;
END;
GO

IF OBJECT_ID(N'dbo.SchemaMigration', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName = N'220_pharmacy_prescription_validation')
BEGIN
    INSERT INTO dbo.SchemaMigration (MigrationName) VALUES (N'220_pharmacy_prescription_validation');
END;
GO
