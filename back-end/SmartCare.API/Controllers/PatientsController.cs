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
[Authorize]
public class PatientsController : ControllerBase
{
    private readonly ApiContext _context;

    public PatientsController(ApiContext context) => _context = context;

    [HttpGet]
    [Authorize(Policy = AppPermissions.PatientsRead)]
    public async Task<IActionResult> Search([FromQuery] string? q, [FromQuery] int? page, [FromQuery] int? pageSize, [FromQuery] bool activeConsultation, CancellationToken ct)
    {
        var department = await ControllerHelper.ResolveScopedDepartmentAsync(_context, User, ct);
        var query = _context.Patient.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim();
            query = query.Where(p =>
                p.Mrn.Contains(term) ||
                p.FullName.Contains(term) ||
                (p.Phone != null && p.Phone.Contains(term)));
        }

        if (!string.IsNullOrWhiteSpace(department))
        {
            var activeStatuses = new[] { "Booked", "CheckedIn", "InQueue", "Called" };
            query = query.Where(p => _context.Appointment.Any(a =>
                a.PatientId == p.PatientId &&
                a.Department == department &&
                activeStatuses.Contains(a.Status)));
        }

        if (activeConsultation)
            query = query.Where(p => _context.Appointment.Any(a => a.PatientId == p.PatientId && a.Status == "Called" && (department == null || a.Department == department)));

        var projected = query
            .OrderBy(p => p.FullName)
            .ThenBy(p => p.PatientId)
            .Select(p => new PatientResponse
            {
                PatientId = p.PatientId,
                UserId = p.UserId,
                Mrn = p.Mrn,
                FullName = p.FullName,
                DateOfBirth = p.DateOfBirth,
                Phone = p.Phone,
                Sex = p.Sex,
                CreatedAtUtc = p.CreatedAtUtc
            });

