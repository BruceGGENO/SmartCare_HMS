using System.Globalization;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.IdentityModel.Tokens;

namespace SmartCare.API.Helpers;

public static class SecurityHelper
{
    public static (string Hash, string Salt) HashPassword(string password)
    {
        var saltBytes = RandomNumberGenerator.GetBytes(16);
        var hashBytes = Rfc2898DeriveBytes.Pbkdf2(password, saltBytes, 100_000, HashAlgorithmName.SHA256, 32);
        return (Convert.ToBase64String(hashBytes), Convert.ToBase64String(saltBytes));
    }

    public static bool VerifyPassword(string password, string storedHash, string storedSalt)
    {
        if (string.IsNullOrWhiteSpace(storedHash) || string.IsNullOrWhiteSpace(storedSalt))
            return false;

        try
        {
            var saltBytes = Convert.FromBase64String(storedSalt);
            var expectedBytes = Convert.FromBase64String(storedHash);
            var actualBytes = Rfc2898DeriveBytes.Pbkdf2(password, saltBytes, 100_000, HashAlgorithmName.SHA256, expectedBytes.Length);
            return CryptographicOperations.FixedTimeEquals(actualBytes, expectedBytes);
        }
        catch
        {
            return false;
        }
    }

    public static string Sha256Hex(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes);
    }

    public static string GenerateCheckInCode()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        var result = new char[8];
        for (int i = 0; i < result.Length; i++)
            result[i] = chars[RandomNumberGenerator.GetInt32(chars.Length)];
        return new string(result);
    }

    public static string BuildCheckInQrSvg(string token)
    {
        var safe = System.Net.WebUtility.HtmlEncode(token);
        return $"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"120\" height=\"120\" viewBox=\"0 0 120 120\"><rect width=\"120\" height=\"120\" fill=\"#fff\"/><rect x=\"10\" y=\"10\" width=\"30\" height=\"30\" fill=\"#0f172a\"/><rect x=\"80\" y=\"10\" width=\"30\" height=\"30\" fill=\"#0f172a\"/><rect x=\"10\" y=\"80\" width=\"30\" height=\"30\" fill=\"#0f172a\"/><text x=\"60\" y=\"65\" font-size=\"9\" text-anchor=\"middle\" fill=\"#0f172a\">{safe}</text></svg>";
    }

    public static (string Token, DateTimeOffset ExpiresAtUtc) CreateJwtToken(
        IConfiguration config,
        Guid userId,
        string userName,
        string displayName,
        long sessionVersion,
        IEnumerable<string> roles,
        IEnumerable<string> permissions)
    {
        var issuer = config["Jwt:Issuer"] ?? "SmartCare.API";
        var audience = config["Jwt:Audience"] ?? "SmartCare.Clients";
        var signingKey = config["Jwt:SigningKey"] ?? throw new InvalidOperationException("Jwt:SigningKey is required.");
        var minutes = config.GetValue("Jwt:AccessTokenMinutes", 480);

        var expires = DateTimeOffset.UtcNow.AddMinutes(minutes);
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, userId.ToString()),
            new(JwtRegisteredClaimNames.UniqueName, userName),
            new(ClaimTypes.NameIdentifier, userId.ToString()),
            new(ClaimTypes.Name, userName),
            new("display_name", displayName),
            new("session_version", sessionVersion.ToString(CultureInfo.InvariantCulture)),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N"))
        };

        foreach (var role in roles.Distinct(StringComparer.OrdinalIgnoreCase))
            claims.Add(new Claim(ClaimTypes.Role, role));

        foreach (var perm in permissions.Distinct(StringComparer.OrdinalIgnoreCase))
            claims.Add(new Claim(AppPermissions.ClaimType, perm));

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var jwt = new JwtSecurityToken(issuer, audience, claims, DateTime.UtcNow, expires.UtcDateTime, creds);
        return (new JwtSecurityTokenHandler().WriteToken(jwt), expires);
    }

    public static string GenerateTotpSecret()
    {
        var bytes = RandomNumberGenerator.GetBytes(20);
        return ToBase32(bytes);
    }

    public static bool VerifyTotpCode(string base32Secret, string code)
    {
        if (string.IsNullOrWhiteSpace(code) || code.Trim().Length != 6 || !int.TryParse(code.Trim(), out _))
            return false;

        var key = FromBase32(base32Secret);
        var step = DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30;
        for (long offset = -1; offset <= 1; offset++)
        {
            if (ComputeTotp(key, step + offset) == code.Trim())
                return true;
        }
        return false;
    }

    public static string ProtectSecret(IConfiguration config, string secret)
    {
        var key = SHA256.HashData(Encoding.UTF8.GetBytes(config["Jwt:SigningKey"] ?? "SmartCare-Default-TOTP-Key"));
        var plainBytes = Encoding.UTF8.GetBytes(secret);
        var nonce = RandomNumberGenerator.GetBytes(12);
        var cipher = new byte[plainBytes.Length];
        var tag = new byte[16];
        using var aes = new AesGcm(key, 16);
        aes.Encrypt(nonce, plainBytes, cipher, tag);
        return $"{Convert.ToBase64String(nonce)}.{Convert.ToBase64String(tag)}.{Convert.ToBase64String(cipher)}";
    }

    public static string UnprotectSecret(IConfiguration config, string encrypted)
    {
        var parts = encrypted.Split('.');
        if (parts.Length != 3) throw new CryptographicException("Invalid TOTP payload.");
        var key = SHA256.HashData(Encoding.UTF8.GetBytes(config["Jwt:SigningKey"] ?? "SmartCare-Default-TOTP-Key"));
        var nonce = Convert.FromBase64String(parts[0]);
        var tag = Convert.FromBase64String(parts[1]);
        var cipher = Convert.FromBase64String(parts[2]);
        var plainBytes = new byte[cipher.Length];
        using var aes = new AesGcm(key, 16);
        aes.Decrypt(nonce, cipher, tag, plainBytes);
        return Encoding.UTF8.GetString(plainBytes);
    }

    private static string ComputeTotp(byte[] key, long timestep)
    {
        var counter = BitConverter.GetBytes(timestep);
        if (BitConverter.IsLittleEndian) Array.Reverse(counter);
        using var hmac = new HMACSHA1(key);
        var hash = hmac.ComputeHash(counter);
        int offset = hash[^1] & 0x0F;
        int binary = ((hash[offset] & 0x7F) << 24)
            | ((hash[offset + 1] & 0xFF) << 16)
            | ((hash[offset + 2] & 0xFF) << 8)
            | (hash[offset + 3] & 0xFF);
        return (binary % 1_000_000).ToString("D6", CultureInfo.InvariantCulture);
    }

    private static string ToBase32(byte[] data)
    {
        const string alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
        var sb = new StringBuilder();
        int buffer = 0, bitsLeft = 0;
        foreach (var b in data)
        {
            buffer = (buffer << 8) | b;
            bitsLeft += 8;
            while (bitsLeft >= 5)
            {
                sb.Append(alphabet[(buffer >> (bitsLeft - 5)) & 31]);
                bitsLeft -= 5;
            }
        }
        if (bitsLeft > 0) sb.Append(alphabet[(buffer << (5 - bitsLeft)) & 31]);
        return sb.ToString();
    }

    private static byte[] FromBase32(string base32)
    {
        const string alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
        var cleaned = base32.Trim().TrimEnd('=').ToUpperInvariant();
        var bytes = new List<byte>();
        int buffer = 0, bitsLeft = 0;
        foreach (var c in cleaned)
        {
            int val = alphabet.IndexOf(c);
            if (val < 0) continue;
            buffer = (buffer << 5) | val;
            bitsLeft += 5;
            if (bitsLeft >= 8)
            {
                bytes.Add((byte)((buffer >> (bitsLeft - 8)) & 0xFF));
                bitsLeft -= 8;
            }
        }
        return bytes.ToArray();
    }
}
