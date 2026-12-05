using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SmartCare.Application.Interfaces.Security;
using SmartCare.Application.Interfaces.Services;
using SmartCare.Domain.Constants;

namespace SmartCare.API.Controllers;

[ApiController]
[Route("api/public-services")]
[EnableRateLimiting("public-services")]
public sealed class PublicServicesController(
    IPublicServicesService publicServices,
    ICurrentUser current) : ControllerBase
{
    public sealed record DoctorInput(
        Guid UserId,
        [Required, StringLength(100)] string Specialty,
        [Range(0, 23)] int StartHour,
        [Range(1, 24)] int EndHour);

    public sealed record Registration(
        [Required, StringLength(100, MinimumLength = 3)] string UserName,
        [Required, StringLength(128, MinimumLength = 12)] string Password,
        [StringLength(200)] string? FullName,
        [StringLength(30)] string? Phone,
        DateTime? Birth,
        [StringLength(20)] string? Sex,
        [StringLength(48)] string? ActivationCode);

    public sealed record Booking(Guid DoctorId, DateTimeOffset At);

    public sealed record Visit(
        [Required, StringLength(48, MinimumLength = 48)] string Code,
        [Required, StringLength(200)] string VisitorName,
        DateTimeOffset At);

    private IActionResult ToActionResult<T>(PublicServiceResult<T> result) =>
        result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { message = result.ErrorMessage });

    [HttpGet("doctors"), AllowAnonymous]
    public async Task<IActionResult> Doctors(CancellationToken ct) =>
        Ok(await publicServices.GetDoctorsAsync(ct));

    [HttpPost("doctors"), Authorize(Policy = AppPermissions.StaffUpdate)]
    public async Task<IActionResult> SaveDoctor(DoctorInput x, CancellationToken ct) =>
        ToActionResult(await publicServices.SaveDoctorAsync(
            new SavePublicDoctorRequest(x.UserId, x.Specialty, x.StartHour, x.EndHour), ct));

    [HttpPost("register"), AllowAnonymous]
    public async Task<IActionResult> Register(Registration x, CancellationToken ct) =>
        ToActionResult(await publicServices.RegisterAsync(
            new PublicRegistrationRequest(x.UserName, x.Password, x.FullName, x.Phone, x.Birth, x.Sex, x.ActivationCode), ct));

    [HttpPost("activation/{id:int}"), Authorize(Policy = AppPermissions.PatientsRegister)]
    public async Task<IActionResult> Activation(int id, CancellationToken ct) =>
        ToActionResult(await publicServices.IssueActivationAsync(id, ct));

    [HttpPost("book"), Authorize(Policy = AppPermissions.PortalAppointmentsRead)]
    public async Task<IActionResult> Book(Booking x, CancellationToken ct) =>
        ToActionResult(await publicServices.BookAsync(
            Guid.Parse(current.UserId!),
            new PublicBookingRequest(x.DoctorId, x.At),
            ct));

    [HttpPost("visit-code/{id:int}"), Authorize(Policy = AppPermissions.BedsAssign)]
    public async Task<IActionResult> VisitCode(int id, CancellationToken ct) =>
        ToActionResult(await publicServices.IssueVisitCodeAsync(id, ct));

    [HttpPost("visit"), AllowAnonymous]
    public async Task<IActionResult> VisitBook(Visit x, CancellationToken ct) =>
        ToActionResult(await publicServices.BookVisitAsync(
            new PublicVisitRequest(x.Code, x.VisitorName, x.At), ct));

    [HttpPost("verify-pass/{id:guid}"), Authorize(Policy = AppPermissions.BedsAssign)]
    public async Task<IActionResult> Verify(Guid id, CancellationToken ct) =>
        ToActionResult(await publicServices.VerifyVisitPassAsync(id, ct));
}
