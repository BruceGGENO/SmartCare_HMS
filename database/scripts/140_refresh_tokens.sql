-- SmartCare HMS
-- 140_refresh_tokens.sql
-- Refresh token table and stored procedures for short-lived access tokens + token rotation.

SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID(N'dbo.RefreshToken', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RefreshToken
    (
        RefreshTokenId    UNIQUEIDENTIFIER  NOT NULL
            CONSTRAINT PK_RefreshToken PRIMARY KEY,
        UserId            UNIQUEIDENTIFIER  NOT NULL,
        TokenHash         NVARCHAR(128)     NOT NULL,
        ExpiresAtUtc      DATETIMEOFFSET(7) NOT NULL,
        CreatedAtUtc      DATETIMEOFFSET(7) NOT NULL
            CONSTRAINT DF_RefreshToken_CreatedAtUtc DEFAULT (SYSDATETIMEOFFSET()),
        RevokedAtUtc      DATETIMEOFFSET(7) NULL,
        ReplacedByTokenId UNIQUEIDENTIFIER  NULL,
        CONSTRAINT FK_RefreshToken_User FOREIGN KEY (UserId) REFERENCES dbo.[User] (UserId)
    );

    CREATE UNIQUE INDEX UX_RefreshToken_TokenHash
        ON dbo.RefreshToken (TokenHash);

    CREATE INDEX IX_RefreshToken_UserId
        ON dbo.RefreshToken (UserId);
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_InsertRefreshToken
    @RefreshTokenId UNIQUEIDENTIFIER,
    @UserId         UNIQUEIDENTIFIER,
    @TokenHash      NVARCHAR(128),
    @ExpiresAtUtc   DATETIMEOFFSET(7)
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.RefreshToken (RefreshTokenId, UserId, TokenHash, ExpiresAtUtc)
    VALUES (@RefreshTokenId, @UserId, @TokenHash, @ExpiresAtUtc);
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetRefreshTokenByHash
    @TokenHash NVARCHAR(128)
AS
BEGIN
    SET NOCOUNT ON;

    SELECT TOP (1)
        rt.RefreshTokenId,
        rt.UserId,
        rt.TokenHash,
        rt.ExpiresAtUtc,
        rt.RevokedAtUtc,
        rt.ReplacedByTokenId,
        u.UserName,
        u.IsActive
    FROM dbo.RefreshToken rt
    INNER JOIN dbo.[User] u ON u.UserId = rt.UserId
    WHERE rt.TokenHash = @TokenHash;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_RevokeRefreshToken
    @RefreshTokenId    UNIQUEIDENTIFIER,
    @ReplacedByTokenId UNIQUEIDENTIFIER = NULL
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE dbo.RefreshToken
    SET RevokedAtUtc = SYSDATETIMEOFFSET(),
        ReplacedByTokenId = COALESCE(@ReplacedByTokenId, ReplacedByTokenId)
    WHERE RefreshTokenId = @RefreshTokenId
      AND RevokedAtUtc IS NULL;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_RevokeAllUserRefreshTokens
    @UserId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE dbo.RefreshToken
    SET RevokedAtUtc = SYSDATETIMEOFFSET()
    WHERE UserId = @UserId
      AND RevokedAtUtc IS NULL;
END
GO

IF OBJECT_ID(N'dbo.SchemaMigration', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName = N'140_refresh_tokens')
BEGIN
    INSERT INTO dbo.SchemaMigration (MigrationName) VALUES (N'140_refresh_tokens');
END
GO
