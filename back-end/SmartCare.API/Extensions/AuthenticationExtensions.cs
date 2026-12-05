using System.Text;
using System.Security.Claims;
using SmartCare.Application.Interfaces.Security;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using SmartCare.Domain.Constants;
using SmartCare.Infrastructure.Configurations;

namespace SmartCare.API.Extensions;

public static class AuthenticationExtensions
{
    public const string CorsPolicyName = "SmartCareCors";

    public static IServiceCollection AddSmartCareAuthentication(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var jwt = configuration.GetSection(JwtOptions.SectionName).Get<JwtOptions>()
            ?? throw new InvalidOperationException("Jwt configuration section is missing.");

        if (string.IsNullOrWhiteSpace(jwt.SigningKey) || jwt.SigningKey.Length < 32)
            throw new InvalidOperationException("Jwt:SigningKey must be at least 32 characters.");

        services
            .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
            {
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidateAudience = true,
                    ValidateIssuerSigningKey = true,
                    ValidateLifetime = true,
                    ValidIssuer = jwt.Issuer,
                    ValidAudience = jwt.Audience,
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.SigningKey)),
                    ClockSkew = TimeSpan.FromMinutes(1),
                    RoleClaimType = System.Security.Claims.ClaimTypes.Role,
                    NameClaimType = System.Security.Claims.ClaimTypes.Name
                };
                options.Events = new JwtBearerEvents
                {
                    OnTokenValidated = async context =>
                    {
                        var principal = context.Principal;
                        var name = principal?.Identity?.Name;
                        if (principal is null || string.IsNullOrWhiteSpace(name) ||
                            !Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
                        {
                            context.Fail("Invalid account identity.");
                            return;
                        }
                        var auth = context.HttpContext.RequestServices.GetRequiredService<IAuthService>();
                        var user = await auth.FindByUserNameAsync(name, context.HttpContext.RequestAborted);
                        if (user is null || !user.IsActive || user.UserId != id ||
                            !long.TryParse(principal.FindFirstValue("session_version"), out var version) ||
                            version != user.SessionVersion)
                        {
                            context.Fail("Account unavailable.");
                            return;
                        }
                        // Never grant new privileges to an already issued token.
                        var permissions = user.Permissions.ToHashSet(StringComparer.OrdinalIgnoreCase);
                        var roles = user.Roles.ToHashSet(StringComparer.OrdinalIgnoreCase);
                        foreach (var identity in principal.Identities)
                        {
                            foreach (var claim in identity.Claims.ToArray())
                            {
                                if ((claim.Type == AppPermissions.ClaimType && !permissions.Contains(claim.Value)) ||
                                    (claim.Type == ClaimTypes.Role && !roles.Contains(claim.Value)))
                                    identity.RemoveClaim(claim);
                            }
                        }
                    }
                };
            });

        services.AddAuthorization(options =>
        {
            // Permission policies — this is what controllers authorize against.
            foreach (var permission in AppPermissions.All)
            {
                options.AddPolicy(
                    permission,
                    policy => policy.RequireClaim(AppPermissions.ClaimType, permission));
            }
        });

        return services;
    }

    public static IServiceCollection AddSmartCareCors(this IServiceCollection services, IConfiguration configuration)
    {
        var origins = configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
            ?? ["http://localhost:5173", "http://localhost:3000"];

        services.AddCors(options =>
        {
            options.AddPolicy(CorsPolicyName, policy =>
                policy.WithOrigins(origins)
                    .AllowAnyHeader()
                    .AllowAnyMethod()
                    .AllowCredentials());
        });

        return services;
    }
}
