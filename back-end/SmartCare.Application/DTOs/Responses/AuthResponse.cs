namespace SmartCare.Application.DTOs.Responses;

public sealed class AuthResponse
{
    public string AccessToken { get; init; } = string.Empty;

    public string TokenType { get; init; } = "Bearer";

    public DateTimeOffset ExpiresAtUtc { get; init; }

    public string RefreshToken { get; init; } = string.Empty;

    public DateTimeOffset RefreshTokenExpiresAtUtc { get; init; }

    public bool MfaRequired { get; init; }

    public string? TotpSetupUri { get; init; }

    public string? TotpManualKey { get; init; }

    public string Message { get; init; } = string.Empty;

    public UserSummaryResponse User { get; init; } = new();
}
