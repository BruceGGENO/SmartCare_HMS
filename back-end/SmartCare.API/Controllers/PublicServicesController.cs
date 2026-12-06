using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using SmartCare.API.Data;
using SmartCare.API.Helpers;
using SmartCare.API.Models;

namespace SmartCare.API.Controllers;

[ApiController]
[Route("api/public-services")]
[EnableRateLimiting("public-services")]
public class PublicServicesController : ControllerBase
{
    private readonly ApiContext _context;

    public PublicServicesController(ApiContext context) => _context = context;

    public record DoctorInput(Guid UserId, [Required, StringLength(100)] string Specialty, [Range(0, 23)] int StartHour, [Range(1, 24)] int EndHour);
    public record Registration(
        [Required, StringLength(100, MinimumLength = 3)] string UserName,
        [Required, StringLength(128, MinimumLength = 12)] string Password,
        [StringLength(200)] string? FullName,
        [StringLength(30)] string? Phone,
        DateTime? Birth,
        [StringLength(20)] string? Sex,
        [StringLength(48)] string? ActivationCode);
    public record Booking(Guid DoctorId, DateTimeOffset At);
    public record Visit(
        [StringLength(48)] string? Code,
        [StringLength(200)] string? PatientName,
        [StringLength(30)] string? PatientPhone,
        DateOnly? PatientDob,
        [Required, StringLength(200)] string VisitorName,
        DateTimeOffset At);

    [HttpGet("doctors"), AllowAnonymous]
    public async Task<IActionResult> Doctors(CancellationToken ct)
    {
        var list = await (
            from p in _context.DoctorProfile
            join u in _context.User on p.UserId equals u.UserId
            join s in _context.Staff on u.UserId equals s.UserId
            join d in _context.Department on s.DepartmentId equals d.DepartmentId
            where u.IsActive && s.IsActive && d.IsActive
            orderby d.Name, u.DisplayName
            select new
            {
                u.UserId,
                Name = u.DisplayName,
                Department = d.Name,
                p.Specialty,
                p.StartHour,
                p.EndHour
            }).ToListAsync(ct);

        return Ok(list);
    }

    [HttpPost("doctors"), Authorize(Policy = AppPermissions.StaffUpdate)]
    public async Task<IActionResult> SaveDoctor(DoctorInput x, CancellationToken ct)
    {
        if (x.EndHour <= x.StartHour)
            return BadRequest(new { message = "End hour must be after start hour." });

        var profile = await _context.DoctorProfile.FindAsync([x.UserId], ct);
        if (profile == null)
        {
            _context.DoctorProfile.Add(new DoctorProfile
            {
                UserId = x.UserId,
                Specialty = x.Specialty.Trim(),
                StartHour = x.StartHour,
                EndHour = x.EndHour
            });
        }
        else
        {
            profile.Specialty = x.Specialty.Trim();
            profile.StartHour = x.StartHour;
            profile.EndHour = x.EndHour;
        }
        await _context.SaveChangesAsync(ct);
        return Ok(new { message = "Doctor schedule saved." });
    }

    [HttpPost("register"), AllowAnonymous]
    public async Task<IActionResult> Register(Registration x, CancellationToken ct)
    {
        var userName = x.UserName.Trim();
        if (await _context.User.AnyAsync(u => u.UserName == userName, ct))
            return Conflict(new { message = "Username is already taken." });

        await using var tx = await _context.Database.BeginTransactionAsync(ct);

        var (hash, salt) = SecurityHelper.HashPassword(x.Password);
        var user = new User
        {
            UserId = Guid.NewGuid(),
            UserName = userName,
            DisplayName = string.IsNullOrWhiteSpace(x.FullName) ? userName : x.FullName.Trim(),
            PasswordHash = hash,
            PasswordSalt = salt,
            IsActive = true,
            SessionVersion = 1,
            CreatedAtUtc = DateTimeOffset.UtcNow
        };
        _context.User.Add(user);
        _context.UserRole.Add(new UserRole { UserId = user.UserId, RoleName = "Patient" });

        Patient? patient = null;
        if (!string.IsNullOrWhiteSpace(x.ActivationCode))
        {
            var codeHash = SecurityHelper.Sha256Hex(x.ActivationCode.Trim());
            var act = await _context.PatientActivation.FirstOrDefaultAsync(a => a.CodeHash == codeHash && !a.Used && a.Expires > DateTime.UtcNow, ct);
            if (act == null)
                return BadRequest(new { message = "Invalid or expired activation code." });

            act.Used = true;
            patient = await _context.Patient.FindAsync([act.PatientId], ct);
            if (patient != null) patient.UserId = user.UserId;
        }
        else
        {
            patient = new Patient
            {
                UserId = user.UserId,
                Mrn = $"SC-{Guid.NewGuid():N}"[..19].ToUpperInvariant(),
                FullName = user.DisplayName,
                DateOfBirth = x.Birth.HasValue ? DateOnly.FromDateTime(x.Birth.Value) : null,
                Phone = string.IsNullOrWhiteSpace(x.Phone) ? null : x.Phone.Trim(),
                Sex = string.IsNullOrWhiteSpace(x.Sex) ? null : x.Sex.Trim(),
                CreatedAtUtc = DateTimeOffset.UtcNow
            };
            _context.Patient.Add(patient);
        }

        await _context.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return Ok(new { user.UserId, patientId = patient?.PatientId, mrn = patient?.Mrn });
    }

