-- SmartCare HMS — Consolidated Database Schema (for Entity Framework Core ApiContext)
-- Replaces the 30 incremental stored-procedure scripts with clean table definitions.

IF DB_ID(N'SmartCareHMS_Arthur') IS NULL
    CREATE DATABASE [SmartCareHMS_Arthur];
GO
USE [SmartCareHMS_Arthur];
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Authentication, RBAC & MFA
CREATE TABLE dbo.[User] (
    UserId           UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_User PRIMARY KEY DEFAULT NEWID(),
    UserName         NVARCHAR(100)    NOT NULL CONSTRAINT UQ_User_UserName UNIQUE,
    DisplayName      NVARCHAR(200)    NOT NULL,
    PasswordHash     NVARCHAR(200)    NOT NULL,
    PasswordSalt     NVARCHAR(200)    NOT NULL,
    IsActive         BIT              NOT NULL DEFAULT 1,
    FailedLoginCount INT              NOT NULL DEFAULT 0,
    LockoutEndUtc    DATETIMEOFFSET   NULL,
    CreatedAtUtc     DATETIMEOFFSET   NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    SessionVersion   BIGINT           NOT NULL DEFAULT 1
);

CREATE TABLE dbo.Role (
    RoleName NVARCHAR(50) NOT NULL CONSTRAINT PK_Role PRIMARY KEY
);

CREATE TABLE dbo.Permission (
    PermissionCode NVARCHAR(100) NOT NULL CONSTRAINT PK_Permission PRIMARY KEY,
    Description    NVARCHAR(200) NOT NULL
);

CREATE TABLE dbo.RolePermission (
    RoleName       NVARCHAR(50)  NOT NULL,
    PermissionCode NVARCHAR(100) NOT NULL,
    CONSTRAINT PK_RolePermission PRIMARY KEY (RoleName, PermissionCode),
    CONSTRAINT FK_RolePermission_Role FOREIGN KEY (RoleName) REFERENCES dbo.Role(RoleName),
    CONSTRAINT FK_RolePermission_Permission FOREIGN KEY (PermissionCode) REFERENCES dbo.Permission(PermissionCode)
);

CREATE TABLE dbo.UserRole (
    UserId   UNIQUEIDENTIFIER NOT NULL,
    RoleName NVARCHAR(50)     NOT NULL,
    CONSTRAINT PK_UserRole PRIMARY KEY (UserId, RoleName),
    CONSTRAINT FK_UserRole_User FOREIGN KEY (UserId) REFERENCES dbo.[User](UserId),
    CONSTRAINT FK_UserRole_Role FOREIGN KEY (RoleName) REFERENCES dbo.Role(RoleName)
);

CREATE TABLE dbo.UserTotp (
    UserId          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_UserTotp PRIMARY KEY,
    EncryptedSecret NVARCHAR(512)    NOT NULL,
    IsConfirmed     BIT              NOT NULL DEFAULT 0,
    CreatedAtUtc    DATETIME2(7)     NOT NULL DEFAULT SYSUTCDATETIME(),
    UpdatedAtUtc    DATETIME2(7)     NOT NULL DEFAULT SYSUTCDATETIME()
);

CREATE TABLE dbo.RefreshToken (
    RefreshTokenId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_RefreshToken PRIMARY KEY DEFAULT NEWID(),
    UserId            UNIQUEIDENTIFIER NOT NULL REFERENCES dbo.[User](UserId),
    TokenHash         NVARCHAR(128)    NOT NULL,
    ExpiresAtUtc      DATETIMEOFFSET   NOT NULL,
    CreatedAtUtc      DATETIMEOFFSET   NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    RevokedAtUtc      DATETIMEOFFSET   NULL,
    ReplacedByTokenId UNIQUEIDENTIFIER NULL
);

