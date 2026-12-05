using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using SmartCare.Application.DTOs.Requests;
using SmartCare.Application.DTOs.Responses;
using SmartCare.Application.Interfaces.Security;
using SmartCare.Application.Interfaces.Services;
using SmartCare.Domain.Constants;
using SmartCare.Infrastructure.Configurations;

namespace SmartCare.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class AuthController : ControllerBase
{
    private const string RefreshCookieName = "smartcare_refresh";

    private readonly IAuthService _auth;
    private readonly IOtpService _otp;
    private readonly ITotpService _totp;
    private readonly IJwtTokenService _tokens;
    private readonly ICurrentUser _currentUser;
    private readonly IWebHostEnvironment _env;
    private readonly IAuditLogger _audit;
    private readonly IValidator<LoginRequest> _loginValidator;
    private readonly IValidator<OtpRequest> _otpRequestValidator;
    private readonly IValidator<OtpLoginRequest> _otpLoginValidator;
    private readonly JwtOptions _jwtOptions;

    public AuthController(
        IAuthService auth,
        IOtpService otp,
        ITotpService totp,
        IJwtTokenService tokens,
        ICurrentUser currentUser,
        IWebHostEnvironment env,
        IAuditLogger audit,
        IOptions<JwtOptions> jwtOptions,
        IValidator<LoginRequest> loginValidator,
        IValidator<OtpRequest> otpRequestValidator,
        IValidator<OtpLoginRequest> otpLoginValidator)
    {
        _auth = auth;
        _otp = otp;
        _totp = totp;
        _tokens = tokens;
        _currentUser = currentUser;
        _env = env;
        _audit = audit;
        _jwtOptions = jwtOptions.Value;
        _loginValidator = loginValidator;
        _otpRequestValidator = otpRequestValidator;
        _otpLoginValidator = otpLoginValidator;
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiMessageResponse), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiMessageResponse), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Login([FromBody] LoginRequest request, CancellationToken cancellationToken)
    {
        var validation = await _loginValidator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
            return BadRequest(new ApiMessageResponse { Message = string.Join(" ", validation.Errors.Select(e => e.ErrorMessage)) });

                var result = await _auth.LoginAsync(request.UserName, request.Password, cancellationToken);
        await _audit.LogAsync(new AuditEvent
        {
            Action = "Auth.Login",
            EntityType = "User",
            EntityId = result.User?.UserId.ToString() ?? request.UserName,
            ActorUserId = result.User?.UserId.ToString() ?? request.UserName,
            Outcome = result.Succeeded ? "Success:Password" : (result.IsLockedOut ? "Failure:Locked" : "Failure:Password")
        }, cancellationToken);
        if (!result.Succeeded || result.User is null)
        {
            var status = result.IsLockedOut ? StatusCodes.Status423Locked : StatusCodes.Status401Unauthorized;
            return StatusCode(status, new ApiMessageResponse { Message = result.Error });
        }

        var isPrivileged = result.User.Roles.Any(r =>
            string.Equals(r, AppRoles.SuperAdmin, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(r, AppRoles.HospitalAdmin, StringComparison.OrdinalIgnoreCase));

        if (isPrivileged)
        {
            var setup = await _totp.GetOrCreateSetupAsync(result.User, cancellationToken);
            await _audit.LogAsync(new AuditEvent
            {
                Action = "Auth.MfaChallenge",
                EntityType = "User",
                EntityId = result.User.UserId.ToString(),
                ActorUserId = result.User.UserId.ToString(),
                Outcome = setup is not null ? "MfaSetupRequired" : "MfaRequired"
            }, cancellationToken);

            return Ok(new AuthResponse
            {
                MfaRequired = true,
                TotpSetupUri = setup?.OtpAuthUri,
                TotpManualKey = setup?.ManualKey,
                Message = setup is not null
                    ? "First-time Authenticator setup: add this key in Microsoft or Google Authenticator, then enter the 6-digit code."
                    : "Enter the 6-digit code from Microsoft or Google Authenticator.",
                User = new UserSummaryResponse { UserName = result.User.UserName }
            });
        }

        return Ok(await CreateAuthResponseAsync(result.User, cancellationToken));
    }

    [HttpPost("login/mfa")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiMessageResponse), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiMessageResponse), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> VerifyMfa([FromBody] OtpLoginRequest request, CancellationToken cancellationToken)
    {
        var validation = await _otpLoginValidator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
            return BadRequest(new ApiMessageResponse { Message = string.Join(" ", validation.Errors.Select(e => e.ErrorMessage)) });

        var result = await _totp.VerifyLoginTotpAsync(request.UserName, request.Code, cancellationToken);
        await _audit.LogAsync(new AuditEvent
        {
            Action = "Auth.MfaVerify",
            EntityType = "User",
            EntityId = result.User?.UserId.ToString() ?? request.UserName,
            ActorUserId = result.User?.UserId.ToString() ?? request.UserName,
            Outcome = result.Succeeded ? "Success:MFA" : "Failure:MFA"
        }, cancellationToken);

        if (!result.Succeeded || result.User is null)
            return Unauthorized(new ApiMessageResponse { Message = result.Error });

        return Ok(await CreateAuthResponseAsync(result.User, cancellationToken));
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiMessageResponse), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Refresh([FromBody] RefreshTokenRequest? request, CancellationToken cancellationToken)
    {
        var rawRefreshToken = Request.Cookies[RefreshCookieName] ?? request?.RefreshToken ?? string.Empty;
        var rotated = await _auth.RotateRefreshTokenAsync(
            rawRefreshToken,
            _jwtOptions.RefreshTokenDays,
            cancellationToken);

        await _audit.LogAsync(new AuditEvent
        {
            Action = "Auth.Refresh",
            EntityType = "User",
            EntityId = rotated.User?.UserId.ToString() ?? "Unknown",
            ActorUserId = rotated.User?.UserId.ToString() ?? "Anonymous",
            Outcome = rotated.Succeeded ? "Success" : "Failure"
        }, cancellationToken);

        if (!rotated.Succeeded || rotated.User is null)
        {
            DeleteRefreshCookie();
            return Unauthorized(new ApiMessageResponse { Message = rotated.Error });
        }

        var (token, expires) = _tokens.CreateAccessToken(rotated.User);
        SetRefreshCookie(rotated.RefreshToken, rotated.RefreshExpiresAtUtc);
        return Ok(new AuthResponse
        {
            AccessToken = token,
            ExpiresAtUtc = expires,
            RefreshTokenExpiresAtUtc = rotated.RefreshExpiresAtUtc,
            User = ToSummary(rotated.User)
        });
    }

    [HttpGet("me")]
    [Authorize]
    [ProducesResponseType(typeof(UserSummaryResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Me(CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(_currentUser.UserName))
            return Unauthorized();

        var user = await _auth.FindByUserNameAsync(_currentUser.UserName, cancellationToken);
        if (user is null || !user.IsActive)
            return Unauthorized();

        return Ok(ToSummary(user));
    }

    [HttpPost("logout")]
    [Authorize]
    [ProducesResponseType(typeof(ApiMessageResponse), StatusCodes.Status200OK)]
    public async Task<IActionResult> Logout([FromBody] RefreshTokenRequest? request, CancellationToken cancellationToken)
    {
        var rawRefreshToken = Request.Cookies[RefreshCookieName] ?? request?.RefreshToken;
        Guid? uid = Guid.TryParse(_currentUser.UserId, out var parsed) ? parsed : null;
        await _auth.RevokeRefreshTokenAsync(rawRefreshToken, uid, cancellationToken);
        DeleteRefreshCookie();
        return Ok(new ApiMessageResponse { Message = "Signed out. Refresh token revoked." });
    }

    private async Task<AuthResponse> CreateAuthResponseAsync(AuthUser user, CancellationToken cancellationToken)
    {
        var (token, expires) = _tokens.CreateAccessToken(user);
        var (refreshToken, refreshExpires) = await _auth.CreateRefreshTokenAsync(
            user.UserId,
            _jwtOptions.RefreshTokenDays,
            cancellationToken);

        SetRefreshCookie(refreshToken, refreshExpires);

        return new AuthResponse
        {
            AccessToken = token,
            ExpiresAtUtc = expires,
            RefreshTokenExpiresAtUtc = refreshExpires,
            User = ToSummary(user)
        };
    }

    private void SetRefreshCookie(string refreshToken, DateTimeOffset expiresAtUtc)
    {
        Response.Cookies.Append(RefreshCookieName, refreshToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = Request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Path = "/api/auth",
            Expires = expiresAtUtc
        });
    }

    private void DeleteRefreshCookie()
    {
        Response.Cookies.Delete(RefreshCookieName, new CookieOptions
        {
            HttpOnly = true,
            Secure = Request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Path = "/api/auth"
        });
    }

    private static UserSummaryResponse ToSummary(AuthUser user) => new()
    {
        UserId = user.UserId,
        UserName = user.UserName,
        DisplayName = user.DisplayName,
        Roles = user.Roles,
        Permissions = user.Permissions
    };
}
