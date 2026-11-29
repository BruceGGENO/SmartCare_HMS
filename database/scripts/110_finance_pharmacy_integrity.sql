SET XACT_ABORT ON;
SET NOCOUNT ON;
BEGIN TRY
 BEGIN TRANSACTION;
 IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name='CK_Invoice_Balance05') ALTER TABLE dbo.Invoice WITH CHECK ADD CONSTRAINT CK_Invoice_Balance05 CHECK (TotalAmount>=0 AND PaidAmount>=0 AND PaidAmount<=TotalAmount);
 IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name='CK_Drug_Stock05') ALTER TABLE dbo.Drug WITH CHECK ADD CONSTRAINT CK_Drug_Stock05 CHECK (StockQty>=0);
 IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name='CK_Payment_Amount05') ALTER TABLE dbo.Payment WITH CHECK ADD CONSTRAINT CK_Payment_Amount05 CHECK (Amount>0);
 IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.Payment') AND name='UX_Payment_Reference05') CREATE UNIQUE INDEX UX_Payment_Reference05 ON dbo.Payment(TransactionReference);
 IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.PackageUsage') AND name='UX_PackageUsage_Session05') CREATE UNIQUE INDEX UX_PackageUsage_Session05 ON dbo.PackageUsage(PackageId,SessionNumber);
 EXEC(N'CREATE OR ALTER PROCEDURE dbo.sp_RecordPayment
    @InvoiceId            INT,
    @Amount               DECIMAL(18,2),
    @PaymentMethod        NVARCHAR(50),
    @TransactionReference NVARCHAR(100)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Total DECIMAL(18,2);
    DECLARE @Paid  DECIMAL(18,2);
    DECLARE @Status NVARCHAR(30);

    BEGIN TRANSACTION;
    SELECT @Total = TotalAmount, @Paid = PaidAmount, @Status = Status
    FROM dbo.Invoice WITH (UPDLOCK,HOLDLOCK)
    WHERE InvoiceId = @InvoiceId;

    IF EXISTS (SELECT 1 FROM dbo.Payment WHERE TransactionReference=@TransactionReference)
        THROW 50006, N''Payment reference already recorded.'', 1;

    IF @Total IS NULL
        THROW 50003, N''Invoice not found.'', 1;

    IF @Status = N''Paid'' OR @Paid >= @Total
        THROW 50004, N''Invoice is already paid.'', 1;

    IF @Amount <= 0
        THROW 50005, N''Payment amount must be greater than zero.'', 1;

    IF @Amount > (@Total - @Paid)
        THROW 50006, N''Payment exceeds remaining balance.'', 1;



    INSERT INTO dbo.Payment (InvoiceId, Amount, PaymentMethod, TransactionReference)
    VALUES (@InvoiceId, @Amount, @PaymentMethod, @TransactionReference);

    DECLARE @PaymentId INT = SCOPE_IDENTITY();

    UPDATE dbo.Invoice
    SET
        PaidAmount = PaidAmount + @Amount,
        Status = CASE
            WHEN (PaidAmount + @Amount) >= TotalAmount THEN N''Paid''
            ELSE N''Partial''
        END
    WHERE InvoiceId = @InvoiceId;

    COMMIT TRANSACTION;

    SELECT
        PaymentId,
        InvoiceId,
        Amount,
        PaymentMethod,
        TransactionReference,
        PaidAtUtc
    FROM dbo.Payment
    WHERE PaymentId = @PaymentId;
END');
 EXEC(N'CREATE OR ALTER PROCEDURE dbo.sp_ConsumePrepaidPackageSession
    @PackageId INT,
    @Notes     NVARCHAR(200) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @TotalSessions INT;
    DECLARE @UsedSessions INT;
    DECLARE @TotalAmount DECIMAL(18,2);
    DECLARE @PerSessionAmount DECIMAL(18,2);
    DECLARE @NextSession INT;

    BEGIN TRANSACTION;
    SELECT
        @TotalSessions = TotalSessions,
        @UsedSessions = UsedSessions,
        @TotalAmount = TotalAmount
    FROM dbo.PrepaidPackage WITH (UPDLOCK,HOLDLOCK)
    WHERE PackageId = @PackageId;

    IF @TotalSessions IS NULL
        THROW 50014, N''Package not found.'', 1;

    IF @UsedSessions >= @TotalSessions
        THROW 50015, N''No remaining sessions available in this package.'', 1;

    SET @NextSession = @UsedSessions + 1;
    SELECT @PerSessionAmount = ROUND(@TotalAmount * CAST(@NextSession AS decimal(18,2)) / @TotalSessions, 2) - ISNULL(SUM(RecognizedAmount),0) FROM dbo.PackageUsage WHERE PackageId=@PackageId;
    IF @PerSessionAmount < 0 THROW 50015, N''Existing package ledger requires reconciliation.'', 1;



    UPDATE dbo.PrepaidPackage
    SET UsedSessions = @NextSession
    WHERE PackageId = @PackageId;

    INSERT INTO dbo.PackageUsage (PackageId, SessionNumber, RecognizedAmount, Notes)
    VALUES (
        @PackageId,
        @NextSession,
        @PerSessionAmount,
        ISNULL(@Notes, N''Session '' + CAST(@NextSession AS NVARCHAR(10)) + N'' attended'')
    );

    DECLARE @UsageId INT = SCOPE_IDENTITY();

    COMMIT TRANSACTION;

    SELECT
        u.UsageId,
        u.PackageId,
        p.PatientName,
        p.PackageName,
        u.SessionNumber,
        u.RecognizedAmount,
        u.Notes,
        u.ConsumedAtUtc
    FROM dbo.PackageUsage u
    INNER JOIN dbo.PrepaidPackage p ON p.PackageId = u.PackageId
    WHERE u.UsageId = @UsageId;
END');
 EXEC(N'CREATE OR ALTER PROCEDURE dbo.sp_DispensePrescription
    @PrescriptionId INT,
    @DispensedByUserId UNIQUEIDENTIFIER = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;

    DECLARE @DrugId INT, @Qty INT, @Status NVARCHAR(30), @Stock INT;
    BEGIN TRANSACTION;
    SELECT @DrugId = DrugId, @Qty = Quantity, @Status = Status
    FROM dbo.Prescription WITH (UPDLOCK,HOLDLOCK) WHERE PrescriptionId = @PrescriptionId;

    IF @DrugId IS NULL THROW 50034, N''Prescription not found.'', 1;
    IF @Status <> N''Active'' THROW 50035, N''Prescription is not active.'', 1;

    SELECT @Stock = StockQty FROM dbo.Drug WITH (UPDLOCK,HOLDLOCK) WHERE DrugId = @DrugId;
    IF @Stock < @Qty THROW 50036, N''Insufficient stock.'', 1;


    UPDATE dbo.Drug SET StockQty = StockQty - @Qty WHERE DrugId = @DrugId;
    UPDATE dbo.Prescription
    SET Status = N''Dispensed'',
        DispensedAtUtc = SYSDATETIMEOFFSET(),
        DispensedByUserId = @DispensedByUserId
    WHERE PrescriptionId = @PrescriptionId;
    COMMIT TRANSACTION;

    EXEC dbo.sp_GetPrescriptionById @PrescriptionId;
END');
 EXEC(N'CREATE OR ALTER PROCEDURE dbo.sp_CreateInvoice
    @PatientId INT,
    @LinesJson NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @PatientName NVARCHAR(200);
    DECLARE @PatientMrn NVARCHAR(20);

    SELECT @PatientName = FullName, @PatientMrn = Mrn
    FROM dbo.Patient
    WHERE PatientId = @PatientId;

    IF @PatientName IS NULL
        THROW 50001, N''Patient not found.'', 1;

    IF @LinesJson IS NULL OR LEN(LTRIM(RTRIM(@LinesJson))) = 0
        THROW 50002, N''Invoice must include at least one line.'', 1;

    IF NOT EXISTS (
        SELECT 1
        FROM OPENJSON(@LinesJson)
        WITH (
            Description NVARCHAR(200) N''$.description'',
            UnitPrice   DECIMAL(18,2) N''$.unitPrice'',
            Quantity    INT           N''$.quantity''
        )
        WHERE Description IS NOT NULL AND LEN(LTRIM(RTRIM(Description))) > 0
          AND UnitPrice >= 0
          AND Quantity > 0)
        THROW 50002, N''Invoice must include at least one valid line.'', 1;

    IF EXISTS (SELECT 1 FROM OPENJSON(@LinesJson) WITH (Description NVARCHAR(200) N''$.description'', UnitPrice DECIMAL(18,2) N''$.unitPrice'', Quantity INT N''$.quantity'') WHERE Description IS NULL OR LEN(LTRIM(RTRIM(Description)))=0 OR UnitPrice IS NULL OR UnitPrice<0 OR Quantity IS NULL OR Quantity<=0) THROW 50002, N''Every invoice line must be valid.'', 1;
    BEGIN TRANSACTION;

    DECLARE @InvoiceId INT;

    INSERT INTO dbo.Invoice (PatientId, PatientName, PatientMrn, TotalAmount, PaidAmount, Status)
    VALUES (@PatientId, @PatientName, @PatientMrn, 0, 0, N''Pending'');

    SET @InvoiceId = SCOPE_IDENTITY();

    INSERT INTO dbo.InvoiceLine (InvoiceId, Description, UnitPrice, Quantity)
    SELECT
        @InvoiceId,
        LTRIM(RTRIM(Description)),
        UnitPrice,
        Quantity
    FROM OPENJSON(@LinesJson)
    WITH (
        Description NVARCHAR(200) N''$.description'',
        UnitPrice   DECIMAL(18,2) N''$.unitPrice'',
        Quantity    INT           N''$.quantity''
    )
    WHERE Description IS NOT NULL AND LEN(LTRIM(RTRIM(Description))) > 0
      AND UnitPrice >= 0
      AND Quantity > 0;

    UPDATE dbo.Invoice
    SET TotalAmount = (
            SELECT SUM(LineTotal) FROM dbo.InvoiceLine WHERE InvoiceId = @InvoiceId
        )
    WHERE InvoiceId = @InvoiceId;

    UPDATE dbo.Invoice SET Status=N''Paid'' WHERE InvoiceId=@InvoiceId AND TotalAmount=0;
    COMMIT TRANSACTION;

    SELECT
        InvoiceId,
        PatientId,
        PatientName,
        PatientMrn,
        TotalAmount,
        PaidAmount,
        Status,
        CreatedAtUtc
    FROM dbo.Invoice
    WHERE InvoiceId = @InvoiceId;
END');
 IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName=N'110_finance_pharmacy_integrity') INSERT dbo.SchemaMigration(MigrationName) VALUES(N'110_finance_pharmacy_integrity');
 COMMIT;
END TRY
BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
END CATCH;