        return Ok(await ControllerHelper.QueryPageAsync(projected, Response, page, pageSize, ct, unpagedLimit: activeConsultation ? null : 100));
    }

    [HttpGet("icd")]
    [Authorize(Policy = AppPermissions.PatientsIcdRead)]
    public async Task<IActionResult> SearchIcd([FromQuery] string? q, CancellationToken ct)
    {
        var query = _context.IcdCode.AsQueryable();
        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim();
            query = query.Where(c => c.Code.Contains(term) || c.Description.Contains(term));
        }

        var list = await query
            .OrderBy(c => c.Code)
            .Take(50)
            .Select(c => new IcdCodeResponse { Code = c.Code, Description = c.Description })
            .ToListAsync(ct);

        return Ok(list);
    }

    [HttpGet("{id:int}")]
    [Authorize(Policy = AppPermissions.PatientsRead)]
    public async Task<IActionResult> GetById(int id, CancellationToken ct)
    {
        var p = await _context.Patient.FindAsync([id], ct);
        if (p == null) return NotFound();

        return Ok(new PatientResponse
        {
            PatientId = p.PatientId,
            UserId = p.UserId,
            Mrn = p.Mrn,
            FullName = p.FullName,
            DateOfBirth = p.DateOfBirth,
            Phone = p.Phone,
            Sex = p.Sex,
            CreatedAtUtc = p.CreatedAtUtc
        });
    }

    [HttpPost]
    [Authorize(Policy = AppPermissions.PatientsRegister)]
    public async Task<IActionResult> Register([FromBody] RegisterPatientRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Mrn) || string.IsNullOrWhiteSpace(request.FullName))
            return BadRequest(new ApiMessageResponse { Message = "MRN and Full Name are required." });

        var mrn = request.Mrn.Trim();
        var existing = await _context.Patient.FirstOrDefaultAsync(p => p.Mrn == mrn, ct);
        if (existing != null)
        {
            return Conflict(new DuplicateMrnResponse
            {
                ExistingPatient = new PatientResponse
                {
                    PatientId = existing.PatientId,
                    UserId = existing.UserId,
                    Mrn = existing.Mrn,
                    FullName = existing.FullName,
                    DateOfBirth = existing.DateOfBirth,
                    Phone = existing.Phone,
                    Sex = existing.Sex,
                    CreatedAtUtc = existing.CreatedAtUtc
                }
            });
        }

        var patient = new Patient
        {
            UserId = request.UserId,
            Mrn = mrn,
            FullName = request.FullName.Trim(),
            DateOfBirth = request.DateOfBirth,
            Phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim(),
            Sex = string.IsNullOrWhiteSpace(request.Sex) ? null : request.Sex.Trim(),
            CreatedAtUtc = DateTimeOffset.UtcNow
        };
        _context.Patient.Add(patient);
        await _context.SaveChangesAsync(ct);

        await ControllerHelper.LogAuditAsync(_context, "Patient.Register", "Patient", patient.PatientId.ToString(), User, "Success", ct);
        return CreatedAtAction(nameof(GetById), new { id = patient.PatientId }, new PatientResponse
        {
            PatientId = patient.PatientId,
            UserId = patient.UserId,
            Mrn = patient.Mrn,
            FullName = patient.FullName,
            DateOfBirth = patient.DateOfBirth,
            Phone = patient.Phone,
            Sex = patient.Sex,
            CreatedAtUtc = patient.CreatedAtUtc
        });
    }

    [HttpGet("{id:int}/allergies")]
    [Authorize(Policy = AppPermissions.PatientsClinicalRead)]
    public async Task<IActionResult> ListAllergies(int id, CancellationToken ct)
    {
        var list = await _context.PatientAllergy
            .Where(a => a.PatientId == id)
            .OrderByDescending(a => a.NotedAtUtc)
            .Select(a => new PatientAllergyResponse
            {
                AllergyId = a.AllergyId,
                PatientId = a.PatientId,
                Substance = a.Substance,
                Reaction = a.Reaction,
                Severity = a.Severity,
                NotedAtUtc = a.NotedAtUtc
            })
            .ToListAsync(ct);

        return Ok(list);
    }

    [HttpPost("{id:int}/allergies")]
    [Authorize(Policy = AppPermissions.PatientsClinicalWrite)]
    public async Task<IActionResult> AddAllergy(int id, [FromBody] AddPatientAllergyRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Substance))
            return BadRequest(new ApiMessageResponse { Message = "Substance is required." });

        if (!await _context.Patient.AnyAsync(p => p.PatientId == id, ct))
            return NotFound();

        var allergy = new PatientAllergy
        {
            PatientId = id,
            Substance = request.Substance.Trim(),
            Reaction = string.IsNullOrWhiteSpace(request.Reaction) ? null : request.Reaction.Trim(),
            Severity = string.IsNullOrWhiteSpace(request.Severity) ? null : request.Severity.Trim(),
            NotedAtUtc = DateTimeOffset.UtcNow
        };
        _context.PatientAllergy.Add(allergy);
        await _context.SaveChangesAsync(ct);

        await ControllerHelper.LogAuditAsync(_context, "Patient.AddAllergy", "Patient", id.ToString(), User, "Success", ct);
        return Created(string.Empty, new PatientAllergyResponse
        {
            AllergyId = allergy.AllergyId,
            PatientId = allergy.PatientId,
            Substance = allergy.Substance,
            Reaction = allergy.Reaction,
            Severity = allergy.Severity,
            NotedAtUtc = allergy.NotedAtUtc
        });
    }

    [HttpGet("{id:int}/diagnoses")]
    [Authorize(Policy = AppPermissions.PatientsClinicalRead)]
    public async Task<IActionResult> ListDiagnoses(int id, CancellationToken ct)
    {
        var list = await (
            from d in _context.PatientDiagnosis
            join icd in _context.IcdCode on d.IcdCode equals icd.Code
            where d.PatientId == id
            orderby d.DiagnosedAtUtc descending
            select new PatientDiagnosisResponse
            {
                DiagnosisId = d.DiagnosisId,
                PatientId = d.PatientId,
                IcdCode = d.IcdCode,
                IcdDescription = icd.Description,
                Notes = d.Notes,
                DiagnosedByUserId = d.DiagnosedByUserId,
                DiagnosedAtUtc = d.DiagnosedAtUtc
            }).ToListAsync(ct);

        return Ok(list);
    }

    [HttpPost("{id:int}/diagnoses")]
    [Authorize(Policy = AppPermissions.PatientsClinicalWrite)]
    public async Task<IActionResult> AddDiagnosis(int id, [FromBody] AddPatientDiagnosisRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.IcdCode))
            return BadRequest(new ApiMessageResponse { Message = "ICD code is required." });

        if (!await _context.Patient.AnyAsync(p => p.PatientId == id, ct))
            return NotFound();

        var icd = await _context.IcdCode.FirstOrDefaultAsync(c => c.Code == request.IcdCode.Trim(), ct);
        if (icd == null)
            return BadRequest(new ApiMessageResponse { Message = "Unknown ICD-10 code." });

        var diag = new PatientDiagnosis
        {
            PatientId = id,
            IcdCode = icd.Code,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            DiagnosedByUserId = ControllerHelper.GetUserId(User),
            DiagnosedAtUtc = DateTimeOffset.UtcNow
        };
        _context.PatientDiagnosis.Add(diag);
        await _context.SaveChangesAsync(ct);

        await ControllerHelper.LogAuditAsync(_context, "Patient.AddDiagnosis", "Patient", id.ToString(), User, "Success", ct);
        return Created(string.Empty, new PatientDiagnosisResponse
        {
            DiagnosisId = diag.DiagnosisId,
            PatientId = diag.PatientId,
            IcdCode = diag.IcdCode,
            IcdDescription = icd.Description,
            Notes = diag.Notes,
            DiagnosedByUserId = diag.DiagnosedByUserId,
            DiagnosedAtUtc = diag.DiagnosedAtUtc
        });
    }
}
