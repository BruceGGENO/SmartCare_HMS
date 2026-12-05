-- SmartCare HMS: additive administration foundation, run once per database.
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRY
BEGIN TRAN;
IF OBJECT_ID(N'dbo.RolePermission',N'U') IS NULL OR OBJECT_ID(N'dbo.AuditLog',N'U') IS NULL
 THROW 51000, 'Apply existing SmartCare schema first.', 1;
IF OBJECT_ID(N'dbo.SchemaMigration',N'U') IS NULL
 CREATE TABLE dbo.SchemaMigration (MigrationName nvarchar(100) PRIMARY KEY, AppliedAtUtc datetimeoffset NOT NULL DEFAULT SYSDATETIMEOFFSET());
IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WITH (UPDLOCK,HOLDLOCK) WHERE MigrationName=N'090_admin_foundation')
BEGIN
 CREATE TABLE dbo.Department (DepartmentId int IDENTITY PRIMARY KEY, Name nvarchar(100) NOT NULL UNIQUE, IsActive bit NOT NULL DEFAULT 1);
 CREATE TABLE dbo.Staff (StaffId uniqueidentifier PRIMARY KEY DEFAULT NEWID(), StaffNumber nvarchar(50) NOT NULL UNIQUE, FullName nvarchar(200) NOT NULL, DepartmentId int NOT NULL REFERENCES dbo.Department(DepartmentId), JobTitle nvarchar(100) NOT NULL, UserId uniqueidentifier NULL REFERENCES dbo.[User](UserId), IsActive bit NOT NULL DEFAULT 1, CreatedAtUtc datetimeoffset NOT NULL DEFAULT SYSDATETIMEOFFSET());
 CREATE UNIQUE INDEX UX_Staff_UserId ON dbo.Staff(UserId) WHERE UserId IS NOT NULL;
 DECLARE @Codes TABLE (Code nvarchar(100) PRIMARY KEY);
 INSERT @Codes VALUES
 (N'staff.read'),
 (N'staff.create'),
 (N'staff.update'),
 (N'staff.status.manage'),
 (N'departments.read'),
 (N'departments.manage'),
 (N'users.read'),
 (N'users.create'),
 (N'users.update'),
 (N'users.status.manage'),
 (N'users.password.reset'),
 (N'users.roles.manage'),
 (N'roles.read'),
 (N'roles.create'),
 (N'roles.update'),
 (N'roles.permissions.manage'),
 (N'permissions.read');
 INSERT dbo.Permission(PermissionCode,Description) SELECT Code,Code FROM @Codes c WHERE NOT EXISTS (SELECT 1 FROM dbo.Permission p WHERE p.PermissionCode=c.Code);
 -- Bootstrap only Super Admin; no automatic grant to other roles.
 INSERT dbo.RolePermission(RoleName,PermissionCode)
 SELECT N'Super Admin',Code FROM @Codes c WHERE NOT EXISTS (SELECT 1 FROM dbo.RolePermission r WHERE r.RoleName=N'Super Admin' AND r.PermissionCode=c.Code);
 INSERT dbo.SchemaMigration(MigrationName) VALUES(N'090_admin_foundation');
END;
-- Keep existing authentication contract; inactive users have no effective permissions.
EXEC(N'CREATE OR ALTER PROCEDURE dbo.sp_GetUserPermissions @UserId uniqueidentifier AS BEGIN SET NOCOUNT ON; SELECT DISTINCT rp.PermissionCode FROM dbo.UserRole ur JOIN dbo.[User] u ON u.UserId=ur.UserId JOIN dbo.RolePermission rp ON rp.RoleName=ur.RoleName WHERE ur.UserId=@UserId AND u.IsActive=1 ORDER BY rp.PermissionCode; END');
COMMIT;
END TRY
BEGIN CATCH
 IF @@TRANCOUNT>0 ROLLBACK;
 THROW;
END CATCH;
GO
CREATE OR ALTER PROCEDURE dbo.sp_AdminListUsers @Query nvarchar(200)=NULL AS
BEGIN
 SET NOCOUNT ON;
 SELECT TOP (200) UserId,UserName,DisplayName,IsActive,CreatedAtUtc FROM dbo.[User] WHERE @Query IS NULL OR UserName LIKE N'%'+@Query+N'%' OR DisplayName LIKE N'%'+@Query+N'%' ORDER BY UserName;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_AdminListRoles AS
BEGIN SET NOCOUNT ON; SELECT RoleName FROM dbo.Role ORDER BY RoleName; END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_AdminListPermissions AS
BEGIN SET NOCOUNT ON; SELECT PermissionCode,Description FROM dbo.Permission ORDER BY PermissionCode; END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_AdminListRolePermissions @RoleName nvarchar(50) AS
BEGIN SET NOCOUNT ON; SELECT PermissionCode FROM dbo.RolePermission WHERE RoleName=@RoleName ORDER BY PermissionCode; END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_AdminListDepartments AS
BEGIN SET NOCOUNT ON; SELECT DepartmentId,Name,IsActive FROM dbo.Department ORDER BY Name; END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_AdminListStaff AS
BEGIN SET NOCOUNT ON; SELECT s.StaffId,s.StaffNumber,s.FullName,s.DepartmentId,d.Name AS DepartmentName,s.JobTitle,s.UserId,s.IsActive,s.CreatedAtUtc FROM dbo.Staff s JOIN dbo.Department d ON d.DepartmentId=s.DepartmentId ORDER BY s.FullName; END;
GO
