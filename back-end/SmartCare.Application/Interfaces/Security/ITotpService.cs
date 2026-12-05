namespace SmartCare.Application.Interfaces.Security;

public sealed record TotpSetupInfo(string ManualKey, string OtpAuthUri);

public interface ITotpService
{
    /// <summary>
    /// Returns setup details if the user has not yet confirmed an Authenticator app;
    /// returns null if TOTP is already enrolled and confirmed.
    /// </summary>
    Task<TotpSetupInfo?> GetOrCreateSetupAsync(AuthUser user, CancellationToken cancellationToken = default);

    /// <summary>
    /// Verifies a 6-digit RFC 6238 TOTP code from Microsoft or Google Authenticator.
    /// Marks the enrollment as confirmed on first valid code.
    /// </summary>
    Task<LoginResult> VerifyLoginTotpAsync(string userName, string code, CancellationToken cancellationToken = default);
}
