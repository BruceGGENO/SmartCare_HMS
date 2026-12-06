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
builder.Services.AddDbContextPool<ApiContext>(options =>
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
              .WithExposedHeaders("X-Total-Count")
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials());
});

// 5. Simple Rate Limiting for public/auth endpoints
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    var limit = builder.Configuration.GetValue<int>("Performance:MaxConcurrentRequests", 128);
    if (limit < 1 || limit > 2048) throw new InvalidOperationException("Invalid concurrency limit.");
    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(_ =>
        RateLimitPartition.GetConcurrencyLimiter("api", _ => new ConcurrencyLimiterOptions
        { PermitLimit = limit, QueueLimit = 0 }));
    options.AddPolicy("public-services", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1) }));
    options.AddPolicy("auth", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
});

var app = builder.Build();

if (Environment.GetEnvironmentVariable("SMARTCARE_SEED_DEMO_USERS") == "1")
{
    if (!app.Environment.IsDevelopment())
        throw new InvalidOperationException("Demo provisioning is restricted to Development.");
    using var scope = app.Services.CreateScope();
    await DemoAccounts.SeedAsync(scope.ServiceProvider.GetRequiredService<ApiContext>());
    return;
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
