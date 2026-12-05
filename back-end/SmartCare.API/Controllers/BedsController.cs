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
public class BedsController : ControllerBase
{
    private readonly ApiContext _context;

    public BedsController(ApiContext context) => _context = context;

    [HttpGet("wards")]
    [Authorize(Policy = AppPermissions.BedsRead)]
    public async Task<IActionResult> Wards(CancellationToken ct)
    {
        var list = await _context.Ward
            .OrderBy(w => w.Name)
            .Select(w => new WardResponse { WardId = w.WardId, Name = w.Name, Code = w.Code })
            .ToListAsync(ct);
        return Ok(list);
    }

    [HttpGet]
    [Authorize(Policy = AppPermissions.BedsRead)]
    public async Task<IActionResult> Beds([FromQuery] int? wardId, CancellationToken ct)
    {
        var list = await (
            from b in _context.Bed
            join w in _context.Ward on b.WardId equals w.WardId
            where wardId == null || b.WardId == wardId.Value
            orderby w.Name, b.Code
            select new BedResponse
            {
                BedId = b.BedId,
                WardId = b.WardId,
                WardName = w.Name,
                Code = b.Code,
                Status = b.Status
            }).ToListAsync(ct);
        return Ok(list);
    }

    [HttpGet("admissions")]
    [Authorize(Policy = AppPermissions.BedsRead)]
    public async Task<IActionResult> Admissions([FromQuery] string? status, CancellationToken ct)
    {
        var list = await (
            from a in _context.Admission
            join p in _context.Patient on a.PatientId equals p.PatientId
            join b in _context.Bed on a.BedId equals b.BedId
            join w in _context.Ward on b.WardId equals w.WardId
            where string.IsNullOrWhiteSpace(status) || a.Status == status
            orderby a.AdmittedAtUtc descending
            select new AdmissionResponse
            {
                AdmissionId = a.AdmissionId,
                PatientId = a.PatientId,
                PatientName = p.FullName,
                PatientMrn = p.Mrn,
                BedId = a.BedId,
                BedCode = b.Code,
                WardName = w.Name,
                Status = a.Status,
                AdmittedAtUtc = a.AdmittedAtUtc,
                DischargedAtUtc = a.DischargedAtUtc
            }).ToListAsync(ct);
        return Ok(list);
    }

    [HttpGet("admissions/{id:int}")]
    [Authorize(Policy = AppPermissions.BedsRead)]
    public async Task<IActionResult> GetAdmission(int id, CancellationToken ct)
    {
        var item = await GetAdmissionByIdAsync(id, ct);
        return item == null ? NotFound() : Ok(item);
    }

    [HttpPost("admit")]
    [Authorize(Policy = AppPermissions.BedsAssign)]
    public async Task<IActionResult> Admit([FromBody] AdmitPatientRequest request, CancellationToken ct)
    {
        if (request.PatientId <= 0 || request.BedId <= 0)
            return BadRequest(new ApiMessageResponse { Message = "Patient and Bed are required." });

        await using var tx = await _context.Database.BeginTransactionAsync(ct);

        if (!await _context.Patient.AnyAsync(p => p.PatientId == request.PatientId, ct))
            return Conflict(new ApiMessageResponse { Message = "Patient not found." });

        if (await _context.Admission.AnyAsync(a => a.PatientId == request.PatientId && a.Status == "Admitted", ct))
            return Conflict(new ApiMessageResponse { Message = "Patient already has an active admission." });

        var bed = await _context.Bed.FindAsync([request.BedId], ct);
        if (bed == null) return Conflict(new ApiMessageResponse { Message = "Bed not found." });
        if (bed.Status != "Available") return Conflict(new ApiMessageResponse { Message = "Bed is not available." });

        bed.Status = "Occupied";
        var admission = new Admission
        {
            PatientId = request.PatientId,
            BedId = request.BedId,
            Status = "Admitted",
            AdmittedAtUtc = DateTimeOffset.UtcNow
        };
        _context.Admission.Add(admission);
        await _context.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var item = await GetAdmissionByIdAsync(admission.AdmissionId, ct);
        await ControllerHelper.LogAuditAsync(_context, "Beds.Admit", "Admission", admission.AdmissionId.ToString(), User, "Success", ct);
        return CreatedAtAction(nameof(GetAdmission), new { id = admission.AdmissionId }, item);
    }

    [HttpPost("admissions/{id:int}/transfer")]
    [Authorize(Policy = AppPermissions.BedsAssign)]
    public async Task<IActionResult> Transfer(int id, [FromBody] TransferAdmissionRequest request, CancellationToken ct)
    {
        if (request.NewBedId <= 0)
            return BadRequest(new ApiMessageResponse { Message = "New Bed ID is required." });

        await using var tx = await _context.Database.BeginTransactionAsync(ct);

        var admission = await _context.Admission.FindAsync([id], ct);
        if (admission == null || admission.Status != "Admitted")
            return Conflict(new ApiMessageResponse { Message = "Active admission not found." });

        var newBed = await _context.Bed.FindAsync([request.NewBedId], ct);
        if (newBed == null || newBed.Status != "Available")
            return Conflict(new ApiMessageResponse { Message = "Target bed is not available." });

        var oldBed = await _context.Bed.FindAsync([admission.BedId], ct);
        if (oldBed != null) oldBed.Status = "Available";

        newBed.Status = "Occupied";
        admission.BedId = newBed.BedId;
        await _context.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var item = await GetAdmissionByIdAsync(id, ct);
        await ControllerHelper.LogAuditAsync(_context, "Beds.Transfer", "Admission", id.ToString(), User, "Success", ct);
        return Ok(item);
    }

    [HttpPost("admissions/{id:int}/free")]
    [Authorize(Policy = AppPermissions.BedsAssign)]
    public async Task<IActionResult> Free(int id, CancellationToken ct)
    {
        await using var tx = await _context.Database.BeginTransactionAsync(ct);

        var admission = await _context.Admission.FindAsync([id], ct);
        if (admission == null || admission.Status != "Admitted")
            return Conflict(new ApiMessageResponse { Message = "Active admission not found." });

        admission.Status = "Discharged";
        admission.DischargedAtUtc = DateTimeOffset.UtcNow;

        var bed = await _context.Bed.FindAsync([admission.BedId], ct);
        if (bed != null) bed.Status = "Available";

        await _context.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var item = await GetAdmissionByIdAsync(id, ct);
        await ControllerHelper.LogAuditAsync(_context, "Beds.Free", "Admission", id.ToString(), User, "Success", ct);
        return Ok(item);
    }

    private async Task<AdmissionResponse?> GetAdmissionByIdAsync(int id, CancellationToken ct) =>
        await (
            from a in _context.Admission
            join p in _context.Patient on a.PatientId equals p.PatientId
            join b in _context.Bed on a.BedId equals b.BedId
            join w in _context.Ward on b.WardId equals w.WardId
            where a.AdmissionId == id
            select new AdmissionResponse
            {
                AdmissionId = a.AdmissionId,
                PatientId = a.PatientId,
                PatientName = p.FullName,
                PatientMrn = p.Mrn,
                BedId = a.BedId,
                BedCode = b.Code,
                WardName = w.Name,
                Status = a.Status,
                AdmittedAtUtc = a.AdmittedAtUtc,
                DischargedAtUtc = a.DischargedAtUtc
            }).FirstOrDefaultAsync(ct);
}
