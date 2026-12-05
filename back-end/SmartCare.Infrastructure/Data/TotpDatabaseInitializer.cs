using Microsoft.Data.SqlClient;

namespace SmartCare.Infrastructure.Data;

public static class TotpDatabaseInitializer
{
    public static async Task EnsureAsync(string connectionString, CancellationToken cancellationToken = default)
    {
        await using var connection = new SqlConnection(connectionString);
        await connection.OpenAsync(cancellationToken);

        await ExecuteAsync(connection, """
            IF OBJECT_ID(N'dbo.UserTotp', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.UserTotp
                (
                    UserId UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_UserTotp PRIMARY KEY,
                    EncryptedSecret NVARCHAR(512) NOT NULL,
                    IsConfirmed BIT NOT NULL CONSTRAINT DF_UserTotp_IsConfirmed DEFAULT (0),
                    CreatedAtUtc DATETIME2(7) NOT NULL CONSTRAINT DF_UserTotp_CreatedAtUtc DEFAULT (SYSUTCDATETIME()),
                    UpdatedAtUtc DATETIME2(7) NOT NULL CONSTRAINT DF_UserTotp_UpdatedAtUtc DEFAULT (SYSUTCDATETIME())
                );
            END
            IF COL_LENGTH(N'dbo.UserTotp', N'UpdatedAtUtc') IS NULL
            BEGIN
                ALTER TABLE dbo.UserTotp
                    ADD UpdatedAtUtc DATETIME2(7) NOT NULL CONSTRAINT DF_UserTotp_UpdatedAtUtc DEFAULT (SYSUTCDATETIME());
            END
            """, cancellationToken);

        await ExecuteAsync(connection, """
            CREATE OR ALTER PROCEDURE dbo.sp_GetUserTotp
                @UserId UNIQUEIDENTIFIER
            AS
            BEGIN
                SET NOCOUNT ON;
                SELECT EncryptedSecret, IsConfirmed
                FROM dbo.UserTotp
                WHERE UserId = @UserId;
            END
            """, cancellationToken);

        await ExecuteAsync(connection, """
            CREATE OR ALTER PROCEDURE dbo.sp_UpsertUserTotp
                @UserId UNIQUEIDENTIFIER,
                @EncryptedSecret NVARCHAR(512),
                @IsConfirmed BIT
            AS
            BEGIN
                SET NOCOUNT ON;
                SET XACT_ABORT ON;

                IF @UserId IS NULL OR @EncryptedSecret IS NULL OR LEN(@EncryptedSecret) = 0
                    THROW 51104, 'Valid TOTP values are required.', 1;

                BEGIN TRANSACTION;

                UPDATE dbo.UserTotp WITH (UPDLOCK, SERIALIZABLE)
                SET EncryptedSecret = @EncryptedSecret,
                    IsConfirmed = @IsConfirmed,
                    UpdatedAtUtc = SYSUTCDATETIME()
                WHERE UserId = @UserId;

                IF @@ROWCOUNT = 0
                    INSERT INTO dbo.UserTotp (UserId, EncryptedSecret, IsConfirmed)
                    VALUES (@UserId, @EncryptedSecret, @IsConfirmed);

                COMMIT TRANSACTION;
            END
            """, cancellationToken);

        await ExecuteAsync(connection, """
            CREATE OR ALTER PROCEDURE dbo.sp_ConfirmUserTotp
                @UserId UNIQUEIDENTIFIER
            AS
            BEGIN
                SET NOCOUNT ON;
                UPDATE dbo.UserTotp
                SET IsConfirmed = 1,
                    UpdatedAtUtc = SYSUTCDATETIME()
                WHERE UserId = @UserId;
            END
            """, cancellationToken);
    }

    private static async Task ExecuteAsync(
        SqlConnection connection,
        string sql,
        CancellationToken cancellationToken)
    {
        await using var command = connection.CreateCommand();
        command.CommandText = sql;
        command.CommandTimeout = 30;
        await command.ExecuteNonQueryAsync(cancellationToken);
    }
}
