SET NOCOUNT ON; SET XACT_ABORT ON;
BEGIN TRY
BEGIN TRAN;
IF NOT EXISTS(SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName=N'090_admin_foundation') THROW 51100, 'Foundation required.', 1;
EXEC(N'CREATE OR ALTER PROCEDURE dbo.sp_AdminGuard @ActorUserId uniqueidentifier, @Permission nvarchar(100), @TargetUserId uniqueidentifier=NULL, @TargetRole nvarchar(50)=NULL AS
BEGIN
 SET NOCOUNT ON;
 IF @@TRANCOUNT=0 THROW 51100, ''Transaction required.'', 1;
 DECLARE @lock int;
 EXEC @lock=sys.sp_getapplock @Resource=N''SmartCare.AdminWrites'', @LockMode=''Exclusive'', @LockOwner=''Transaction'', @LockTimeout=10000;
 IF @lock<0 THROW 51101, ''Administrative lock unavailable.'', 1;
 IF NOT EXISTS (SELECT 1 FROM dbo.[User] u JOIN dbo.UserRole ur ON ur.UserId=u.UserId JOIN dbo.RolePermission rp ON rp.RoleName=ur.RoleName WHERE u.UserId=@ActorUserId AND u.IsActive=1 AND rp.PermissionCode=@Permission) THROW 51102, ''Permission denied.'', 1;
 IF EXISTS (SELECT rp.PermissionCode FROM dbo.UserRole ur JOIN dbo.RolePermission rp ON rp.RoleName=ur.RoleName WHERE ur.UserId=@TargetUserId EXCEPT SELECT rp.PermissionCode FROM dbo.UserRole ur JOIN dbo.RolePermission rp ON rp.RoleName=ur.RoleName WHERE ur.UserId=@ActorUserId) THROW 51102, ''Target exceeds delegated privileges.'', 1;
 IF EXISTS (SELECT PermissionCode FROM dbo.RolePermission WHERE RoleName=@TargetRole EXCEPT SELECT rp.PermissionCode FROM dbo.UserRole ur JOIN dbo.RolePermission rp ON rp.RoleName=ur.RoleName WHERE ur.UserId=@ActorUserId) THROW 51102, ''Role exceeds delegated privileges.'', 1;
END;');
EXEC(N'CREATE OR ALTER PROCEDURE dbo.sp_AdminAssertRecovery AS
BEGIN
 IF NOT EXISTS (SELECT 1 FROM dbo.[User] u JOIN dbo.UserRole ur ON ur.UserId=u.UserId WHERE u.IsActive=1 AND ur.RoleName=N''Super Admin'') THROW 51103, ''Last active Super Admin must remain.'', 1;
END;');
EXEC(N'
CREATE OR ALTER PROCEDURE dbo.sp_AdminCreateUser @ActorUserId uniqueidentifier, @UserId uniqueidentifier, @UserName nvarchar(100), @DisplayName nvarchar(200), @PasswordHash nvarchar(200), @PasswordSalt nvarchar(200) AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 IF @@TRANCOUNT<>0 THROW 51100, ''Call outside an existing transaction.'', 1;
 BEGIN TRY
 BEGIN TRAN;
 EXEC dbo.sp_AdminGuard @ActorUserId, N''users.create'';
 
 IF NULLIF(LTRIM(RTRIM(@UserName)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1;IF NULLIF(LTRIM(RTRIM(@DisplayName)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1;IF NULLIF(LTRIM(RTRIM(@PasswordHash)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1;IF NULLIF(LTRIM(RTRIM(@PasswordSalt)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1;
 INSERT dbo.[User](UserId,UserName,DisplayName,PasswordHash,PasswordSalt) VALUES(@UserId,TRIM(@UserName),TRIM(@DisplayName),@PasswordHash,@PasswordSalt);
 EXEC dbo.sp_AdminAssertRecovery;
 INSERT dbo.AuditLog(Action,EntityType,EntityId,ActorUserId,Outcome,OccurredAtUtc) VALUES(N''Admin.CreateUser'',N''User'',CONVERT(nvarchar(64),@UserId),CONVERT(nvarchar(64),@ActorUserId),N''Success'',SYSUTCDATETIME());
 COMMIT;
 END TRY
 BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
 END CATCH;
END;');
EXEC(N'
CREATE OR ALTER PROCEDURE dbo.sp_AdminUpdateUser @ActorUserId uniqueidentifier, @UserId uniqueidentifier, @DisplayName nvarchar(200) AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 IF @@TRANCOUNT<>0 THROW 51100, ''Call outside an existing transaction.'', 1;
 BEGIN TRY
 BEGIN TRAN;
 EXEC dbo.sp_AdminGuard @ActorUserId, N''users.update'', @TargetUserId=@UserId;
 
 IF NOT EXISTS (SELECT 1 FROM dbo.[User] WHERE UserId=@UserId) THROW 51105, ''User not found.'', 1;IF NULLIF(LTRIM(RTRIM(@DisplayName)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1; UPDATE dbo.[User] SET DisplayName=TRIM(@DisplayName) WHERE UserId=@UserId;
 EXEC dbo.sp_AdminAssertRecovery;
 INSERT dbo.AuditLog(Action,EntityType,EntityId,ActorUserId,Outcome,OccurredAtUtc) VALUES(N''Admin.UpdateUser'',N''User'',CONVERT(nvarchar(64),@UserId),CONVERT(nvarchar(64),@ActorUserId),N''Success'',SYSUTCDATETIME());
 COMMIT;
 END TRY
 BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
 END CATCH;
END;');
EXEC(N'
CREATE OR ALTER PROCEDURE dbo.sp_AdminSetUserStatus @ActorUserId uniqueidentifier, @UserId uniqueidentifier, @IsActive bit AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 IF @@TRANCOUNT<>0 THROW 51100, ''Call outside an existing transaction.'', 1;
 BEGIN TRY
 BEGIN TRAN;
 EXEC dbo.sp_AdminGuard @ActorUserId, N''users.status.manage'', @TargetUserId=@UserId;
 
 IF NOT EXISTS (SELECT 1 FROM dbo.[User] WHERE UserId=@UserId) THROW 51105, ''User not found.'', 1; IF @UserId=@ActorUserId THROW 51102, ''Cannot change own status.'', 1; UPDATE dbo.[User] SET IsActive=@IsActive WHERE UserId=@UserId;
 EXEC dbo.sp_AdminAssertRecovery;
 INSERT dbo.AuditLog(Action,EntityType,EntityId,ActorUserId,Outcome,OccurredAtUtc) VALUES(N''Admin.SetUserStatus'',N''User'',CONVERT(nvarchar(64),@UserId),CONVERT(nvarchar(64),@ActorUserId),N''Success'',SYSUTCDATETIME());
 COMMIT;
 END TRY
 BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
 END CATCH;
END;');
EXEC(N'
CREATE OR ALTER PROCEDURE dbo.sp_AdminResetPassword @ActorUserId uniqueidentifier, @UserId uniqueidentifier, @PasswordHash nvarchar(200), @PasswordSalt nvarchar(200) AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 IF @@TRANCOUNT<>0 THROW 51100, ''Call outside an existing transaction.'', 1;
 BEGIN TRY
 BEGIN TRAN;
 EXEC dbo.sp_AdminGuard @ActorUserId, N''users.password.reset'', @TargetUserId=@UserId;
 
 IF NOT EXISTS (SELECT 1 FROM dbo.[User] WHERE UserId=@UserId) THROW 51105, ''User not found.'', 1;IF NULLIF(LTRIM(RTRIM(@PasswordHash)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1;IF NULLIF(LTRIM(RTRIM(@PasswordSalt)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1; UPDATE dbo.[User] SET PasswordHash=@PasswordHash,PasswordSalt=@PasswordSalt,FailedLoginCount=0,LockoutEndUtc=NULL WHERE UserId=@UserId; UPDATE dbo.OtpChallenge SET ConsumedAtUtc=SYSUTCDATETIME() WHERE UserId=@UserId AND ConsumedAtUtc IS NULL;
 EXEC dbo.sp_AdminAssertRecovery;
 INSERT dbo.AuditLog(Action,EntityType,EntityId,ActorUserId,Outcome,OccurredAtUtc) VALUES(N''Admin.ResetPassword'',N''User'',CONVERT(nvarchar(64),@UserId),CONVERT(nvarchar(64),@ActorUserId),N''Success'',SYSUTCDATETIME());
 COMMIT;
 END TRY
 BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
 END CATCH;
END;');
EXEC(N'
CREATE OR ALTER PROCEDURE dbo.sp_AdminCreateRole @ActorUserId uniqueidentifier, @RoleName nvarchar(50) AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 IF @@TRANCOUNT<>0 THROW 51100, ''Call outside an existing transaction.'', 1;
 BEGIN TRY
 BEGIN TRAN;
 EXEC dbo.sp_AdminGuard @ActorUserId, N''roles.create'';
 
 IF NULLIF(LTRIM(RTRIM(@RoleName)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1; INSERT dbo.Role(RoleName) VALUES(TRIM(@RoleName));
 EXEC dbo.sp_AdminAssertRecovery;
 INSERT dbo.AuditLog(Action,EntityType,EntityId,ActorUserId,Outcome,OccurredAtUtc) VALUES(N''Admin.CreateRole'',N''Role'',CONVERT(nvarchar(64),@RoleName),CONVERT(nvarchar(64),@ActorUserId),N''Success'',SYSUTCDATETIME());
 COMMIT;
 END TRY
 BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
 END CATCH;
END;');
EXEC(N'
CREATE OR ALTER PROCEDURE dbo.sp_AdminSetUserRole @ActorUserId uniqueidentifier, @UserId uniqueidentifier, @RoleName nvarchar(50), @Grant bit AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 IF @@TRANCOUNT<>0 THROW 51100, ''Call outside an existing transaction.'', 1;
 BEGIN TRY
 BEGIN TRAN;
 EXEC dbo.sp_AdminGuard @ActorUserId, N''users.roles.manage'', @TargetUserId=@UserId, @TargetRole=@RoleName;
 
 IF NOT EXISTS (SELECT 1 FROM dbo.[User] WHERE UserId=@UserId) THROW 51105, ''User not found.'', 1; IF @UserId=@ActorUserId THROW 51102, ''Cannot change own roles.'', 1; IF NOT EXISTS(SELECT 1 FROM dbo.Role WHERE RoleName=@RoleName) THROW 51105, ''Role not found.'', 1; IF @Grant=1 BEGIN IF NOT EXISTS(SELECT 1 FROM dbo.UserRole WHERE UserId=@UserId AND RoleName=@RoleName) INSERT dbo.UserRole VALUES(@UserId,@RoleName); END ELSE DELETE dbo.UserRole WHERE UserId=@UserId AND RoleName=@RoleName;
 EXEC dbo.sp_AdminAssertRecovery;
 INSERT dbo.AuditLog(Action,EntityType,EntityId,ActorUserId,Outcome,OccurredAtUtc) VALUES(N''Admin.SetUserRole'',N''User'',CONVERT(nvarchar(64),@UserId),CONVERT(nvarchar(64),@ActorUserId),N''Success'',SYSUTCDATETIME());
 COMMIT;
 END TRY
 BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
 END CATCH;
END;');
EXEC(N'
CREATE OR ALTER PROCEDURE dbo.sp_AdminSetRolePermission @ActorUserId uniqueidentifier, @RoleName nvarchar(50), @PermissionCode nvarchar(100), @Grant bit AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 IF @@TRANCOUNT<>0 THROW 51100, ''Call outside an existing transaction.'', 1;
 BEGIN TRY
 BEGIN TRAN;
 EXEC dbo.sp_AdminGuard @ActorUserId, N''roles.permissions.manage'', @TargetRole=@RoleName;
 
 IF @RoleName=N''Super Admin'' OR EXISTS(SELECT 1 FROM dbo.UserRole WHERE UserId=@ActorUserId AND RoleName=@RoleName) THROW 51102, ''Protected or own role.'', 1; IF NOT EXISTS(SELECT 1 FROM dbo.Role WHERE RoleName=@RoleName) OR NOT EXISTS(SELECT 1 FROM dbo.Permission WHERE PermissionCode=@PermissionCode) THROW 51105, ''Role or permission not found.'', 1; EXEC dbo.sp_AdminGuard @ActorUserId,@PermissionCode; IF @Grant=1 BEGIN IF NOT EXISTS(SELECT 1 FROM dbo.RolePermission WHERE RoleName=@RoleName AND PermissionCode=@PermissionCode) INSERT dbo.RolePermission VALUES(@RoleName,@PermissionCode); END ELSE DELETE dbo.RolePermission WHERE RoleName=@RoleName AND PermissionCode=@PermissionCode;
 EXEC dbo.sp_AdminAssertRecovery;
 INSERT dbo.AuditLog(Action,EntityType,EntityId,ActorUserId,Outcome,OccurredAtUtc) VALUES(N''Admin.SetRolePermission'',N''Role'',CONVERT(nvarchar(64),@RoleName),CONVERT(nvarchar(64),@ActorUserId),N''Success'',SYSUTCDATETIME());
 COMMIT;
 END TRY
 BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
 END CATCH;
END;');
EXEC(N'
CREATE OR ALTER PROCEDURE dbo.sp_AdminCreateDepartment @ActorUserId uniqueidentifier, @Name nvarchar(100) AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 IF @@TRANCOUNT<>0 THROW 51100, ''Call outside an existing transaction.'', 1;
 BEGIN TRY
 BEGIN TRAN;
 EXEC dbo.sp_AdminGuard @ActorUserId, N''departments.manage'';
 
 IF NULLIF(LTRIM(RTRIM(@Name)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1; INSERT dbo.Department(Name) VALUES(TRIM(@Name)); DECLARE @Id int=CONVERT(int,SCOPE_IDENTITY());
 EXEC dbo.sp_AdminAssertRecovery;
 INSERT dbo.AuditLog(Action,EntityType,EntityId,ActorUserId,Outcome,OccurredAtUtc) VALUES(N''Admin.CreateDepartment'',N''Department'',CONVERT(nvarchar(64),@Id),CONVERT(nvarchar(64),@ActorUserId),N''Success'',SYSUTCDATETIME());
 COMMIT;
 END TRY
 BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
 END CATCH;
END;');
EXEC(N'
CREATE OR ALTER PROCEDURE dbo.sp_AdminUpdateDepartment @ActorUserId uniqueidentifier, @DepartmentId int, @Name nvarchar(100), @IsActive bit AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 IF @@TRANCOUNT<>0 THROW 51100, ''Call outside an existing transaction.'', 1;
 BEGIN TRY
 BEGIN TRAN;
 EXEC dbo.sp_AdminGuard @ActorUserId, N''departments.manage'';
 
 IF NULLIF(LTRIM(RTRIM(@Name)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1; IF @IsActive=0 AND EXISTS(SELECT 1 FROM dbo.Staff WHERE DepartmentId=@DepartmentId AND IsActive=1) THROW 51106, ''Department has active staff.'', 1; UPDATE dbo.Department SET Name=TRIM(@Name),IsActive=@IsActive WHERE DepartmentId=@DepartmentId; IF @@ROWCOUNT=0 THROW 51105, ''Department not found.'', 1;
 EXEC dbo.sp_AdminAssertRecovery;
 INSERT dbo.AuditLog(Action,EntityType,EntityId,ActorUserId,Outcome,OccurredAtUtc) VALUES(N''Admin.UpdateDepartment'',N''Department'',CONVERT(nvarchar(64),@DepartmentId),CONVERT(nvarchar(64),@ActorUserId),N''Success'',SYSUTCDATETIME());
 COMMIT;
 END TRY
 BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
 END CATCH;
END;');
EXEC(N'
CREATE OR ALTER PROCEDURE dbo.sp_AdminCreateStaff @ActorUserId uniqueidentifier, @StaffId uniqueidentifier, @StaffNumber nvarchar(50), @FullName nvarchar(200), @DepartmentId int, @JobTitle nvarchar(100), @UserId uniqueidentifier=NULL AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 IF @@TRANCOUNT<>0 THROW 51100, ''Call outside an existing transaction.'', 1;
 BEGIN TRY
 BEGIN TRAN;
 EXEC dbo.sp_AdminGuard @ActorUserId, N''staff.create'';
 
 IF NULLIF(LTRIM(RTRIM(@StaffNumber)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1;IF NULLIF(LTRIM(RTRIM(@FullName)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1;IF NULLIF(LTRIM(RTRIM(@JobTitle)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1; IF NOT EXISTS(SELECT 1 FROM dbo.Department WHERE DepartmentId=@DepartmentId AND IsActive=1) THROW 51105, ''Active department required.'', 1; INSERT dbo.Staff(StaffId,StaffNumber,FullName,DepartmentId,JobTitle,UserId) VALUES(@StaffId,TRIM(@StaffNumber),TRIM(@FullName),@DepartmentId,TRIM(@JobTitle),@UserId);
 EXEC dbo.sp_AdminAssertRecovery;
 INSERT dbo.AuditLog(Action,EntityType,EntityId,ActorUserId,Outcome,OccurredAtUtc) VALUES(N''Admin.CreateStaff'',N''Staff'',CONVERT(nvarchar(64),@StaffId),CONVERT(nvarchar(64),@ActorUserId),N''Success'',SYSUTCDATETIME());
 COMMIT;
 END TRY
 BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
 END CATCH;
END;');
EXEC(N'
CREATE OR ALTER PROCEDURE dbo.sp_AdminUpdateStaff @ActorUserId uniqueidentifier, @StaffId uniqueidentifier, @StaffNumber nvarchar(50), @FullName nvarchar(200), @DepartmentId int, @JobTitle nvarchar(100), @UserId uniqueidentifier=NULL AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 IF @@TRANCOUNT<>0 THROW 51100, ''Call outside an existing transaction.'', 1;
 BEGIN TRY
 BEGIN TRAN;
 EXEC dbo.sp_AdminGuard @ActorUserId, N''staff.update'';
 
 IF NULLIF(LTRIM(RTRIM(@StaffNumber)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1;IF NULLIF(LTRIM(RTRIM(@FullName)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1;IF NULLIF(LTRIM(RTRIM(@JobTitle)),N'''') IS NULL THROW 51104, ''Required value missing.'', 1; IF NOT EXISTS(SELECT 1 FROM dbo.Department WHERE DepartmentId=@DepartmentId AND IsActive=1) THROW 51105, ''Active department required.'', 1; UPDATE dbo.Staff SET StaffNumber=TRIM(@StaffNumber),FullName=TRIM(@FullName),DepartmentId=@DepartmentId,JobTitle=TRIM(@JobTitle),UserId=@UserId WHERE StaffId=@StaffId; IF @@ROWCOUNT=0 THROW 51105, ''Staff not found.'', 1;
 EXEC dbo.sp_AdminAssertRecovery;
 INSERT dbo.AuditLog(Action,EntityType,EntityId,ActorUserId,Outcome,OccurredAtUtc) VALUES(N''Admin.UpdateStaff'',N''Staff'',CONVERT(nvarchar(64),@StaffId),CONVERT(nvarchar(64),@ActorUserId),N''Success'',SYSUTCDATETIME());
 COMMIT;
 END TRY
 BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
 END CATCH;
END;');
EXEC(N'
CREATE OR ALTER PROCEDURE dbo.sp_AdminSetStaffStatus @ActorUserId uniqueidentifier, @StaffId uniqueidentifier, @IsActive bit AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 IF @@TRANCOUNT<>0 THROW 51100, ''Call outside an existing transaction.'', 1;
 BEGIN TRY
 BEGIN TRAN;
 EXEC dbo.sp_AdminGuard @ActorUserId, N''staff.status.manage'';
 
 IF @IsActive=1 AND NOT EXISTS(SELECT 1 FROM dbo.Staff s JOIN dbo.Department d ON d.DepartmentId=s.DepartmentId WHERE s.StaffId=@StaffId AND d.IsActive=1) THROW 51106, ''Active department required.'', 1; UPDATE dbo.Staff SET IsActive=@IsActive WHERE StaffId=@StaffId; IF @@ROWCOUNT=0 THROW 51105, ''Staff not found.'', 1;
 EXEC dbo.sp_AdminAssertRecovery;
 INSERT dbo.AuditLog(Action,EntityType,EntityId,ActorUserId,Outcome,OccurredAtUtc) VALUES(N''Admin.SetStaffStatus'',N''Staff'',CONVERT(nvarchar(64),@StaffId),CONVERT(nvarchar(64),@ActorUserId),N''Success'',SYSUTCDATETIME());
 COMMIT;
 END TRY
 BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
 END CATCH;
END;');
IF NOT EXISTS(SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName=N'095_admin_operations') INSERT dbo.SchemaMigration(MigrationName) VALUES(N'095_admin_operations');
COMMIT;
END TRY
BEGIN CATCH
IF XACT_STATE()<>0 ROLLBACK;
THROW;
END CATCH;
