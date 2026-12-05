using System.Data.Common;
using System.Security.Cryptography;
using System.Text;
using SmartCare.Application.Interfaces.Infrastructure;
using SmartCare.Application.Interfaces.Security;
using SmartCare.Domain.Constants;
using SmartCare.Infrastructure.Data;

namespace SmartCare.Infrastructure.Security;

public sealed class AuthService : IAuthService
{
    public const string DemoPassword = "Demo@12345";
    private const int MaxFailedLogins = 5;
    private static readonly TimeSpan LockoutFor = TimeSpan.FromMinutes(15);

    private readonly ISqlExecutor _sql;
    private readonly IPasswordHasher _hasher;

    public AuthService(ISqlExecutor sql, IPasswordHasher hasher)
    {
        _sql = sql;
        _hasher = hasher;
    }

    public async Task<LoginResult> LoginAsync(string userName, string password, CancellationToken cancellationToken = default)
    {
        var user = await FindByUserNameAsync(userName, cancellationToken);
        if (user is null || !user.IsActive)
            return LoginResult.Fail("Invalid username or password.");

        if (user.LockoutEndUtc is { } until && until > DateTimeOffset.UtcNow)
            return LoginResult.Locked();

        if (!_hasher.Verify(password, user.PasswordHash, user.PasswordSalt))
        {
            var fails = user.FailedLoginCount + 1;
            DateTimeOffset? lockout = fails >= MaxFailedLogins
                ? DateTimeOffset.UtcNow.Add(LockoutFor)
                : null;

            await _sql.ExecuteNonQueryAsync(
                "dbo.sp_UpdateLoginFailure",
                new Dictionary<string, object?>
                {
                    ["UserId"] = user.UserId,
                    ["FailedLoginCount"] = fails,
                    ["LockoutEndUtc"] = lockout
                },
                cancellationToken);

            return fails >= MaxFailedLogins
                ? LoginResult.Locked()
                : LoginResult.Fail("Invalid username or password.");
        }

        await _sql.ExecuteNonQueryAsync(
            "dbo.sp_ResetLoginFailure",
            new Dictionary<string, object?> { ["UserId"] = user.UserId },
            cancellationToken);

        user.FailedLoginCount = 0;
        user.LockoutEndUtc = null;
        return LoginResult.Success(user);
    }

    public async Task<AuthUser?> FindByUserNameAsync(string userName, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(userName))
            return null;

        var rows = await _sql.QueryAsync(
            "dbo.sp_GetUserByUserName",
            MapUser,
            new Dictionary<string, object?> { ["UserName"] = userName.Trim() },
            cancellationToken);

        var user = rows.Count == 0 ? null : rows[0];
        if (user is null)
            return null;

        var roles = await _sql.QueryAsync(
            "dbo.sp_GetUserRoles",
            r => r.Get<string>("RoleName"),
            new Dictionary<string, object?> { ["UserId"] = user.UserId },
            cancellationToken);

        user.Roles = roles;

        var permissions = await _sql.QueryAsync(
            "dbo.sp_GetUserPermissions",
            r => r.Get<string>("PermissionCode"),
            new Dictionary<string, object?> { ["UserId"] = user.UserId },
            cancellationToken);
        user.Permissions = permissions;