CREATE TABLE dbo.OtpChallenge (
    OtpId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_OtpChallenge PRIMARY KEY DEFAULT NEWID(),
    UserId        UNIQUEIDENTIFIER NOT NULL REFERENCES dbo.[User](UserId),
    CodeHash      NVARCHAR(200)    NOT NULL,
    CodeSalt      NVARCHAR(200)    NOT NULL,
    Purpose       NVARCHAR(50)     NOT NULL,
    ExpiresAtUtc  DATETIMEOFFSET   NOT NULL,
    ConsumedAtUtc DATETIMEOFFSET   NULL,
    CreatedAtUtc  DATETIMEOFFSET   NOT NULL DEFAULT SYSDATETIMEOFFSET()
);

-- 2. Hospital Structure (Departments, Staff & Doctor Schedules)
CREATE TABLE dbo.Department (
    DepartmentId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Department PRIMARY KEY,
    Name         NVARCHAR(100)     NOT NULL CONSTRAINT UQ_Department_Name UNIQUE,
    IsActive     BIT               NOT NULL DEFAULT 1
);

CREATE TABLE dbo.Staff (
    StaffId      UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Staff PRIMARY KEY DEFAULT NEWID(),
    StaffNumber  NVARCHAR(50)     NOT NULL CONSTRAINT UQ_Staff_StaffNumber UNIQUE,
    FullName     NVARCHAR(200)    NOT NULL,
    DepartmentId INT              NOT NULL REFERENCES dbo.Department(DepartmentId),
    JobTitle     NVARCHAR(100)    NOT NULL,
    UserId       UNIQUEIDENTIFIER NULL REFERENCES dbo.[User](UserId),
    IsActive     BIT              NOT NULL DEFAULT 1,
    CreatedAtUtc DATETIMEOFFSET   NOT NULL DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE dbo.DoctorProfile (
    UserId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_DoctorProfile PRIMARY KEY REFERENCES dbo.[User](UserId),
    Specialty NVARCHAR(100)    NOT NULL,
    StartHour INT              NOT NULL DEFAULT 8,
    EndHour   INT              NOT NULL DEFAULT 17
);

-- 3. Patients, Clinical EHR & Appointments
CREATE TABLE dbo.Patient (
    PatientId    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Patient PRIMARY KEY,
    UserId       UNIQUEIDENTIFIER  NULL REFERENCES dbo.[User](UserId),
    Mrn          NVARCHAR(20)      NOT NULL CONSTRAINT UQ_Patient_Mrn UNIQUE,
    FullName     NVARCHAR(200)     NOT NULL,
    DateOfBirth  DATE              NULL,
    Phone        NVARCHAR(30)      NULL,
    CreatedAtUtc DATETIMEOFFSET    NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    Sex          NVARCHAR(20)      NULL
);

CREATE TABLE dbo.PatientActivation (
    CodeHash CHAR(64)    NOT NULL CONSTRAINT PK_PatientActivation PRIMARY KEY,
    PatientId INT        NOT NULL REFERENCES dbo.Patient(PatientId),
    Expires   DATETIME2  NOT NULL,
    Used      BIT        NOT NULL DEFAULT 0
);

CREATE TABLE dbo.PatientAllergy (
    AllergyId  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PatientAllergy PRIMARY KEY,
    PatientId  INT               NOT NULL REFERENCES dbo.Patient(PatientId),
    Substance  NVARCHAR(200)     NOT NULL,
    Reaction   NVARCHAR(300)     NULL,
    Severity   NVARCHAR(50)      NULL,
    NotedAtUtc DATETIMEOFFSET    NOT NULL DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE dbo.IcdCode (
    Code        NVARCHAR(16)  NOT NULL CONSTRAINT PK_IcdCode PRIMARY KEY,
    Description NVARCHAR(300) NOT NULL
);

CREATE TABLE dbo.PatientDiagnosis (
    DiagnosisId       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PatientDiagnosis PRIMARY KEY,
    PatientId         INT               NOT NULL REFERENCES dbo.Patient(PatientId),
    IcdCode           NVARCHAR(16)      NOT NULL REFERENCES dbo.IcdCode(Code),
    Notes             NVARCHAR(500)     NULL,
    DiagnosedByUserId UNIQUEIDENTIFIER  NULL,
    DiagnosedAtUtc    DATETIMEOFFSET    NOT NULL DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE dbo.ReleasedClinicalNote (
    NoteId       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReleasedClinicalNote PRIMARY KEY,
    PatientId    INT               NOT NULL REFERENCES dbo.Patient(PatientId),
    AuthorName   NVARCHAR(200)     NOT NULL,
    Body         NVARCHAR(1000)    NOT NULL,
    CreatedAtUtc DATETIMEOFFSET    NOT NULL DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE dbo.Appointment (
    AppointmentId     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Appointment PRIMARY KEY,
    PublicId          UNIQUEIDENTIFIER  NOT NULL DEFAULT NEWID(),
    PatientId         INT               NOT NULL REFERENCES dbo.Patient(PatientId),
    DoctorUserId      UNIQUEIDENTIFIER  NOT NULL REFERENCES dbo.[User](UserId),
    Department        NVARCHAR(100)     NOT NULL,
    ScheduledAtUtc    DATETIME2(0)      NOT NULL,
    Status            NVARCHAR(30)      NOT NULL DEFAULT N'Booked',
    CancelReason      NVARCHAR(300)     NULL,
    CheckInCode       CHAR(8)           NOT NULL,
    CreatedAtUtc      DATETIMEOFFSET    NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    QueueStation      NVARCHAR(30)      NULL,
    QueueEnteredAtUtc DATETIME2(0)      NULL,
    CalledAtUtc       DATETIME2(0)      NULL,
    CompletedAtUtc    DATETIME2(0)      NULL
);

-- 4. Laboratory & Pharmacy
CREATE TABLE dbo.LabTest (
    LabTestId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_LabTest PRIMARY KEY,
    Code      NVARCHAR(20)      NOT NULL CONSTRAINT UQ_LabTest_Code UNIQUE,
    Name      NVARCHAR(120)     NOT NULL,
    Specimen  NVARCHAR(60)      NULL
);

CREATE TABLE dbo.LabOrder (
    LabOrderId       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_LabOrder PRIMARY KEY,
    PatientId        INT               NOT NULL REFERENCES dbo.Patient(PatientId),
    LabTestId        INT               NOT NULL REFERENCES dbo.LabTest(LabTestId),
    OrderedByUserId  UNIQUEIDENTIFIER  NULL,
    Status           NVARCHAR(30)      NOT NULL DEFAULT N'Ordered',
    ResultValue      NVARCHAR(200)     NULL,
    ResultNotes      NVARCHAR(500)     NULL,
    ResultedByUserId UNIQUEIDENTIFIER  NULL,
    OrderedAtUtc     DATETIMEOFFSET    NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    ResultedAtUtc    DATETIMEOFFSET    NULL
);

CREATE TABLE dbo.Drug (
    DrugId   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Drug PRIMARY KEY,
    Code     NVARCHAR(20)      NOT NULL CONSTRAINT UQ_Drug_Code UNIQUE,
    Name     NVARCHAR(120)     NOT NULL,
    Strength NVARCHAR(60)      NULL,
    StockQty INT               NOT NULL DEFAULT 0
);

CREATE TABLE dbo.Prescription (
    PrescriptionId     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Prescription PRIMARY KEY,
    PatientId          INT               NOT NULL REFERENCES dbo.Patient(PatientId),
    DrugId             INT               NOT NULL REFERENCES dbo.Drug(DrugId),
    Dose               NVARCHAR(80)      NOT NULL,
    Quantity           INT               NOT NULL,
    PrescribedByUserId UNIQUEIDENTIFIER  NULL,
    Status             NVARCHAR(30)      NOT NULL DEFAULT N'Active',
    PrescribedAtUtc    DATETIMEOFFSET    NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    DispensedAtUtc     DATETIMEOFFSET    NULL,
    DispensedByUserId  UNIQUEIDENTIFIER  NULL
);

-- 5. Beds, Admissions, Discharge & Visitor Passes
CREATE TABLE dbo.Ward (
    WardId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Ward PRIMARY KEY,
    Name   NVARCHAR(80)      NOT NULL,
    Code   NVARCHAR(20)      NOT NULL CONSTRAINT UQ_Ward_Code UNIQUE
);

CREATE TABLE dbo.Bed (
    BedId  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Bed PRIMARY KEY,
    WardId INT               NOT NULL REFERENCES dbo.Ward(WardId),
    Code   NVARCHAR(20)      NOT NULL CONSTRAINT UQ_Bed_Code UNIQUE,
    Status NVARCHAR(30)      NOT NULL DEFAULT N'Available'
);

CREATE TABLE dbo.Admission (
    AdmissionId     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Admission PRIMARY KEY,
    PatientId       INT               NOT NULL REFERENCES dbo.Patient(PatientId),
    BedId           INT               NOT NULL REFERENCES dbo.Bed(BedId),
    Status          NVARCHAR(30)      NOT NULL DEFAULT N'Admitted',
    AdmittedAtUtc   DATETIMEOFFSET    NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    DischargedAtUtc DATETIMEOFFSET    NULL
);

CREATE TABLE dbo.DischargeCase (
    DischargeId    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DischargeCase PRIMARY KEY,
    AdmissionId    INT               NOT NULL REFERENCES dbo.Admission(AdmissionId),
    PatientId      INT               NOT NULL REFERENCES dbo.Patient(PatientId),
    Status         NVARCHAR(30)      NOT NULL DEFAULT N'InProgress',
    CreatedAtUtc   DATETIMEOFFSET    NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    CompletedAtUtc DATETIMEOFFSET    NULL
);

CREATE TABLE dbo.DischargeStep (
    DischargeStepId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DischargeStep PRIMARY KEY,
    DischargeId     INT               NOT NULL REFERENCES dbo.DischargeCase(DischargeId),
    StepName        NVARCHAR(80)      NOT NULL,
    SortOrder       INT               NOT NULL,
    IsComplete      BIT               NOT NULL DEFAULT 0,
    CompletedAtUtc  DATETIMEOFFSET    NULL
);

CREATE TABLE dbo.VisitAuthorization (
    CodeHash    CHAR(64)  NOT NULL CONSTRAINT PK_VisitAuthorization PRIMARY KEY,
    AdmissionId INT       NOT NULL REFERENCES dbo.Admission(AdmissionId),
    Expires     DATETIME2 NOT NULL,
    Used        BIT       NOT NULL DEFAULT 0
);

CREATE TABLE dbo.VisitorPass (
    PassCode    UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_VisitorPass PRIMARY KEY DEFAULT NEWID(),
    AdmissionId INT              NOT NULL REFERENCES dbo.Admission(AdmissionId),
    VisitorName NVARCHAR(200)    NOT NULL,
    VisitAt     DATETIME2        NOT NULL,
    Used        BIT              NOT NULL DEFAULT 0
);

-- 6. Billing, Revenue & Packages
CREATE TABLE dbo.Invoice (
    InvoiceId    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Invoice PRIMARY KEY,
    PatientId    INT               NOT NULL REFERENCES dbo.Patient(PatientId),
    PatientName  NVARCHAR(200)     NOT NULL,
    PatientMrn   NVARCHAR(20)      NOT NULL,
    TotalAmount  DECIMAL(18,2)     NOT NULL,
    PaidAmount   DECIMAL(18,2)     NOT NULL DEFAULT 0,
    Status       NVARCHAR(30)      NOT NULL DEFAULT N'Pending',
    CreatedAtUtc DATETIMEOFFSET    NOT NULL DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE dbo.InvoiceLine (
    InvoiceLineId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_InvoiceLine PRIMARY KEY,
    InvoiceId     INT               NOT NULL REFERENCES dbo.Invoice(InvoiceId),
    Description   NVARCHAR(200)     NOT NULL,
    UnitPrice     DECIMAL(18,2)     NOT NULL,
    Quantity      INT               NOT NULL,
    LineTotal     AS (UnitPrice * Quantity) PERSISTED
);

CREATE TABLE dbo.Payment (
    PaymentId            INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Payment PRIMARY KEY,
    InvoiceId            INT               NOT NULL REFERENCES dbo.Invoice(InvoiceId),
    Amount               DECIMAL(18,2)     NOT NULL,
    PaymentMethod        NVARCHAR(50)      NOT NULL,
    TransactionReference NVARCHAR(100)     NOT NULL,
    PaidAtUtc            DATETIMEOFFSET    NOT NULL DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE dbo.PrepaidPackage (
    PackageId      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PrepaidPackage PRIMARY KEY,
    PatientId      INT               NOT NULL REFERENCES dbo.Patient(PatientId),
    PatientName    NVARCHAR(200)     NOT NULL,
    PatientMrn     NVARCHAR(20)      NOT NULL,
    PackageName    NVARCHAR(100)     NOT NULL,
    TotalSessions  INT               NOT NULL,
    UsedSessions   INT               NOT NULL DEFAULT 0,
    TotalAmount    DECIMAL(18,2)     NOT NULL,
    PurchasedAtUtc DATETIMEOFFSET    NOT NULL DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE dbo.PackageUsage (
    UsageId          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PackageUsage PRIMARY KEY,
    PackageId        INT               NOT NULL REFERENCES dbo.PrepaidPackage(PackageId),
    SessionNumber    INT               NOT NULL,
    RecognizedAmount DECIMAL(18,2)     NOT NULL,
    Notes            NVARCHAR(200)     NULL,
    ConsumedAtUtc    DATETIMEOFFSET    NOT NULL DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE dbo.TreatmentPackage (
    PackagePurchaseId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_TreatmentPackage PRIMARY KEY,
    PatientId         INT               NOT NULL REFERENCES dbo.Patient(PatientId),
    Name              NVARCHAR(200)     NOT NULL,
    SessionsPurchased INT               NOT NULL,
    SessionsConsumed  INT               NOT NULL DEFAULT 0
);

-- 7. Documents, Audit & Outbox
CREATE TABLE dbo.Document (
    DocumentId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Document PRIMARY KEY DEFAULT NEWID(),
    OriginalFileName NVARCHAR(255)    NOT NULL,
    ContentType      NVARCHAR(100)    NOT NULL,
    SizeBytes        INT              NOT NULL,
    StoredFileName   NVARCHAR(260)    NOT NULL,
    EntityType       NVARCHAR(100)    NULL,
    EntityId         NVARCHAR(64)     NULL,
    UploadedByUserId NVARCHAR(64)     NULL,
    UploadedAtUtc    DATETIMEOFFSET   NOT NULL DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE dbo.AuditLog (
    AuditLogId    BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AuditLog PRIMARY KEY,
    Action        NVARCHAR(100)        NOT NULL,
    EntityType    NVARCHAR(100)        NOT NULL,
    EntityId      NVARCHAR(64)         NULL,
    ActorUserId   NVARCHAR(64)         NULL,
    Outcome       NVARCHAR(50)         NOT NULL,
    OccurredAtUtc DATETIMEOFFSET       NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    CorrelationId NVARCHAR(64)         NULL
);

CREATE TABLE dbo.Outbox (
    OutboxId     BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Outbox PRIMARY KEY,
    Channel      NVARCHAR(20)         NOT NULL,
    Recipient    NVARCHAR(200)        NOT NULL,
    Subject      NVARCHAR(200)        NOT NULL,
    Body         NVARCHAR(1000)       NOT NULL,
    Status       NVARCHAR(20)         NOT NULL DEFAULT N'Queued',
    CreatedAtUtc DATETIMEOFFSET       NOT NULL DEFAULT SYSDATETIMEOFFSET()
);
GO