    [HttpPost("activation/{id:int}"), Authorize(Policy = AppPermissions.PatientsRegister)]
    public async Task<IActionResult> Activation(int id, CancellationToken ct)
    {
        if (!await _context.Patient.AnyAsync(p => p.PatientId == id, ct))
            return NotFound(new { message = "Patient not found." });

        var rawCode = Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
        _context.PatientActivation.Add(new PatientActivation
        {
            CodeHash = SecurityHelper.Sha256Hex(rawCode),
            PatientId = id,
            Expires = DateTime.UtcNow.AddDays(3),
            Used = false
        });
        await _context.SaveChangesAsync(ct);
        return Ok(new { code = rawCode });
    }

    [HttpPost("book"), Authorize(Policy = AppPermissions.PortalAppointmentsRead)]
    public async Task<IActionResult> Book(Booking x, CancellationToken ct)
    {
        var userId = ControllerHelper.GetUserId(User);
        if (userId == null) return Unauthorized();

        var patient = await _context.Patient.FirstOrDefaultAsync(p => p.UserId == userId.Value, ct);
        if (patient == null) return NotFound(new { message = "No patient profile linked to this account." });

        var doctorInfo = await (
            from p in _context.DoctorProfile
            join s in _context.Staff on p.UserId equals s.UserId
            join d in _context.Department on s.DepartmentId equals d.DepartmentId
            where p.UserId == x.DoctorId && s.IsActive && d.IsActive
            select new { Department = d.Name, p.StartHour, p.EndHour }
        ).FirstOrDefaultAsync(ct);

        if (doctorInfo == null)
            return BadRequest(new { message = "Selected doctor is not available for booking." });

        var scheduledUtc = x.At.UtcDateTime;
        if (scheduledUtc <= DateTime.UtcNow)
            return BadRequest(new { message = "Appointment must be in the future." });

        var conflict = await _context.Appointment.AnyAsync(a =>
            a.DoctorUserId == x.DoctorId &&
            a.Status != "Cancelled" &&
            a.ScheduledAtUtc == scheduledUtc, ct);
        if (conflict)
            return Conflict(new { message = "This time slot is already booked." });

        var appt = new Appointment
        {
            PublicId = Guid.NewGuid(),
            PatientId = patient.PatientId,
            DoctorUserId = x.DoctorId,
            Department = doctorInfo.Department,
            ScheduledAtUtc = scheduledUtc,
            Status = "Booked",
            CheckInCode = SecurityHelper.GenerateCheckInCode(),
            CreatedAtUtc = DateTimeOffset.UtcNow
        };
        _context.Appointment.Add(appt);
        await _context.SaveChangesAsync(ct);

        return Ok(new { appointmentId = appt.AppointmentId, code = appt.CheckInCode, checkInCode = appt.CheckInCode });
    }

    [HttpPost("visit-code/{id:int}"), Authorize(Policy = AppPermissions.BedsAssign)]
    public async Task<IActionResult> VisitCode(int id, CancellationToken ct)
    {
        if (!await _context.Admission.AnyAsync(a => a.AdmissionId == id && a.Status == "Admitted", ct))
            return NotFound(new { message = "Active admission not found." });

        var rawCode = Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
        _context.VisitAuthorization.Add(new VisitAuthorization
        {
            CodeHash = SecurityHelper.Sha256Hex(rawCode),
            AdmissionId = id,
            Expires = DateTime.UtcNow.AddDays(2),
            Used = false
        });
        await _context.SaveChangesAsync(ct);
        return Ok(new { code = rawCode });
    }

