/*
	SmartCare HMS - TOTP persistence
	Apply this script to the database configured by ConnectionStrings:DefaultConnection.
*/

IF OBJECT_ID(N'dbo.UserTotp', N'U') IS NULL
BEGIN
	CREATE TABLE dbo.UserTotp
	(
		UserId UNIQUEIDENTIFIER NOT NULL
			CONSTRAINT PK_UserTotp PRIMARY KEY,
		EncryptedSecret NVARCHAR(512) NOT NULL,
		IsConfirmed BIT NOT NULL
			CONSTRAINT DF_UserTotp_IsConfirmed DEFAULT (0),
		CreatedAtUtc DATETIME2(7) NOT NULL
			CONSTRAINT DF_UserTotp_CreatedAtUtc DEFAULT (SYSUTCDATETIME()),
		UpdatedAtUtc DATETIME2(7) NOT NULL
			CONSTRAINT DF_UserTotp_UpdatedAtUtc DEFAULT (SYSUTCDATETIME())
	);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetUserTotp
	@UserId UNIQUEIDENTIFIER
AS
BEGIN
	SET NOCOUNT ON;

	SELECT
		EncryptedSecret,
		IsConfirmed
	FROM dbo.UserTotp
	WHERE UserId = @UserId;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_UpsertUserTotp
	@UserId UNIQUEIDENTIFIER,
	@EncryptedSecret NVARCHAR(512),
	@IsConfirmed BIT
AS
BEGIN
	SET NOCOUNT ON;
	SET XACT_ABORT ON;

	IF @UserId IS NULL
		THROW 51104, 'UserId is required.', 1;

	IF @EncryptedSecret IS NULL OR LEN(@EncryptedSecret) = 0
		THROW 51104, 'EncryptedSecret is required.', 1;

	BEGIN TRANSACTION;

	UPDATE dbo.UserTotp WITH (UPDLOCK, SERIALIZABLE)
	SET EncryptedSecret = @EncryptedSecret,
		IsConfirmed = @IsConfirmed,
		UpdatedAtUtc = SYSUTCDATETIME()
	WHERE UserId = @UserId;

	IF @@ROWCOUNT = 0
	BEGIN
		INSERT INTO dbo.UserTotp
			(UserId, EncryptedSecret, IsConfirmed)
		VALUES
			(@UserId, @EncryptedSecret, @IsConfirmed);
	END;

	COMMIT TRANSACTION;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_ConfirmUserTotp
	@UserId UNIQUEIDENTIFIER
AS
BEGIN
	SET NOCOUNT ON;

	UPDATE dbo.UserTotp
	SET IsConfirmed = 1,
		UpdatedAtUtc = SYSUTCDATETIME()
	WHERE UserId = @UserId;
END;
GO