        return user;
    }

    public async Task EnsureDemoUsersAsync(CancellationToken cancellationToken = default)
    {
        var count = await _sql.ExecuteScalarAsync<int>("dbo.sp_CountUsers", cancellationToken: cancellationToken);
        if (count > 0)
            return;

        var demos = new (string UserName, string DisplayName, string Role)[]
        {
            ("superadmin", "Super Admin", AppRoles.SuperAdmin),
            ("admin", "Hospital Admin", AppRoles.HospitalAdmin),
            ("receptionist", "Receptionist", AppRoles.Receptionist),
            ("doctor", "Doctor", AppRoles.Doctor),
            ("nurse", "Nurse", AppRoles.Nurse),
            ("lab", "Lab Technician", AppRoles.LabTechnician),
            ("pharmacist", "Pharmacist", AppRoles.Pharmacist),
            ("billing", "Billing Staff", AppRoles.BillingStaff),
            ("patient", "Demo Patient", AppRoles.Patient)
        };

        foreach (var (userName, displayName, role) in demos)
        {
            var (hash, salt) = _hasher.Hash(DemoPassword);
            var userId = Guid.NewGuid();

            await _sql.ExecuteNonQueryAsync(
                "dbo.sp_InsertUser",
                new Dictionary<string, object?>
                {
                    ["UserId"] = userId,
                    ["UserName"] = userName,
                    ["DisplayName"] = displayName,
                    ["PasswordHash"] = hash,
                    ["PasswordSalt"] = salt
                },
                cancellationToken);

            await _sql.ExecuteNonQueryAsync(
                "dbo.sp_InsertUserRole",
                new Dictionary<string, object?>
                {
                    ["UserId"] = userId,
                    ["RoleName"] = role
                },
                cancellationToken);
        }
    }

    private static AuthUser MapUser(DbDataReader record) => new()
    {
        UserId = record.Get<Guid>("UserId"),
        UserName = record.Get<string>("UserName"),
        DisplayName = record.Get<string>("DisplayName"),
        IsActive = record.Get<bool>("IsActive"),
        // SessionVersion was added after the initial user procedure/schema.
        // Keep login compatible with older procedures; new procedures still
        // provide the value and it is used for token invalidation.
        SessionVersion = record.HasColumn("SessionVersion") &&
                         !record.IsDBNull(record.GetOrdinal("SessionVersion"))
            ? record.Get<long>("SessionVersion")
            : 0,
        FailedLoginCount = record.Get<int>("FailedLoginCount"),
        LockoutEndUtc = ReadNullableTime(record, "LockoutEndUtc"),
        PasswordHash = record.Get<string>("PasswordHash"),
        PasswordSalt = record.Get<string>("PasswordSalt")
    };

    private static DateTimeOffset? ReadNullableTime(DbDataReader record, string column)
    {
        var ordinal = record.GetOrdinal(column);
        if (record.IsDBNull(ordinal))
            return null;

        return record.GetValue(ordinal) switch
        {
            DateTimeOffset dto => dto,
            DateTime dt => new DateTimeOffset(DateTime.SpecifyKind(dt, DateTimeKind.Utc)),
            _ => null
        };
    }

    public async Task<(string RefreshToken, DateTimeOffset ExpiresAtUtc)> CreateRefreshTokenAsync(
        Guid userId,
        int ttlDays,
        CancellationToken cancellationToken = default)
    {
        var tokenId = Guid.NewGuid();
        var rawToken = GenerateRawToken();
        var hash = HashToken(rawToken);
        var expiresAt = DateTimeOffset.UtcNow.AddDays(ttlDays > 0 ? ttlDays : 7);

        await _sql.ExecuteNonQueryAsync(
            "dbo.sp_InsertRefreshToken",
            new Dictionary<string, object?>
            {
                ["RefreshTokenId"] = tokenId,
                ["UserId"] = userId,
                ["TokenHash"] = hash,
                ["ExpiresAtUtc"] = expiresAt
            },
            cancellationToken);

        return (rawToken, expiresAt);
    }

    public async Task<(bool Succeeded, AuthUser? User, string RefreshToken, DateTimeOffset RefreshExpiresAtUtc, string Error)> RotateRefreshTokenAsync(
        string refreshToken,
        int ttlDays,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
            return (false, null, string.Empty, default, "Refresh token is required.");

        var hash = HashToken(refreshToken.Trim());
        var rows = await _sql.QueryAsync(
            "dbo.sp_GetRefreshTokenByHash",
            r => new RefreshTokenRecord(
                r.Get<Guid>("RefreshTokenId"),
                r.Get<Guid>("UserId"),
                r.Get<DateTimeOffset>("ExpiresAtUtc"),
                ReadNullableTime(r, "RevokedAtUtc"),
                r.Get<string>("UserName"),
                r.Get<bool>("IsActive")),
            new Dictionary<string, object?> { ["TokenHash"] = hash },
            cancellationToken);

        if (rows.Count == 0)
            return (false, null, string.Empty, default, "Invalid refresh token.");

        var existing = rows[0];

        // Reuse detection: if a previously revoked token is presented again, revoke all user tokens.
        if (existing.RevokedAtUtc is not null)
        {
            await _sql.ExecuteNonQueryAsync(
                "dbo.sp_RevokeAllUserRefreshTokens",
                new Dictionary<string, object?> { ["UserId"] = existing.UserId },
                cancellationToken);
            return (false, null, string.Empty, default, "Refresh token has been revoked.");
        }

        if (existing.ExpiresAtUtc <= DateTimeOffset.UtcNow)
            return (false, null, string.Empty, default, "Refresh token has expired.");

        if (!existing.IsActive)
            return (false, null, string.Empty, default, "Account is inactive.");

        var user = await FindByUserNameAsync(existing.UserName, cancellationToken);
        if (user is null || !user.IsActive)
            return (false, null, string.Empty, default, "Account is unavailable.");

        var newTokenId = Guid.NewGuid();
        var newRawToken = GenerateRawToken();
        var newHash = HashToken(newRawToken);
        var newExpires = DateTimeOffset.UtcNow.AddDays(ttlDays > 0 ? ttlDays : 7);

        await _sql.ExecuteNonQueryAsync(
            "dbo.sp_InsertRefreshToken",
            new Dictionary<string, object?>
            {
                ["RefreshTokenId"] = newTokenId,
                ["UserId"] = existing.UserId,
                ["TokenHash"] = newHash,
                ["ExpiresAtUtc"] = newExpires
            },
            cancellationToken);

        await _sql.ExecuteNonQueryAsync(
            "dbo.sp_RevokeRefreshToken",
            new Dictionary<string, object?>
            {
                ["RefreshTokenId"] = existing.RefreshTokenId,
                ["ReplacedByTokenId"] = newTokenId
            },
            cancellationToken);

        return (true, user, newRawToken, newExpires, string.Empty);
    }

    public async Task RevokeRefreshTokenAsync(
        string? refreshToken,
        Guid? userId = null,
        CancellationToken cancellationToken = default)
    {
        if (!string.IsNullOrWhiteSpace(refreshToken))
        {
            var hash = HashToken(refreshToken.Trim());
            var rows = await _sql.QueryAsync(
                "dbo.sp_GetRefreshTokenByHash",
                r => r.Get<Guid>("RefreshTokenId"),
                new Dictionary<string, object?> { ["TokenHash"] = hash },
                cancellationToken);

            if (rows.Count > 0)
            {
                await _sql.ExecuteNonQueryAsync(
                    "dbo.sp_RevokeRefreshToken",
                    new Dictionary<string, object?>
                    {
                        ["RefreshTokenId"] = rows[0],
                        ["ReplacedByTokenId"] = null
                    },
                    cancellationToken);
                return;
            }
        }

        if (userId is { } uid && uid != Guid.Empty)
        {
            await _sql.ExecuteNonQueryAsync(
                "dbo.sp_RevokeAllUserRefreshTokens",
                new Dictionary<string, object?> { ["UserId"] = uid },
                cancellationToken);
        }
    }

    private static string GenerateRawToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(64);
        return Convert.ToBase64String(bytes)
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }

    private static string HashToken(string rawToken)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        return Convert.ToHexString(bytes);
    }

    private sealed record RefreshTokenRecord(
        Guid RefreshTokenId,
        Guid UserId,
        DateTimeOffset ExpiresAtUtc,
        DateTimeOffset? RevokedAtUtc,
        string UserName,
        bool IsActive);
}
