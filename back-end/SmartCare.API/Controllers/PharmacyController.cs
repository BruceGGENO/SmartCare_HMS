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
public class PharmacyController : ControllerBase
{
    private readonly ApiContext _context;

    public PharmacyController(ApiContext context) => _context = context;

    [HttpGet("drugs")]
    [Authorize(Policy = AppPermissions.PharmacyRead)]
    public async Task<IActionResult> Drugs(CancellationToken ct)
    {
        var list = await _context.Drug
            .OrderBy(d => d.Name)
            .Select(d => new DrugResponse
            {
                DrugId = d.DrugId,
                Code = d.Code,
                Name = d.Name,
                Strength = d.Strength,
                StockQty = d.StockQty
            }).ToListAsync(ct);
        return Ok(list);
    }

    [HttpGet("prescriptions")]
    [Authorize(Policy = AppPermissions.PharmacyRead)]
    public async Task<IActionResult> Prescriptions([FromQuery] int? patientId, CancellationToken ct)
    {
        var list = await (
            from pr in _context.Prescription
            join p in _context.Patient on pr.PatientId equals p.PatientId
            join d in _context.Drug on pr.DrugId equals d.DrugId
            where patientId == null || pr.PatientId == patientId.Value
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
        return Ok(list);
    }

    [HttpGet("prescriptions/{id:int}")]
    [Authorize(Policy = AppPermissions.PharmacyRead)]
    public async Task<IActionResult> GetPrescription(int id, CancellationToken ct)
    {
        var item = await GetPrescriptionByIdAsync(id, ct);
        return item == null ? NotFound() : Ok(item);
    }

    [HttpPost("prescriptions")]
    [Authorize(Policy = AppPermissions.PharmacyPrescribe)]
    public async Task<IActionResult> Prescribe([FromBody] CreatePrescriptionRequest request, CancellationToken ct)
    {
        if (request.PatientId <= 0 || request.DrugId <= 0 || string.IsNullOrWhiteSpace(request.Dose) || request.Quantity <= 0)
            return BadRequest(new ApiMessageResponse { Message = "Patient, drug, dose, and positive quantity are required." });

        if (!await _context.Patient.AnyAsync(p => p.PatientId == request.PatientId, ct))
            return BadRequest(new ApiMessageResponse { Message = "Patient not found." });

        var drug = await _context.Drug.FindAsync([request.DrugId], ct);
        if (drug == null)
            return BadRequest(new ApiMessageResponse { Message = "Drug not found." });

        if (drug.StockQty < request.Quantity)
            return Conflict(new ApiMessageResponse { Message = $"Insufficient stock. Available: {drug.StockQty}." });

        var rx = new Prescription
        {
            PatientId = request.PatientId,
            DrugId = request.DrugId,
            Dose = request.Dose.Trim(),
            Quantity = request.Quantity,
            PrescribedByUserId = ControllerHelper.GetUserId(User),
            Status = "Active",
            PrescribedAtUtc = DateTimeOffset.UtcNow
        };
        _context.Prescription.Add(rx);
        await _context.SaveChangesAsync(ct);

        var created = await GetPrescriptionByIdAsync(rx.PrescriptionId, ct);
        await ControllerHelper.LogAuditAsync(_context, "Pharmacy.Prescribe", "Prescription", rx.PrescriptionId.ToString(), User, "Success", ct);
        return CreatedAtAction(nameof(GetPrescription), new { id = rx.PrescriptionId }, created);
    }

    [HttpPost("prescriptions/{id:int}/dispense")]
    [Authorize(Policy = AppPermissions.PharmacyDispense)]
    public async Task<IActionResult> Dispense(int id, CancellationToken ct)
    {
        await using var tx = await _context.Database.BeginTransactionAsync(ct);

        var rx = await _context.Prescription.FindAsync([id], ct);
        if (rx == null) return Conflict(new ApiMessageResponse { Message = "Prescription not found." });
        if (rx.Status != "Active") return Conflict(new ApiMessageResponse { Message = "Prescription is not active." });

        var drug = await _context.Drug.FindAsync([rx.DrugId], ct);
        if (drug == null || drug.StockQty < rx.Quantity)
            return Conflict(new ApiMessageResponse { Message = "Insufficient stock." });

        drug.StockQty -= rx.Quantity;
        rx.Status = "Dispensed";
        rx.DispensedAtUtc = DateTimeOffset.UtcNow;
        rx.DispensedByUserId = ControllerHelper.GetUserId(User);
        await _context.SaveChangesAsync(ct);

        // If no other Active prescriptions remain for this patient, mark their active appointment Completed
        var hasMoreActive = await _context.Prescription.AnyAsync(p => p.PatientId == rx.PatientId && p.Status == "Active", ct);
        if (!hasMoreActive)
        {
            var activeAppts = await _context.Appointment
                .Where(a => a.PatientId == rx.PatientId && (a.Status == "Called" || a.Status == "InQueue" || a.Status == "CheckedIn"))
                .ToListAsync(ct);
            foreach (var appt in activeAppts)
            {
                appt.Status = "Completed";
                appt.CompletedAtUtc ??= DateTime.UtcNow;
            }
            await _context.SaveChangesAsync(ct);
        }

        await tx.CommitAsync(ct);

        var item = await GetPrescriptionByIdAsync(id, ct);
        await ControllerHelper.LogAuditAsync(_context, "Pharmacy.Dispense", "Prescription", id.ToString(), User, "Success", ct);
        return Ok(item);
    }

    private async Task<PrescriptionResponse?> GetPrescriptionByIdAsync(int id, CancellationToken ct) =>
        await (
            from pr in _context.Prescription
            join p in _context.Patient on pr.PatientId equals p.PatientId
            join d in _context.Drug on pr.DrugId equals d.DrugId
            where pr.PrescriptionId == id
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
            }).FirstOrDefaultAsync(ct);
}
