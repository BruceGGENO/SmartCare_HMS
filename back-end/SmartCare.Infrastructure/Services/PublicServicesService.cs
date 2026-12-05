using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using SmartCare.Application.Interfaces.Infrastructure;
using SmartCare.Application.Interfaces.Security;
using SmartCare.Application.Interfaces.Services;

namespace SmartCare.Infrastructure.Services;

public sealed class PublicServicesService(
    ISqlExecutor sql,
    IPasswordHasher passwords) : IPublicServicesService
{
    private static readonly TimeSpan DoctorsCacheTtl = TimeSpan.FromMinutes(5);
    private static readonly SemaphoreSlim _doctorsLock = new(1, 1);
    private static IReadOnlyList<PublicDoctorItem>? _cachedDoctors;
    private static DateTimeOffset _doctorsCacheExpiresAt;

    private static Dictionary<string, object?> P(params (string, object?)[] args) =>
        args.ToDictionary(x => x.Item1, x => x.Item2);

    private static string Hash(string code) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(code.Trim())));

    private static string GenerateCode() =>
        Convert.ToHexString(RandomNumberGenerator.GetBytes(24));

    private static async Task<PublicServiceResult<object>> ExecuteSafeAsync(Func<Task<object>> work)
    {
        try
        {
            return PublicServiceResult<object>.Ok(await work());
        }
        catch (SqlException e) when (e.Number is 51300 or 2601 or 2627 or 547)
        {
            var msg = e.Number switch
            {
                51300 => e.Message,
                2601 or 2627 => "That username or record already exists.",
                547 => "A required reference record is missing. Contact reception if needed.",
                _ => "Request unavailable or conflicts with an existing record. Contact reception if needed."
            };
            return PublicServiceResult<object>.Fail(409, msg);
        }
    }

    public async Task<IReadOnlyList<PublicDoctorItem>> GetDoctorsAsync(CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        if (_cachedDoctors is not null && now < _doctorsCacheExpiresAt)
        {
            return _cachedDoctors;
        }

        await _doctorsLock.WaitAsync(ct);
        try
        {
            now = DateTimeOffset.UtcNow;
            if (_cachedDoctors is not null && now < _doctorsCacheExpiresAt)
            {
                return _cachedDoctors;
            }

            var doctors = await sql.QueryAsync(
                "dbo.sp_PublicDoctors",
                r => new PublicDoctorItem(
                    r.GetGuid(0),
                    r.GetString(1),
                    r.GetString(2),
                    r.GetString(3),
                    r.GetInt32(4),
                    r.GetInt32(5)),
                null,
                ct);

            _cachedDoctors = doctors;
            _doctorsCacheExpiresAt = DateTimeOffset.UtcNow.Add(DoctorsCacheTtl);
            return doctors;
        }
        finally
        {
            _doctorsLock.Release();
        }
    }

    public Task<PublicServiceResult<object>> SaveDoctorAsync(SavePublicDoctorRequest request, CancellationToken ct = default) =>
        ExecuteSafeAsync(async () =>
        {
            await sql.ExecuteNonQueryAsync(
                "dbo.sp_PublicDoctorSave",
                P(("UserId", request.UserId), ("Specialty", request.Specialty), ("StartHour", request.StartHour), ("EndHour", request.EndHour)),
                ct);
            _cachedDoctors = null;
            _doctorsCacheExpiresAt = DateTimeOffset.MinValue;
            return (object)new { saved = true };
        });

    public Task<PublicServiceResult<object>> RegisterAsync(PublicRegistrationRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.ActivationCode) &&
            (string.IsNullOrWhiteSpace(request.FullName) ||
             !Regex.IsMatch(request.Phone ?? "", @"^(?:\+250|0)7[0-9]{8}$") ||
             request.Birth is null ||
             request.Birth.Value.Year < 1900 ||
             request.Birth.Value.Date >= DateTime.UtcNow.Date ||
             request.Sex is not ("Male" or "Female" or "Other")))
        {
            return Task.FromResult(PublicServiceResult<object>.Fail(
                400,
                "Enter valid patient details (birth date between 1900 and yesterday)."));
        }

        return ExecuteSafeAsync(async () =>
        {
            var (h, s) = passwords.Hash(request.Password);
            var mrn = await sql.ExecuteScalarAsync<string>(
                "dbo.sp_PublicRegister",
                P(
                    ("UserName", request.UserName.Trim()),
                    ("FullName", request.FullName ?? ""),
                    ("Phone", request.Phone),
                    ("Birth", request.Birth),
                    ("Sex", request.Sex),
                    ("Hash", h),
                    ("Salt", s),
                    ("CodeHash", string.IsNullOrWhiteSpace(request.ActivationCode) ? null : Hash(request.ActivationCode))),
                ct);

            return (object)new { mrn };
        });
    }

    public Task<PublicServiceResult<object>> IssueActivationAsync(int patientId, CancellationToken ct = default) =>
        ExecuteSafeAsync(async () =>
        {
            var code = GenerateCode();
            await sql.ExecuteNonQueryAsync(
                "dbo.sp_PublicIssueActivation",
                P(("PatientId", patientId), ("CodeHash", Hash(code))),
                ct);
            return (object)new { code };
        });

    public Task<PublicServiceResult<object>> BookAsync(Guid userId, PublicBookingRequest request, CancellationToken ct = default)
    {
        if (request.At <= DateTimeOffset.UtcNow.AddMinutes(-5) || request.At > DateTimeOffset.UtcNow.AddMonths(6))
        {
            return Task.FromResult(PublicServiceResult<object>.Fail(
                400,
                "Appointment date must be in the future and within 6 months."));
        }

        return ExecuteSafeAsync(async () =>
        {
            var code = await sql.ExecuteScalarAsync<string>(
                "dbo.sp_PublicBook",
                P(
                    ("UserId", userId),
                    ("DoctorId", request.DoctorId),
                    ("At", request.At.UtcDateTime),
                    ("Code", Convert.ToHexString(RandomNumberGenerator.GetBytes(4)))),
                ct);
            return (object)new { code };
        });
    }

    public Task<PublicServiceResult<object>> IssueVisitCodeAsync(int admissionId, CancellationToken ct = default) =>
        ExecuteSafeAsync(async () =>
        {
            var code = GenerateCode();
            await sql.ExecuteNonQueryAsync(
                "dbo.sp_PublicIssueVisit",
                P(("AdmissionId", admissionId), ("CodeHash", Hash(code))),
                ct);
            return (object)new { code };
        });

    public Task<PublicServiceResult<object>> BookVisitAsync(PublicVisitRequest request, CancellationToken ct = default)
    {
        if (request.At <= DateTimeOffset.UtcNow.AddMinutes(-5) || request.At > DateTimeOffset.UtcNow.AddDays(30))
        {
            return Task.FromResult(PublicServiceResult<object>.Fail(
                400,
                "Visit date must be in the future and within 30 days."));
        }

        return ExecuteSafeAsync(async () =>
        {
            var pass = await sql.ExecuteScalarAsync<string>(
                "dbo.sp_PublicVisit",
                P(("CodeHash", Hash(request.Code)), ("VisitorName", request.VisitorName), ("At", request.At.UtcDateTime)),
                ct);
            return (object)new { pass };
        });
    }

    public Task<PublicServiceResult<object>> VerifyVisitPassAsync(Guid passId, CancellationToken ct = default) =>
        ExecuteSafeAsync(async () =>
        {
            var accepted = await sql.ExecuteScalarAsync<int>(
                "dbo.sp_PublicVerifyPass",
                P(("Pass", passId)),
                ct) == 1;
            return (object)new { accepted };
        });
}
