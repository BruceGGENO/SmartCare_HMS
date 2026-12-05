using System.Security.Claims;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Scalar.AspNetCore;
using SmartCare.API.Data;
using SmartCare.API.Helpers;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("Connection string 'DefaultConnection' was not found.");

// 1. Register Entity Framework Core DbContext (similar to InternshipAPI)
builder.Services.AddDbContext<ApiContext>(options =>
    options.UseSqlServer(connectionString));

// 2. Register Data Protection (used for TOTP secret encryption) and Controllers
builder.Services.AddDataProtection();
builder.Services.AddControllers();
builder.Services.AddOpenApi();

// 3. Configure JWT Authentication & Permission Policies
var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "SmartCare.API";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "SmartCare.Clients";
var jwtKey = builder.Configuration["Jwt:SigningKey"]
    ?? throw new InvalidOperationException("Jwt:SigningKey is required.");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtIssuer,
            ValidateAudience = true,
            ValidAudience = jwtAudience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            RoleClaimType = ClaimTypes.Role
        };
    });

builder.Services.AddAuthorization(options =>
{
    foreach (var permission in AppPermissions.All)
    {
        options.AddPolicy(permission, policy =>
            policy.RequireClaim(AppPermissions.ClaimType, permission));
    }
});

// 4. Configure CORS for the React frontend
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? ["http://localhost:5173", "https://localhost:5173"];

builder.Services.AddCors(options =>
{
    options.AddPolicy("SmartCareCors", policy =>
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials());
});

// 5. Simple Rate Limiting for public/auth endpoints
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("public-services", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1) }));
    options.AddPolicy("auth", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
});

var app = builder.Build();

// Ensure newer optional columns exist on older teammate databases
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<ApiContext>();
    await db.Database.ExecuteSqlRawAsync("""
        IF OBJECT_ID(N'dbo.Appointment', N'U') IS NOT NULL AND COL_LENGTH(N'dbo.Appointment', N'CompletedAtUtc') IS NULL
            ALTER TABLE dbo.Appointment ADD CompletedAtUtc DATETIME2(0) NULL;
        IF OBJECT_ID(N'dbo.UserTotp', N'U') IS NOT NULL AND COL_LENGTH(N'dbo.UserTotp', N'UpdatedAtUtc') IS NULL
            ALTER TABLE dbo.UserTotp ADD UpdatedAtUtc DATETIME2(7) NOT NULL CONSTRAINT DF_UserTotp_UpdatedAtUtc DEFAULT (SYSUTCDATETIME());
    """);
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}
else
{
    app.UseHsts();
}

app.UseHttpsRedirection();
app.UseCors("SmartCareCors");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

app.Run();
