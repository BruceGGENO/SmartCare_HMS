using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartCare.API.Data;
using SmartCare.API.Helpers;
using SmartCare.API.Models.Requests;
using SmartCare.API.Models.Responses;

namespace SmartCare.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class WaitingController : ControllerBase
{
    private readonly ApiContext _context;

    public WaitingController(ApiContext context) => _context = context;

    [HttpGet("queue")]
    [Authorize(Policy = AppPermissions.WaitingRead)]
    public async Task<IActionResult> Queue([FromQuery] string? department, [FromQuery] string? station, CancellationToken ct)
    {
        var scopedDepartment = await ControllerHelper.ResolveScopedDepartmentAsync(_context, User, ct);
        var effectiveDept = scopedDepartment ?? (string.IsNullOrWhiteSpace(department) ? null : department.Trim());
        var stationFilter = string.IsNullOrWhiteSpace(station) ? null : station.Trim();

        var activeStatuses = new[] { "CheckedIn", "InQueue", "Called" };
        var list = await (
            from a in _context.Appointment
            join p in _context.Patient on a.PatientId equals p.PatientId
            join u in _context.User on a.DoctorUserId equals u.UserId
            where activeStatuses.Contains(a.Status)
               && (effectiveDept == null || a.Department == effectiveDept)
               && (stationFilter == null || a.QueueStation == stationFilter)
            orderby a.QueueEnteredAtUtc ?? a.ScheduledAtUtc
            select new WaitingQueueItemResponse
            {
                AppointmentId = a.AppointmentId,
                PublicId = a.PublicId,
                PatientId = a.PatientId,
                PatientName = p.FullName,
                PatientMrn = p.Mrn,
                DoctorUserId = a.DoctorUserId,
                DoctorName = u.DisplayName,
                Department = a.Department,
                ScheduledAtUtc = DateTime.SpecifyKind(a.ScheduledAtUtc, DateTimeKind.Utc),
                Status = a.Status,
                CheckInCode = a.CheckInCode.Trim(),
                QueueStation = a.QueueStation,
                QueueEnteredAtUtc = a.QueueEnteredAtUtc.HasValue ? DateTime.SpecifyKind(a.QueueEnteredAtUtc.Value, DateTimeKind.Utc) : null,
                CalledAtUtc = a.CalledAtUtc.HasValue ? DateTime.SpecifyKind(a.CalledAtUtc.Value, DateTimeKind.Utc) : null
            }).ToListAsync(ct);

        return Ok(list);
    }

    [HttpPost("appointments/{id:int}/enter")]
    [Authorize(Policy = AppPermissions.WaitingManage)]
    public async Task<IActionResult> Enter(int id, [FromBody] EnterWaitingQueueRequest? request, CancellationToken ct)
    {
        var appt = await _context.Appointment.FindAsync([id], ct);
        if (appt == null) return Conflict(new ApiMessageResponse { Message = "Appointment not found." });
        if (appt.Status is not ("CheckedIn" or "InQueue" or "Called"))
            return Conflict(new ApiMessageResponse { Message = "Patient must be checked in before joining the queue." });

        appt.Status = "InQueue";
        appt.QueueStation = string.IsNullOrWhiteSpace(request?.Station) ? "Triage" : request.Station.Trim();
        appt.QueueEnteredAtUtc ??= DateTime.UtcNow;
        appt.CalledAtUtc = null;
        await _context.SaveChangesAsync(ct);

        await ControllerHelper.LogAuditAsync(_context, "Waiting.Enter", "Appointment", id.ToString(), User, "Success", ct);
        return Ok(await GetQueueItemAsync(id, ct));
    }

    [HttpPost("appointments/{id:int}/call")]
    [Authorize(Policy = AppPermissions.WaitingManage)]
    public async Task<IActionResult> Call(int id, CancellationToken ct)
    {
        var appt = await _context.Appointment.FindAsync([id], ct);
        if (appt == null) return Conflict(new ApiMessageResponse { Message = "Appointment not found." });
        if (appt.Status is not ("CheckedIn" or "InQueue"))
            return Conflict(new ApiMessageResponse { Message = "Appointment is not waiting to be called." });

        appt.Status = "Called";
        appt.CalledAtUtc = DateTime.UtcNow;
        appt.QueueStation ??= "Doctor";
        await _context.SaveChangesAsync(ct);

        await ControllerHelper.LogAuditAsync(_context, "Waiting.Call", "Appointment", id.ToString(), User, "Success", ct);
        return Ok(await GetQueueItemAsync(id, ct));
    }

    private async Task<WaitingQueueItemResponse?> GetQueueItemAsync(int id, CancellationToken ct) =>
        await (
            from a in _context.Appointment
            join p in _context.Patient on a.PatientId equals p.PatientId
            join u in _context.User on a.DoctorUserId equals u.UserId
            where a.AppointmentId == id
            select new WaitingQueueItemResponse
            {
                AppointmentId = a.AppointmentId,
                PublicId = a.PublicId,
                PatientId = a.PatientId,
                PatientName = p.FullName,
                PatientMrn = p.Mrn,
                DoctorUserId = a.DoctorUserId,
                DoctorName = u.DisplayName,
                Department = a.Department,
                ScheduledAtUtc = DateTime.SpecifyKind(a.ScheduledAtUtc, DateTimeKind.Utc),
                Status = a.Status,
                CheckInCode = a.CheckInCode.Trim(),
                QueueStation = a.QueueStation,
                QueueEnteredAtUtc = a.QueueEnteredAtUtc.HasValue ? DateTime.SpecifyKind(a.QueueEnteredAtUtc.Value, DateTimeKind.Utc) : null,
                CalledAtUtc = a.CalledAtUtc.HasValue ? DateTime.SpecifyKind(a.CalledAtUtc.Value, DateTimeKind.Utc) : null
            }).FirstOrDefaultAsync(ct);
}
