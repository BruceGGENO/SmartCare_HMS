using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;
using SmartCare.Application.Interfaces.Infrastructure;
using SmartCare.Application.Interfaces.Security;
using SmartCare.Infrastructure.Configurations;
using SmartCare.Infrastructure.Data;

namespace SmartCare.Infrastructure.Security;

/// <summary>
/// RFC 6238 Time-Based One-Time Password (TOTP) implementation compatible with
/// Microsoft Authenticator and Google Authenticator (SHA-1, 6 digits, 30s period).
/// </summary>
public sealed class TotpService : ITotpService
{
    private const string Base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private const int StepSeconds = 30;
    private const int CodeDigits = 6;

    private readonly ISqlExecutor _sql;
    private readonly IAuthService _auth;
    private readonly byte[] _encryptionKey;

    public TotpService(ISqlExecutor sql, IAuthService auth, IOptions<JwtOptions> jwtOptions)
    {
        _sql = sql;
        _auth = auth;
        var rawKey = string.IsNullOrWhiteSpace(jwtOptions.Value.SigningKey)
            ? "SmartCare-Default-TOTP-Key"
            : jwtOptions.Value.SigningKey;
        _encryptionKey = SHA256.HashData(Encoding.UTF8.GetBytes(rawKey));
    }

    public async Task<TotpSetupInfo?> GetOrCreateSetupAsync(AuthUser user, CancellationToken cancellationToken = default)
    {
        var existing = await GetUserTotpRowAsync(user.UserId, cancellationToken);
        if (existing is { IsConfirmed: true })
        {
            return null;
        }

        string base32Secret;
        if (existing is not null)
        {
            base32Secret = DecryptSecret(existing.EncryptedSecret);
        }
        else
        {
            var rawSecret = RandomNumberGenerator.GetBytes(20);
            base32Secret = ToBase32(rawSecret);
            await _sql.ExecuteNonQueryAsync(
                "dbo.sp_UpsertUserTotp",
                new Dictionary<string, object?>
                {
                    ["UserId"] = user.UserId,
                    ["EncryptedSecret"] = EncryptSecret(base32Secret),
                    ["IsConfirmed"] = false
                },
                cancellationToken);
        }

        var accountLabel = Uri.EscapeDataString($"SmartCareHMS:{user.UserName}");
        var issuer = Uri.EscapeDataString("SmartCareHMS");
        var uri = $"otpauth://totp/{accountLabel}?secret={base32Secret}&issuer={issuer}&digits=6&period=30";

        return new TotpSetupInfo(base32Secret, uri);
    }

    public async Task<LoginResult> VerifyLoginTotpAsync(string userName, string code, CancellationToken cancellationToken = default)
    {
        var user = await _auth.FindByUserNameAsync(userName, cancellationToken);
        if (user is null || !user.IsActive)
        {
            return LoginResult.Fail("Invalid username or verification code.");
        }

        var row = await GetUserTotpRowAsync(user.UserId, cancellationToken);
        if (row is null)
        {
            return LoginResult.Fail("Authenticator is not configured for this account.");
        }

        var normalizedCode = (code ?? string.Empty).Replace(" ", string.Empty).Trim();
        if (normalizedCode.Length != CodeDigits || !normalizedCode.All(char.IsDigit))
        {
            return LoginResult.Fail("Enter the 6-digit code from your Authenticator app.");
        }

        var secretBytes = FromBase32(DecryptSecret(row.EncryptedSecret));
        var currentStep = DateTimeOffset.UtcNow.ToUnixTimeSeconds() / StepSeconds;

        // Allow +/- 1 time step (30s) for minor clock drift between server and phone.
        var valid = false;
        for (var offset = -1; offset <= 1; offset++)
        {
            var expected = ComputeTotp(secretBytes, currentStep + offset);
            if (CryptographicOperations.FixedTimeEquals(
                    Encoding.ASCII.GetBytes(expected),
                    Encoding.ASCII.GetBytes(normalizedCode)))
            {
                valid = true;
                break;
            }
        }

        if (!valid)
        {
            return LoginResult.Fail("Invalid or expired Authenticator code.");
        }

        if (!row.IsConfirmed)
        {
            await _sql.ExecuteNonQueryAsync(
                "dbo.sp_ConfirmUserTotp",
                new Dictionary<string, object?> { ["UserId"] = user.UserId },
                cancellationToken);
        }

        return LoginResult.Success(user);
    }

