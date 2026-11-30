using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartCare.Application.DTOs.Requests;
using SmartCare.Application.DTOs.Responses;
using SmartCare.Application.Interfaces.Security;
using SmartCare.Application.Interfaces.Services;

namespace SmartCare.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class AuthController : ControllerBase
{
    private readonly IAuthService _auth;
    private readonly IJwtTokenService _tokens;
    private readonly ICurrentUser _currentUser;
    private readonly IAuditLogger _audit;
    private readonly IValidator<LoginRequest> _loginValidator;

    public AuthController(
        IAuthService auth,
        IJwtTokenService tokens,
        ICurrentUser currentUser,
        IAuditLogger audit,
        IValidator<LoginRequest> loginValidator)
    {
        _auth = auth;
        _tokens = tokens;
        _currentUser = currentUser;
        _audit = audit;
        _loginValidator = loginValidator;
    }

    [HttpPost("login")]
    [AllowAnonymous]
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

        return Ok(CreateAuthResponse(result.User));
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
    public IActionResult Logout()
    {
        // JWT access tokens are discarded by the client. Server-side revocation can come later.
        return Ok(new ApiMessageResponse { Message = "Signed out. Discard the access token on the client." });
    }

    private AuthResponse CreateAuthResponse(AuthUser user)
    {
        var (token, expires) = _tokens.CreateAccessToken(user);
        return new AuthResponse
        {
            AccessToken = token,
            ExpiresAtUtc = expires,
            User = ToSummary(user)
        };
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
