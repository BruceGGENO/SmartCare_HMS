using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartCare.API.Data;
using SmartCare.API.Helpers;
using SmartCare.API.Models.Responses;

namespace SmartCare.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class PortalController : ControllerBase
{
    private readonly ApiContext _context;

    public PortalController(ApiContext context) => _context = context;

    [HttpGet("appointments")]
    [Authorize(Policy = AppPermissions.PortalAppointmentsRead)]
    public async Task<IActionResult> MyAppointments(CancellationToken ct)
    {
        var patientId = await RequirePatientIdAsync(ct);
        if (patientId == null)
            return NotFound(new ApiMessageResponse { Message = "No patient record is linked to this account." });

        return Ok(await GetPatientAppointmentsAsync(patientId.Value, ct));
    }

    [HttpGet("appointments/{id:int}")]
    [Authorize(Policy = AppPermissions.PortalAppointmentsRead)]
    public async Task<IActionResult> AppointmentDetails(int id, CancellationToken ct)
    {
        var patientId = await RequirePatientIdAsync(ct);
        if (patientId == null) return NotFound();

        var item = (await GetPatientAppointmentsAsync(patientId.Value, ct)).FirstOrDefault(a => a.Id == id);
        if (item == null)
        {
            if (await _context.Appointment.AnyAsync(a => a.AppointmentId == id, ct))
                return Forbid();
            return NotFound();
        }
        return Ok(item);
    }

    [HttpGet("history")]
    [Authorize(Policy = AppPermissions.PortalHistoryRead)]
    public async Task<IActionResult> History(CancellationToken ct)
    {
        var patientId = await RequirePatientIdAsync(ct);
        if (patientId == null)
            return NotFound(new ApiMessageResponse { Message = "No patient record is linked to this account." });

        var appointments = await GetPatientAppointmentsAsync(patientId.Value, ct);
        var notes = await _context.ReleasedClinicalNote
            .Where(n => n.PatientId == patientId.Value)
            .OrderByDescending(n => n.CreatedAtUtc)
            .Select(n => new ReleasedNoteResponse
            {
                NoteId = n.NoteId,
                CreatedAtUtc = n.CreatedAtUtc,
                AuthorName = n.AuthorName,
                Body = n.Body
            }).ToListAsync(ct);

        var prescriptions = await (
            from pr in _context.Prescription
            join p in _context.Patient on pr.PatientId equals p.PatientId
            join d in _context.Drug on pr.DrugId equals d.DrugId
            where pr.PatientId == patientId.Value
            orderby pr.PrescribedAtUtc descending
            select new PrescriptionResponse
            {
                PrescriptionId = pr.PrescriptionId,
                PatientId = pr.PatientId,
                PatientName = p.FullName,
                PatientMrn = p.Mrn,
                DrugId = pr.DrugId,
                DrugCode = d.Code,
                DrugName = d.Name,
                Strength = d.Strength,
                Dose = pr.Dose,
                Quantity = pr.Quantity,
                PrescribedByUserId = pr.PrescribedByUserId,
                Status = pr.Status,
                PrescribedAtUtc = pr.PrescribedAtUtc,
                DispensedAtUtc = pr.DispensedAtUtc,
                DispensedByUserId = pr.DispensedByUserId
            }).ToListAsync(ct);

        return Ok(new PortalHistoryResponse
        {
            Appointments = appointments,
            Notes = notes,
            Prescriptions = prescriptions
        });
    }

    [HttpGet("packages")]
    [Authorize(Policy = AppPermissions.PortalPackagesRead)]
    public async Task<IActionResult> Packages(CancellationToken ct)
    {
        var patientId = await RequirePatientIdAsync(ct);
        if (patientId == null)
            return NotFound(new ApiMessageResponse { Message = "No patient record is linked to this account." });

        var list = await _context.TreatmentPackage
            .Where(t => t.PatientId == patientId.Value)
            .OrderByDescending(t => t.PackagePurchaseId)
            .Select(t => new PackageBalanceResponse
            {
                PackagePurchaseId = t.PackagePurchaseId,
                Name = t.Name,
                SessionsPurchased = t.SessionsPurchased,
                SessionsConsumed = t.SessionsConsumed
            }).ToListAsync(ct);

        return Ok(list);
    }

    private async Task<int?> RequirePatientIdAsync(CancellationToken ct)
    {
        var userId = ControllerHelper.GetUserId(User);
        if (userId == null) return null;
        return await _context.Patient
            .Where(p => p.UserId == userId.Value)
            .Select(p => (int?)p.PatientId)
            .FirstOrDefaultAsync(ct);
    }

    private async Task<List<AppointmentResponse>> GetPatientAppointmentsAsync(int patientId, CancellationToken ct) =>
        await (
            from a in _context.Appointment
            join p in _context.Patient on a.PatientId equals p.PatientId
            join u in _context.User on a.DoctorUserId equals u.UserId
            where a.PatientId == patientId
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
                CheckInCode = a.CheckInCode.Trim(),
                CheckedInAtUtc = a.QueueEnteredAtUtc.HasValue ? DateTime.SpecifyKind(a.QueueEnteredAtUtc.Value, DateTimeKind.Utc) : null,
                CalledAtUtc = a.CalledAtUtc.HasValue ? DateTime.SpecifyKind(a.CalledAtUtc.Value, DateTimeKind.Utc) : null,
                CompletedAtUtc = a.CompletedAtUtc.HasValue ? DateTime.SpecifyKind(a.CompletedAtUtc.Value, DateTimeKind.Utc) : null
            }).ToListAsync(ct);
}
