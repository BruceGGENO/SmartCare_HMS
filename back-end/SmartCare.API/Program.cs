using FluentValidation;
using Scalar.AspNetCore;
using SmartCare.API.Extensions;
using SmartCare.API.Middleware;
using SmartCare.API.Security;
using SmartCare.Application.Interfaces.Infrastructure;
using SmartCare.Application.Interfaces.Security;
using SmartCare.Application.Interfaces.Services;
using SmartCare.Application.Validators;
using SmartCare.Infrastructure.Data;
using SmartCare.Infrastructure.Extensions;
using SmartCare.Infrastructure.Storage;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("Connection string 'DefaultConnection' was not found.");

// Ensure the TOTP table and stored procedures exist before the API handles requests.
await TotpDatabaseInitializer.EnsureAsync(connectionString);

builder.Services.AddControllers();
builder.Services.AddMemoryCache();
builder.Services.AddResponseCompression(o => o.EnableForHttps = true);
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy("public-services", ctx => System.Threading.RateLimiting.RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new System.Threading.RateLimiting.FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
    o.AddPolicy("auth", ctx => System.Threading.RateLimiting.RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new System.Threading.RateLimiting.FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
});
builder.Services.AddOpenApi();
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, CurrentUser>();
builder.Services.AddValidatorsFromAssemblyContaining<LoginRequestValidator>();

builder.Services.AddSmartCareInfrastructure(builder.Configuration);
builder.Services.AddSmartCareAuthentication(builder.Configuration);
builder.Services.AddSmartCareCors(builder.Configuration);

var uploadsRoot = Path.Combine(
    builder.Environment.ContentRootPath,
    builder.Configuration.GetValue("FileStorage:RootPath", "App_Data/uploads")!);
var maxFileBytes = builder.Configuration.GetValue("FileStorage:MaxFileBytes", 5 * 1024 * 1024);
var storageEncryptionSecret =
    builder.Configuration["FileStorage:EncryptionKey"]
    ?? builder.Configuration["Jwt:SigningKey"];
Directory.CreateDirectory(uploadsRoot);
builder.Services.AddScoped<IFileStorage>(sp =>
    new LocalFileStorage(sp.GetRequiredService<ISqlExecutor>(), uploadsRoot, maxFileBytes, storageEncryptionSecret));

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();

    using var scope = app.Services.CreateScope();
    await scope.ServiceProvider.GetRequiredService<IAuthService>().EnsureDemoUsersAsync();
    await scope.ServiceProvider.GetRequiredService<IAppointmentService>().EnsureDemoDataAsync();
    await scope.ServiceProvider.GetRequiredService<IBillingService>().EnsureDemoDataAsync();
    await scope.ServiceProvider.GetRequiredService<IRevenueService>().EnsureDemoDataAsync();
}

if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
}

app.UseMiddleware<CorrelationIdMiddleware>();
app.UseMiddleware<SecurityHeadersMiddleware>();
app.UseResponseCompression();
app.UseHttpsRedirection();
app.UseCors(AuthenticationExtensions.CorsPolicyName);
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

app.Run();