    [HttpPost("visit"), AllowAnonymous]
    public async Task<IActionResult> VisitBook(Visit x, CancellationToken ct)
    {
        int admissionId;
        string? wardName = null;

        if (!string.IsNullOrWhiteSpace(x.PatientPhone) || !string.IsNullOrWhiteSpace(x.PatientName))
        {
            var normalizedPhone = string.IsNullOrWhiteSpace(x.PatientPhone)
                ? null
                : x.PatientPhone.Trim().Replace(" ", "").Replace("-", "");
            var normalizedName = string.IsNullOrWhiteSpace(x.PatientName)
                ? null
                : x.PatientName.Trim().ToLower();

            var matches = await (
                from a in _context.Admission
                join p in _context.Patient on a.PatientId equals p.PatientId
                join b in _context.Bed on a.BedId equals b.BedId
                join w in _context.Ward on b.WardId equals w.WardId
                where a.Status == "Admitted"
                   && (normalizedPhone == null || (p.Phone ?? "").Replace(" ", "").Replace("-", "") == normalizedPhone)
                   && (normalizedName == null || p.FullName.ToLower() == normalizedName)
                   && (x.PatientDob == null || p.DateOfBirth == x.PatientDob)
                select new { a.AdmissionId, WardName = w.Name }
            ).Take(2).ToListAsync(ct);

            if (matches.Count == 0)
                return BadRequest(new { message = "No admitted patient found matching those details." });

            if (matches.Count > 1)
                return Conflict(new { message = "Multiple admitted patients share that name. Please also enter the patient's phone number or date of birth." });

            var activeAdmission = matches[0];

            admissionId = activeAdmission.AdmissionId;
            wardName = activeAdmission.WardName;
        }
        else if (!string.IsNullOrWhiteSpace(x.Code))
        {
            var hash = SecurityHelper.Sha256Hex(x.Code.Trim());
            var auth = await _context.VisitAuthorization.FirstOrDefaultAsync(v => v.CodeHash == hash && !v.Used && v.Expires > DateTime.UtcNow, ct);
            if (auth == null)
                return BadRequest(new { message = "Invalid or expired visitor code." });

            auth.Used = true;
            admissionId = auth.AdmissionId;
        }
        else
        {
            return BadRequest(new { message = "Patient phone number or visit code is required." });
        }

        var visitUtc = x.At.UtcDateTime;
        if (visitUtc.Date < DateTime.UtcNow.Date)
            return BadRequest(new { message = "Visit date cannot be in the past." });

        // Ward policy: maximum 2 active visitor passes per patient per day
        var dayCount = await _context.VisitorPass.CountAsync(v =>
            v.AdmissionId == admissionId &&
            v.VisitAt.Date == visitUtc.Date &&
            !v.Used, ct);
        if (dayCount >= 2)
            return Conflict(new { message = "This patient already has the maximum of 2 visitors scheduled for that day." });

        var pass = new VisitorPass
        {
            PassCode = Guid.NewGuid(),
            AdmissionId = admissionId,
            VisitorName = x.VisitorName.Trim(),
            VisitAt = visitUtc,
            Used = false
        };
        _context.VisitorPass.Add(pass);
        await _context.SaveChangesAsync(ct);

        // Return only the pass reference and ward name — never expose patient name, MRN, or clinical details
        return Ok(new { pass = pass.PassCode, passCode = pass.PassCode, pass.VisitorName, pass.VisitAt, wardName });
    }

    [HttpGet("passes"), Authorize(Policy = AppPermissions.BedsRead)]
    public async Task<IActionResult> Passes(CancellationToken ct)
    {
        var list = await (
            from v in _context.VisitorPass
            join a in _context.Admission on v.AdmissionId equals a.AdmissionId
            join p in _context.Patient on a.PatientId equals p.PatientId
            join b in _context.Bed on a.BedId equals b.BedId
            join w in _context.Ward on b.WardId equals w.WardId
            where a.Status == "Admitted"
            orderby v.Used ascending, v.VisitAt descending
            select new
            {
                v.PassCode,
                v.VisitorName,
                PatientName = p.FullName,
                WardName = w.Name,
                BedCode = b.Code,
                VisitAtUtc = DateTime.SpecifyKind(v.VisitAt, DateTimeKind.Utc),
                v.Used
            }).ToListAsync(ct);

        return Ok(list);
    }

    [HttpPost("verify-pass/{id:guid}"), Authorize(Policy = AppPermissions.BedsAssign)]
    public async Task<IActionResult> Verify(Guid id, CancellationToken ct)
    {
        var pass = await _context.VisitorPass.FindAsync([id], ct);
        if (pass == null || pass.Used)
            return Ok(new { accepted = false, message = "Invalid or already used visitor pass." });

        pass.Used = true;
        await _context.SaveChangesAsync(ct);
        return Ok(new { pass.PassCode, pass.VisitorName, pass.AdmissionId, accepted = true });
    }
}
