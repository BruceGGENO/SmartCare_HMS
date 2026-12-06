using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using SmartCare.API.Data;
using SmartCare.API.Helpers;
using SmartCare.API.Models;
using SmartCare.API.Models.Requests;
using SmartCare.API.Models.Responses;

namespace SmartCare.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private const string RefreshCookieName = "smartcare_refresh";

    private readonly ApiContext _context;
    private readonly IConfiguration _config;
    private readonly IDataProtectionProvider _protection;
    private readonly IWebHostEnvironment _env;

    public AuthController(
        ApiContext context,
        IConfiguration config,
        IDataProtectionProvider protection,
        IWebHostEnvironment env)
    {
        _context = context;
        _config = config;
        _protection = protection;
        _env = env;
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Login([FromBody] LoginRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.UserName) || string.IsNullOrWhiteSpace(request.Password))
            return BadRequest(new ApiMessageResponse { Message = "Username and password are required." });

        var userName = request.UserName.Trim();
        var user = await _context.User.FirstOrDefaultAsync(u => u.UserName == userName, ct);

        if (user == null || !user.IsActive)
        {
            await ControllerHelper.LogAuditAsync(_context, "Auth.Login", "User", userName, User, "Failure:Password", ct);
            return Unauthorized(new ApiMessageResponse { Message = "Invalid username or password." });
        }

        if (user.LockoutEndUtc != null && user.LockoutEndUtc > DateTimeOffset.UtcNow)
        {
            await ControllerHelper.LogAuditAsync(_context, "Auth.Login", "User", user.UserId.ToString(), User, "Failure:Locked", ct);
            return StatusCode(StatusCodes.Status423Locked, new ApiMessageResponse { Message = "Account is temporarily locked. Try again later." });
        }

        if (!SecurityHelper.VerifyPassword(request.Password, user.PasswordHash, user.PasswordSalt))
        {
            user.FailedLoginCount++;
            if (user.FailedLoginCount >= 5)
                user.LockoutEndUtc = DateTimeOffset.UtcNow.AddMinutes(15);
            await _context.SaveChangesAsync(ct);
            await ControllerHelper.LogAuditAsync(_context, "Auth.Login", "User", user.UserId.ToString(), User, "Failure:Password", ct);
            return Unauthorized(new ApiMessageResponse { Message = "Invalid username or password." });
        }

        user.FailedLoginCount = 0;
        user.LockoutEndUtc = null;
        await _context.SaveChangesAsync(ct);

        var roles = await _context.UserRole.Where(r => r.UserId == user.UserId).Select(r => r.RoleName).ToListAsync(ct);
        var isPrivileged = roles.Any(r =>
            r.Equals("Super Admin", StringComparison.OrdinalIgnoreCase) ||
            r.Equals("Hospital Admin", StringComparison.OrdinalIgnoreCase));

        if (isPrivileged)
        {
            var existingTotp = await _context.UserTotp.FirstOrDefaultAsync(t => t.UserId == user.UserId, ct);
            string? setupUri = null;
            string? manualKey = null;
            var needsSetup = existingTotp == null || !existingTotp.IsConfirmed;

            if (!needsSetup && existingTotp != null)
            {
                try { _ = SecurityHelper.UnprotectSecret(_config, existingTotp.EncryptedSecret); }
                catch { needsSetup = true; }
            }

            if (needsSetup)
            {
                var secret = SecurityHelper.GenerateTotpSecret();
                var encrypted = SecurityHelper.ProtectSecret(_config, secret);
                if (existingTotp == null)
                {
                    _context.UserTotp.Add(new UserTotp
                    {
                        UserId = user.UserId,
                        EncryptedSecret = encrypted,
                        IsConfirmed = false,
                        CreatedAtUtc = DateTime.UtcNow,
                        UpdatedAtUtc = DateTime.UtcNow
                    });
                }
                else
                {
                    existingTotp.EncryptedSecret = encrypted;
                    existingTotp.IsConfirmed = false;
                    existingTotp.UpdatedAtUtc = DateTime.UtcNow;
                }
                await _context.SaveChangesAsync(ct);

                manualKey = secret;
                setupUri = $"otpauth://totp/SmartCareHMS:{Uri.EscapeDataString(user.UserName)}?secret={secret}&issuer=SmartCareHMS";
            }

            await ControllerHelper.LogAuditAsync(_context, "Auth.MfaChallenge", "User", user.UserId.ToString(), User, setupUri != null ? "MfaSetupRequired" : "MfaRequired", ct);
            return Ok(new AuthResponse
            {
                MfaRequired = true,
                TotpSetupUri = setupUri,
                TotpManualKey = manualKey,
                Message = setupUri != null
                    ? "First-time Authenticator setup: add this key in Microsoft or Google Authenticator, then enter the 6-digit code."
                    : "Enter the 6-digit code from Microsoft or Google Authenticator.",
                User = new UserSummaryResponse { UserName = user.UserName }
            });
        }

        await ControllerHelper.LogAuditAsync(_context, "Auth.Login", "User", user.UserId.ToString(), User, "Success:Password", ct);
        return Ok(await BuildAuthResponseAsync(user, roles, ct));
    }

    [HttpPost("login/mfa")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> VerifyMfa([FromBody] OtpLoginRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.UserName) || string.IsNullOrWhiteSpace(request.Code))
            return BadRequest(new ApiMessageResponse { Message = "Username and 6-digit code are required." });

        var user = await _context.User.FirstOrDefaultAsync(u => u.UserName == request.UserName.Trim() && u.IsActive, ct);
        if (user == null)
            return Unauthorized(new ApiMessageResponse { Message = "Invalid authenticator code." });

        var totp = await _context.UserTotp.FirstOrDefaultAsync(t => t.UserId == user.UserId, ct);
        if (totp == null)
            return Unauthorized(new ApiMessageResponse { Message = "Authenticator is not configured for this user." });

        string secret;
        try { secret = SecurityHelper.UnprotectSecret(_config, totp.EncryptedSecret); }
        catch { return Unauthorized(new ApiMessageResponse { Message = "Authenticator key could not be decrypted. Please re-enroll." }); }

        if (!SecurityHelper.VerifyTotpCode(secret, request.Code))
        {
            await ControllerHelper.LogAuditAsync(_context, "Auth.MfaVerify", "User", user.UserId.ToString(), User, "Failure:MFA", ct);
            return Unauthorized(new ApiMessageResponse { Message = "Invalid or expired authenticator code." });
        }

        if (!totp.IsConfirmed)
        {
            totp.IsConfirmed = true;
            totp.UpdatedAtUtc = DateTime.UtcNow;
            await _context.SaveChangesAsync(ct);
        }

        var roles = await _context.UserRole.Where(r => r.UserId == user.UserId).Select(r => r.RoleName).ToListAsync(ct);
        await ControllerHelper.LogAuditAsync(_context, "Auth.MfaVerify", "User", user.UserId.ToString(), User, "Success:MFA", ct);
        return Ok(await BuildAuthResponseAsync(user, roles, ct));
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Refresh([FromBody] RefreshTokenRequest? request, CancellationToken ct)
    {
        var raw = Request.Cookies[RefreshCookieName] ?? request?.RefreshToken ?? string.Empty;
        if (string.IsNullOrWhiteSpace(raw))
        {
            DeleteRefreshCookie();
            return Unauthorized(new ApiMessageResponse { Message = "Missing refresh token." });
        }

        var hash = SecurityHelper.Sha256Hex(raw);
        var token = await _context.RefreshToken.FirstOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (token == null || token.RevokedAtUtc != null || token.ExpiresAtUtc <= DateTimeOffset.UtcNow)
        {
            DeleteRefreshCookie();
            return Unauthorized(new ApiMessageResponse { Message = "Invalid or expired refresh token." });
        }

        var user = await _context.User.FirstOrDefaultAsync(u => u.UserId == token.UserId && u.IsActive, ct);
        if (user == null)
        {
            DeleteRefreshCookie();
            return Unauthorized(new ApiMessageResponse { Message = "User is inactive." });
        }

        token.RevokedAtUtc = DateTimeOffset.UtcNow;
        var roles = await _context.UserRole.Where(r => r.UserId == user.UserId).Select(r => r.RoleName).ToListAsync(ct);
        return Ok(await BuildAuthResponseAsync(user, roles, ct, token));
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<IActionResult> Me(CancellationToken ct)
    {
        var userId = ControllerHelper.GetUserId(User);
        if (userId == null) return Unauthorized();

        var user = await _context.User.FirstOrDefaultAsync(u => u.UserId == userId.Value, ct);
        if (user == null) return Unauthorized();

        var roles = await _context.UserRole.Where(r => r.UserId == user.UserId).Select(r => r.RoleName).ToListAsync(ct);
        var perms = await _context.RolePermission
            .Where(rp => roles.Contains(rp.RoleName))
            .Select(rp => rp.PermissionCode)
            .Distinct()
            .OrderBy(p => p)
            .ToListAsync(ct);

        return Ok(new UserSummaryResponse
        {
            UserId = user.UserId,
            UserName = user.UserName,
            DisplayName = user.DisplayName,
            Roles = roles,
            Permissions = perms
        });
    }

    [HttpPost("logout")]
    [Authorize]
    public async Task<IActionResult> Logout([FromBody] RefreshTokenRequest? request, CancellationToken ct)
    {
        var raw = Request.Cookies[RefreshCookieName] ?? request?.RefreshToken;
        if (!string.IsNullOrWhiteSpace(raw))
        {
            var hash = SecurityHelper.Sha256Hex(raw);
            var token = await _context.RefreshToken.FirstOrDefaultAsync(t => t.TokenHash == hash, ct);
            if (token != null && token.RevokedAtUtc == null)
            {
                token.RevokedAtUtc = DateTimeOffset.UtcNow;
                await _context.SaveChangesAsync(ct);
            }
        }
        DeleteRefreshCookie();
        return Ok(new ApiMessageResponse { Message = "Signed out." });
    }

    private async Task<AuthResponse> BuildAuthResponseAsync(User user, List<string> roles, CancellationToken ct, RefreshToken? rotatedFrom = null)
    {
        var perms = await _context.RolePermission
            .Where(rp => roles.Contains(rp.RoleName))
            .Select(rp => rp.PermissionCode)
            .Distinct()
            .OrderBy(p => p)
            .ToListAsync(ct);

        var (accessToken, expiresAt) = SecurityHelper.CreateJwtToken(_config, user.UserId, user.UserName, user.DisplayName, user.SessionVersion, roles, perms);

        var rawRefresh = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
        var days = _config.GetValue("Jwt:RefreshTokenDays", 7);
        var refreshEntity = new RefreshToken
        {
            RefreshTokenId = Guid.NewGuid(),
            UserId = user.UserId,
            TokenHash = SecurityHelper.Sha256Hex(rawRefresh),
            CreatedAtUtc = DateTimeOffset.UtcNow,
            ExpiresAtUtc = DateTimeOffset.UtcNow.AddDays(days)
        };
        _context.RefreshToken.Add(refreshEntity);
        if (rotatedFrom != null)
            rotatedFrom.ReplacedByTokenId = refreshEntity.RefreshTokenId;

        await _context.SaveChangesAsync(ct);

        Response.Cookies.Append(RefreshCookieName, rawRefresh, new CookieOptions
        {
            HttpOnly = true,
            SameSite = SameSiteMode.Lax,
            Secure = !_env.IsDevelopment(),
            Expires = refreshEntity.ExpiresAtUtc
        });

        return new AuthResponse
        {
            AccessToken = accessToken,
            ExpiresAtUtc = expiresAt,
            User = new UserSummaryResponse
            {
                UserId = user.UserId,
                UserName = user.UserName,
                DisplayName = user.DisplayName,
                Roles = roles,
                Permissions = perms
            }
        };
    }

    private void DeleteRefreshCookie() => Response.Cookies.Delete(RefreshCookieName);
}
