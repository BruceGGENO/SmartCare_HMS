using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartCare.API.Data;
using SmartCare.API.Helpers;
using SmartCare.API.Models;
using SmartCare.API.Models.Requests;
using SmartCare.API.Models.Responses;

namespace SmartCare.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Policy = AppPermissions.AppointmentsRead)]
public class AppointmentsController : ControllerBase
{
    private readonly ApiContext _context;

    public AppointmentsController(ApiContext context) => _context = context;

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] int? page, [FromQuery] int? pageSize, CancellationToken ct)
    {
        var isNurseOnly = User.IsInRole("Nurse")
            && !User.IsInRole("Super Admin")
            && !User.IsInRole("Hospital Admin")
            && !User.IsInRole("Doctor");

        Guid? doctorId = !isNurseOnly && ControllerHelper.HasPermission(User, AppPermissions.AppointmentsRead) && !ControllerHelper.HasPermission(User, AppPermissions.AppointmentsBook)
            ? ControllerHelper.GetUserId(User)
            : null;

        var department = isNurseOnly
            ? await ControllerHelper.ResolveScopedDepartmentAsync(_context, User, ct)
            : null;

        var query =
            from a in _context.Appointment
            join p in _context.Patient on a.PatientId equals p.PatientId
            join u in _context.User on a.DoctorUserId equals u.UserId
            where (doctorId == null || a.DoctorUserId == doctorId.Value)
               && (department == null || a.Department == department)
            orderby a.ScheduledAtUtc descending
            select new AppointmentResponse
            {
                Id = a.AppointmentId,
                PublicId = a.PublicId,
                PatientId = a.PatientId,
                PatientName = p.FullName,
                PatientMrn = p.Mrn,
                DoctorUserId = a.DoctorUserId,
                DoctorName = u.DisplayName,
                Department = a.Department,
                ScheduledAtUtc = DateTime.SpecifyKind(a.ScheduledAtUtc, DateTimeKind.Utc),
                Status = a.Status,
                CancelReason = a.CancelReason,
                CheckInCode = a.CheckInCode.Trim()
            };

        var list = await query.ToListAsync(ct);
        return Ok(ControllerHelper.ApplyPagination(list, Response, page, pageSize));
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id, CancellationToken ct)
    {
        var item = await MapAppointmentByIdAsync(id, ct);
        return item == null ? NotFound() : Ok(item);
    }

    [HttpGet("patients")]
    [Authorize(Policy = AppPermissions.AppointmentsPatientsRead)]
    public async Task<IActionResult> Patients(CancellationToken ct)
    {
        var list = await _context.Patient
            .OrderBy(p => p.FullName)
            .Select(p => new PatientListItemResponse
            {
                PatientId = p.PatientId,
                Mrn = p.Mrn,
                FullName = p.FullName
            })
            .ToListAsync(ct);
        return Ok(list);
    }

    [HttpGet("doctors")]
    [Authorize(Policy = AppPermissions.AppointmentsDoctorsRead)]
    public async Task<IActionResult> Doctors(CancellationToken ct)
    {
        var list = await (
            from u in _context.User
            join ur in _context.UserRole on u.UserId equals ur.UserId
            where ur.RoleName == "Doctor" && u.IsActive
            orderby u.DisplayName
            select new DoctorListItemResponse
            {
                UserId = u.UserId,
                DisplayName = u.DisplayName
            }).ToListAsync(ct);
        return Ok(list);
    }

    [HttpPost]
    [Authorize(Policy = AppPermissions.AppointmentsBook)]
    public async Task<IActionResult> Book([FromBody] BookAppointmentRequest request, CancellationToken ct)
    {
        if (request.PatientId <= 0 || request.DoctorUserId == Guid.Empty || string.IsNullOrWhiteSpace(request.Department))
            return BadRequest(new ApiMessageResponse { Message = "Patient, doctor, and department are required." });

        var scheduledUtc = request.ScheduledAtUtc.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(request.ScheduledAtUtc, DateTimeKind.Utc)
            : request.ScheduledAtUtc.ToUniversalTime();

        if (scheduledUtc <= DateTime.UtcNow)
            return BadRequest(new ApiMessageResponse { Message = "Appointment must be scheduled in the future." });

        if (!await _context.Patient.AnyAsync(p => p.PatientId == request.PatientId, ct))
            return BadRequest(new ApiMessageResponse { Message = "Patient not found." });

        var doctorExists = await (
            from u in _context.User
            join ur in _context.UserRole on u.UserId equals ur.UserId
            where u.UserId == request.DoctorUserId && ur.RoleName == "Doctor" && u.IsActive
            select u.UserId).AnyAsync(ct);
        if (!doctorExists)
            return BadRequest(new ApiMessageResponse { Message = "Selected doctor is invalid or inactive." });

        var hasConflict = await _context.Appointment.AnyAsync(a =>
            a.DoctorUserId == request.DoctorUserId &&
            a.Status != "Cancelled" &&
            a.ScheduledAtUtc == scheduledUtc, ct);
        if (hasConflict)
            return Conflict(new ApiMessageResponse { Message = "That time slot is already booked for this doctor." });

        var appointment = new Appointment
        {
            PublicId = Guid.NewGuid(),
            PatientId = request.PatientId,
            DoctorUserId = request.DoctorUserId,
            Department = request.Department.Trim(),
            ScheduledAtUtc = scheduledUtc,
            Status = "Booked",
            CheckInCode = SecurityHelper.GenerateCheckInCode(),
            CreatedAtUtc = DateTimeOffset.UtcNow
        };
        _context.Appointment.Add(appointment);
        await _context.SaveChangesAsync(ct);

        var created = await MapAppointmentByIdAsync(appointment.AppointmentId, ct);
        if (created != null)
            created.CheckInQrSvg = SecurityHelper.BuildCheckInQrSvg(created.PublicId.ToString());

        await ControllerHelper.LogAuditAsync(_context, "Appointment.Book", "Appointment", appointment.AppointmentId.ToString(), User, "Success", ct);
        return CreatedAtAction(nameof(GetById), new { id = appointment.AppointmentId }, created);
    }

    [HttpPut("{id:int}/reschedule")]
    [Authorize(Policy = AppPermissions.AppointmentsReschedule)]
    public async Task<IActionResult> Reschedule(int id, [FromBody] RescheduleAppointmentRequest request, CancellationToken ct)
    {
        var appt = await _context.Appointment.FindAsync([id], ct);
        if (appt == null) return NotFound();

        var scheduledUtc = request.ScheduledAtUtc.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(request.ScheduledAtUtc, DateTimeKind.Utc)
            : request.ScheduledAtUtc.ToUniversalTime();

        if (scheduledUtc <= DateTime.UtcNow)
            return BadRequest(new ApiMessageResponse { Message = "Appointment must be rescheduled to a future time." });

        var conflict = await _context.Appointment.AnyAsync(a =>
            a.AppointmentId != id &&
            a.DoctorUserId == appt.DoctorUserId &&
            a.Status != "Cancelled" &&
            a.ScheduledAtUtc == scheduledUtc, ct);
        if (conflict)
            return Conflict(new ApiMessageResponse { Message = "That time slot is already booked for this doctor." });

        appt.ScheduledAtUtc = scheduledUtc;
        await _context.SaveChangesAsync(ct);

        await ControllerHelper.LogAuditAsync(_context, "Appointment.Reschedule", "Appointment", id.ToString(), User, "Success", ct);
        return Ok(new ApiMessageResponse { Message = "Appointment rescheduled." });
    }

    [HttpPost("{id:int}/cancel")]
    [Authorize(Policy = AppPermissions.AppointmentsCancel)]
    public async Task<IActionResult> Cancel(int id, [FromBody] CancelAppointmentRequest request, CancellationToken ct)
    {
        var appt = await _context.Appointment.FindAsync([id], ct);
        if (appt == null) return NotFound();

        appt.Status = "Cancelled";
        appt.CancelReason = request.Reason?.Trim();
        await _context.SaveChangesAsync(ct);

        await ControllerHelper.LogAuditAsync(_context, "Appointment.Cancel", "Appointment", id.ToString(), User, "Success", ct);
        return Ok(new ApiMessageResponse { Message = "Appointment cancelled. The slot is free." });
    }

    [HttpPost("check-in")]
    [Authorize(Policy = AppPermissions.AppointmentsCheckIn)]
    public async Task<IActionResult> CheckIn([FromBody] CheckInRequest request, CancellationToken ct)
    {
        var raw = (request.Code ?? string.Empty).Trim();
        if (raw.Length is < 8 or > 30)
            return BadRequest(new ApiMessageResponse { Message = "Enter a valid phone number or 8-character check-in code." });

        var normalizedPhone = raw.Replace(" ", "").Replace("-", "");
        var upperCode = raw.ToUpperInvariant();

        var appt = await (
            from a in _context.Appointment
            join p in _context.Patient on a.PatientId equals p.PatientId
            where a.Status == "Booked"
               && (((p.Phone ?? "").Replace(" ", "").Replace("-", "") == normalizedPhone) || a.CheckInCode == upperCode)
            orderby a.ScheduledAtUtc ascending
            select a).FirstOrDefaultAsync(ct);

        if (appt == null)
            return NotFound(new ApiMessageResponse { Message = "No active booked appointment found for that phone number." });

        appt.Status = "CheckedIn";
        appt.QueueStation ??= "Registration";
        appt.QueueEnteredAtUtc ??= DateTime.UtcNow;
        await _context.SaveChangesAsync(ct);

        var item = await MapAppointmentByIdAsync(appt.AppointmentId, ct);
        await ControllerHelper.LogAuditAsync(_context, "Appointment.CheckIn", "Appointment", appt.AppointmentId.ToString(), User, "Success", ct);
        return Ok(item);
    }

    private async Task<AppointmentResponse?> MapAppointmentByIdAsync(int id, CancellationToken ct)
    {
        return await (
            from a in _context.Appointment
            join p in _context.Patient on a.PatientId equals p.PatientId
            join u in _context.User on a.DoctorUserId equals u.UserId
            where a.AppointmentId == id
            select new AppointmentResponse
            {
                Id = a.AppointmentId,
                PublicId = a.PublicId,
                PatientId = a.PatientId,
                PatientName = p.FullName,
                PatientMrn = p.Mrn,
                DoctorUserId = a.DoctorUserId,
                DoctorName = u.DisplayName,
                Department = a.Department,
                ScheduledAtUtc = DateTime.SpecifyKind(a.ScheduledAtUtc, DateTimeKind.Utc),
                Status = a.Status,
                CancelReason = a.CancelReason,
                CheckInCode = a.CheckInCode.Trim()
            }).FirstOrDefaultAsync(ct);
    }
}
