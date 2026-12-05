namespace SmartCare.Application.Interfaces.Security;

public interface IAuthService
{
    Task<LoginResult> LoginAsync(string userName, string password, CancellationToken cancellationToken = default);

    Task<AuthUser?> FindByUserNameAsync(string userName, CancellationToken cancellationToken = default);

    Task EnsureDemoUsersAsync(CancellationToken cancellationToken = default);

    Task<(string RefreshToken, DateTimeOffset ExpiresAtUtc)> CreateRefreshTokenAsync(
        Guid userId,
        int ttlDays,
        CancellationToken cancellationToken = default);

    Task<(bool Succeeded, AuthUser? User, string RefreshToken, DateTimeOffset RefreshExpiresAtUtc, string Error)> RotateRefreshTokenAsync(
        string refreshToken,
        int ttlDays,
        CancellationToken cancellationToken = default);

    Task RevokeRefreshTokenAsync(
        string? refreshToken,
        Guid? userId = null,
        CancellationToken cancellationToken = default);
}
