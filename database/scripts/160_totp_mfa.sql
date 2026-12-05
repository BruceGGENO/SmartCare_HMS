IF OBJECT_ID(N'dbo.UserTotp', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserTotp
    (
        UserId          UNIQUEIDENTIFIER NOT NULL PRIMARY KEY
            CONSTRAINT FK_UserTotp_User FOREIGN KEY REFERENCES dbo.[User](UserId) ON DELETE CASCADE,
        EncryptedSecret NVARCHAR(500) NOT NULL,
        IsConfirmed     BIT NOT NULL CONSTRAINT DF_UserTotp_IsConfirmed DEFAULT (0),
        CreatedAtUtc    DATETIME2(0) NOT NULL CONSTRAINT DF_UserTotp_CreatedAtUtc DEFAULT (SYSUTCDATETIME())
    );
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetUserTotp
    @UserId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    SELECT UserId, EncryptedSecret, IsConfirmed, CreatedAtUtc
    FROM dbo.UserTotp
    WHERE UserId = @UserId;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_UpsertUserTotp
    @UserId          UNIQUEIDENTIFIER,
    @EncryptedSecret NVARCHAR(500),
    @IsConfirmed     BIT
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM dbo.UserTotp WHERE UserId = @UserId)
    BEGIN
        UPDATE dbo.UserTotp
        SET EncryptedSecret = @EncryptedSecret,
            IsConfirmed     = @IsConfirmed
        WHERE UserId = @UserId;
    END
    ELSE
    BEGIN
        INSERT INTO dbo.UserTotp (UserId, EncryptedSecret, IsConfirmed)
        VALUES (@UserId, @EncryptedSecret, @IsConfirmed);
    END
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_ConfirmUserTotp
    @UserId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.UserTotp
    SET IsConfirmed = 1
    WHERE UserId = @UserId;
END;
GO

IF OBJECT_ID(N'dbo.SchemaMigration', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName = N'160_totp_mfa')
BEGIN
    INSERT INTO dbo.SchemaMigration (MigrationName) VALUES (N'160_totp_mfa');
END;
GO
