-- Apply after 095; existing tokens without session_version are rejected.
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRY
 BEGIN TRAN;
 IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName=N'095_admin_operations')
  THROW 51200, 'Apply migration 095 first.', 1;
 IF COL_LENGTH('dbo.User', 'SessionVersion') IS NULL
  ALTER TABLE dbo.[User] ADD SessionVersion bigint NOT NULL CONSTRAINT DF_User_SessionVersion DEFAULT (1);
 EXEC(N'CREATE OR ALTER PROCEDURE dbo.sp_GetUserByUserName @UserName nvarchar(100) AS
 BEGIN
  SET NOCOUNT ON;
  SELECT UserId, UserName, DisplayName, PasswordHash, PasswordSalt, IsActive, FailedLoginCount, LockoutEndUtc, SessionVersion
  FROM dbo.[User] WHERE UserName=@UserName;
 END;');
 EXEC(N'CREATE OR ALTER TRIGGER dbo.tr_User_SessionVersion ON dbo.[User] AFTER UPDATE AS
 BEGIN
  SET NOCOUNT ON;
  IF NOT (UPDATE(IsActive) OR UPDATE(PasswordHash) OR UPDATE(PasswordSalt)) RETURN;
  UPDATE u SET SessionVersion=u.SessionVersion+1
  FROM dbo.[User] u JOIN inserted i ON i.UserId=u.UserId JOIN deleted d ON d.UserId=i.UserId
  WHERE i.IsActive<>d.IsActive OR i.PasswordHash<>d.PasswordHash OR i.PasswordSalt<>d.PasswordSalt;
  UPDATE o SET ConsumedAtUtc=SYSUTCDATETIME()
  FROM dbo.OtpChallenge o JOIN inserted i ON i.UserId=o.UserId JOIN deleted d ON d.UserId=i.UserId
  WHERE o.ConsumedAtUtc IS NULL AND (i.IsActive<>d.IsActive OR i.PasswordHash<>d.PasswordHash OR i.PasswordSalt<>d.PasswordSalt);
 END;');
 IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName=N'100_session_version')
  INSERT dbo.SchemaMigration(MigrationName) VALUES(N'100_session_version');
 COMMIT;
END TRY
BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
END CATCH;