    private async Task<UserTotpRow?> GetUserTotpRowAsync(Guid userId, CancellationToken cancellationToken)
    {
        var rows = await _sql.QueryAsync(
            "dbo.sp_GetUserTotp",
            r => new UserTotpRow(r.Get<string>("EncryptedSecret"), r.Get<bool>("IsConfirmed")),
            new Dictionary<string, object?> { ["UserId"] = userId },
            cancellationToken);

        return rows.Count > 0 ? rows[0] : null;
    }

    private static string ComputeTotp(byte[] secret, long timeStep)
    {
        Span<byte> counter = stackalloc byte[8];
        BinaryPrimitives.WriteInt64BigEndian(counter, timeStep);

        Span<byte> hash = stackalloc byte[20];
        HMACSHA1.HashData(secret, counter, hash);

        var offset = hash[^1] & 0x0F;
        var binaryCode =
            ((hash[offset] & 0x7F) << 24) |
            (hash[offset + 1] << 16) |
            (hash[offset + 2] << 8) |
            hash[offset + 3];

        var otp = binaryCode % 1_000_000;
        return otp.ToString("D6");
    }

    private string EncryptSecret(string plaintext)
    {
        var plainBytes = Encoding.UTF8.GetBytes(plaintext);
        var nonce = RandomNumberGenerator.GetBytes(12);
        var cipher = new byte[plainBytes.Length];
        var tag = new byte[16];

        using var aes = new AesGcm(_encryptionKey, 16);
        aes.Encrypt(nonce, plainBytes, cipher, tag);

        return $"{Convert.ToBase64String(nonce)}.{Convert.ToBase64String(tag)}.{Convert.ToBase64String(cipher)}";
    }

    private string DecryptSecret(string payload)
    {
        var parts = payload.Split('.');
        if (parts.Length != 3)
        {
            throw new InvalidOperationException("Stored TOTP secret format is invalid.");
        }

        var nonce = Convert.FromBase64String(parts[0]);
        var tag = Convert.FromBase64String(parts[1]);
        var cipher = Convert.FromBase64String(parts[2]);
        var plainBytes = new byte[cipher.Length];

        using var aes = new AesGcm(_encryptionKey, 16);
        aes.Decrypt(nonce, cipher, tag, plainBytes);

        return Encoding.UTF8.GetString(plainBytes);
    }

    private static string ToBase32(byte[] data)
    {
        var sb = new StringBuilder((data.Length * 8 + 4) / 5);
        int buffer = 0, bitsLeft = 0;
        foreach (var b in data)
        {
            buffer = (buffer << 8) | b;
            bitsLeft += 8;
            while (bitsLeft >= 5)
            {
                sb.Append(Base32Alphabet[(buffer >> (bitsLeft - 5)) & 0x1F]);
                bitsLeft -= 5;
            }
        }
        if (bitsLeft > 0)
        {
            sb.Append(Base32Alphabet[(buffer << (5 - bitsLeft)) & 0x1F]);
        }
        return sb.ToString();
    }

    private static byte[] FromBase32(string base32)
    {
        var cleaned = base32.Trim().Replace(" ", string.Empty).ToUpperInvariant();
        var output = new List<byte>(cleaned.Length * 5 / 8);
        int buffer = 0, bitsLeft = 0;
        foreach (var c in cleaned)
        {
            var val = Base32Alphabet.IndexOf(c);
            if (val < 0) continue;
            buffer = (buffer << 5) | val;
            bitsLeft += 5;
            if (bitsLeft >= 8)
            {
                output.Add((byte)((buffer >> (bitsLeft - 8)) & 0xFF));
                bitsLeft -= 8;
            }
        }
        return [.. output];
    }

    private sealed record UserTotpRow(string EncryptedSecret, bool IsConfirmed);
}
