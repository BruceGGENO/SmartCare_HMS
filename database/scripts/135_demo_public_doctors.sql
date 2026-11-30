-- Demo public doctor directory for Find Doctor / Specialties (presentation seed).
-- Safe to re-run. Requires 090 (Department/Staff) + 130 (DoctorProfile) + demo users.
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID(N'dbo.SchemaMigration', N'U') IS NULL
    THROW 51200, N'Apply migration 090 first.', 1;

-- Departments
IF NOT EXISTS (SELECT 1 FROM dbo.Department WHERE Name = N'General Medicine')
    INSERT INTO dbo.Department (Name) VALUES (N'General Medicine');
IF NOT EXISTS (SELECT 1 FROM dbo.Department WHERE Name = N'Cardiology')
    INSERT INTO dbo.Department (Name) VALUES (N'Cardiology');
IF NOT EXISTS (SELECT 1 FROM dbo.Department WHERE Name = N'Pediatrics')
    INSERT INTO dbo.Department (Name) VALUES (N'Pediatrics');
IF NOT EXISTS (SELECT 1 FROM dbo.Department WHERE Name = N'Emergency Care')
    INSERT INTO dbo.Department (Name) VALUES (N'Emergency Care');
GO

-- Let Hospital Admin publish doctors during demos (permission-based; still audited).
IF EXISTS (SELECT 1 FROM dbo.Role WHERE RoleName = N'Hospital Admin')
   AND EXISTS (SELECT 1 FROM dbo.Permission WHERE PermissionCode = N'staff.update')
   AND NOT EXISTS (
        SELECT 1 FROM dbo.RolePermission
        WHERE RoleName = N'Hospital Admin' AND PermissionCode = N'staff.update')
    INSERT INTO dbo.RolePermission (RoleName, PermissionCode)
    VALUES (N'Hospital Admin', N'staff.update');
GO

-- Extra demo doctor accounts (password cloned from seeded `doctor` user → Demo@12345).
DECLARE @Hash NVARCHAR(200), @Salt NVARCHAR(200);
SELECT @Hash = PasswordHash, @Salt = PasswordSalt FROM dbo.[User] WHERE UserName = N'doctor';

IF @Hash IS NOT NULL
BEGIN
    IF NOT EXISTS (SELECT 1 FROM dbo.[User] WHERE UserName = N'doctor.cardio')
    BEGIN
        DECLARE @CardioId UNIQUEIDENTIFIER = NEWID();
        INSERT INTO dbo.[User] (UserId, UserName, DisplayName, PasswordHash, PasswordSalt)
        VALUES (@CardioId, N'doctor.cardio', N'Dr. Aline Uwase', @Hash, @Salt);
        INSERT INTO dbo.UserRole (UserId, RoleName) VALUES (@CardioId, N'Doctor');
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.[User] WHERE UserName = N'doctor.pedia')
    BEGIN
        DECLARE @PediaId UNIQUEIDENTIFIER = NEWID();
        INSERT INTO dbo.[User] (UserId, UserName, DisplayName, PasswordHash, PasswordSalt)
        VALUES (@PediaId, N'doctor.pedia', N'Dr. Eric Niyonsenga', @Hash, @Salt);
        INSERT INTO dbo.UserRole (UserId, RoleName) VALUES (@PediaId, N'Doctor');
    END
END
GO

-- Link Doctor role users to Staff + publish DoctorProfile (required by sp_PublicDoctors).
DECLARE @General INT = (SELECT DepartmentId FROM dbo.Department WHERE Name = N'General Medicine');
DECLARE @CardioDept INT = (SELECT DepartmentId FROM dbo.Department WHERE Name = N'Cardiology');
DECLARE @PediaDept INT = (SELECT DepartmentId FROM dbo.Department WHERE Name = N'Pediatrics');

DECLARE @Docs TABLE (
    UserName NVARCHAR(100),
    StaffNumber NVARCHAR(50),
    JobTitle NVARCHAR(100),
    DepartmentId INT,
    Specialty NVARCHAR(100),
    StartHour INT,
    EndHour INT
);

INSERT INTO @Docs VALUES
(N'doctor', N'STAFF-DOC-001', N'Physician', @General, N'General Practice', 8, 17),
(N'doctor.cardio', N'STAFF-DOC-002', N'Cardiologist', @CardioDept, N'Cardiology', 9, 16),
(N'doctor.pedia', N'STAFF-DOC-003', N'Pediatrician', @PediaDept, N'Pediatrics', 8, 15);

DECLARE @UserName NVARCHAR(100), @StaffNumber NVARCHAR(50), @JobTitle NVARCHAR(100),
        @DepartmentId INT, @Specialty NVARCHAR(100), @StartHour INT, @EndHour INT,
        @UserId UNIQUEIDENTIFIER, @DisplayName NVARCHAR(200);

DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT UserName, StaffNumber, JobTitle, DepartmentId, Specialty, StartHour, EndHour FROM @Docs;
OPEN c;
FETCH NEXT FROM c INTO @UserName, @StaffNumber, @JobTitle, @DepartmentId, @Specialty, @StartHour, @EndHour;
WHILE @@FETCH_STATUS = 0
BEGIN
    SELECT @UserId = UserId, @DisplayName = DisplayName FROM dbo.[User] WHERE UserName = @UserName;
    IF @UserId IS NOT NULL AND @DepartmentId IS NOT NULL
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM dbo.Staff WHERE UserId = @UserId)
            INSERT INTO dbo.Staff (StaffId, StaffNumber, FullName, DepartmentId, JobTitle, UserId, IsActive)
            VALUES (NEWID(), @StaffNumber, @DisplayName, @DepartmentId, @JobTitle, @UserId, 1);

        IF NOT EXISTS (SELECT 1 FROM dbo.DoctorProfile WHERE UserId = @UserId)
            INSERT INTO dbo.DoctorProfile (UserId, Specialty, StartHour, EndHour)
            VALUES (@UserId, @Specialty, @StartHour, @EndHour);
        ELSE
            UPDATE dbo.DoctorProfile
            SET Specialty = @Specialty, StartHour = @StartHour, EndHour = @EndHour
            WHERE UserId = @UserId;
    END
    FETCH NEXT FROM c INTO @UserName, @StaffNumber, @JobTitle, @DepartmentId, @Specialty, @StartHour, @EndHour;
END
CLOSE c; DEALLOCATE c;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName = N'135_demo_public_doctors')
    INSERT INTO dbo.SchemaMigration (MigrationName) VALUES (N'135_demo_public_doctors');
GO

PRINT N'Demo public doctors ready (doctor / doctor.cardio / doctor.pedia).';
GO
