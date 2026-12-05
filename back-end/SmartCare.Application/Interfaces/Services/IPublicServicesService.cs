namespace SmartCare.Application.Interfaces.Services;

public sealed record PublicDoctorItem(
    Guid UserId,
    string Name,
    string Department,
    string Specialty,
    int StartHour,
    int EndHour);

public sealed record SavePublicDoctorRequest(
    Guid UserId,
    string Specialty,
    int StartHour,
    int EndHour);

public sealed record PublicRegistrationRequest(
    string UserName,
    string Password,
    string? FullName,
    string? Phone,
    DateTime? Birth,
    string? Sex,
    string? ActivationCode);

public sealed record PublicBookingRequest(
    Guid DoctorId,
    DateTimeOffset At);

public sealed record PublicVisitRequest(
    string Code,
    string VisitorName,
    DateTimeOffset At);

public sealed record PublicServiceResult<T>(
    bool Succeeded,
    int StatusCode,
    T? Data,
    string? ErrorMessage = null)
{
    public static PublicServiceResult<T> Ok(T data) => new(true, 200, data);
    public static PublicServiceResult<T> Fail(int statusCode, string message) => new(false, statusCode, default, message);
}

public interface IPublicServicesService
{
    Task<IReadOnlyList<PublicDoctorItem>> GetDoctorsAsync(CancellationToken ct = default);
    Task<PublicServiceResult<object>> SaveDoctorAsync(SavePublicDoctorRequest request, CancellationToken ct = default);
    Task<PublicServiceResult<object>> RegisterAsync(PublicRegistrationRequest request, CancellationToken ct = default);
    Task<PublicServiceResult<object>> IssueActivationAsync(int patientId, CancellationToken ct = default);
    Task<PublicServiceResult<object>> BookAsync(Guid userId, PublicBookingRequest request, CancellationToken ct = default);
    Task<PublicServiceResult<object>> IssueVisitCodeAsync(int admissionId, CancellationToken ct = default);
    Task<PublicServiceResult<object>> BookVisitAsync(PublicVisitRequest request, CancellationToken ct = default);
    Task<PublicServiceResult<object>> VerifyVisitPassAsync(Guid passId, CancellationToken ct = default);
}
