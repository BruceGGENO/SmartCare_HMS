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
public class DischargeController : ControllerBase
{
    private readonly ApiContext _context;

    public DischargeController(ApiContext context) => _context = context;

    [HttpGet]
    [Authorize(Policy = AppPermissions.DischargeRead)]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        var cases = await (
            from dc in _context.DischargeCase
            join p in _context.Patient on dc.PatientId equals p.PatientId
            orderby dc.CreatedAtUtc descending
            select new DischargeCaseResponse
            {
                DischargeId = dc.DischargeId,
                AdmissionId = dc.AdmissionId,
                PatientId = dc.PatientId,
                PatientName = p.FullName,
                Status = dc.Status,
                CreatedAtUtc = dc.CreatedAtUtc,
                CompletedAtUtc = dc.CompletedAtUtc
            }).ToListAsync(ct);

        var stepMap = await _context.DischargeStep
            .OrderBy(s => s.SortOrder)
            .GroupBy(s => s.DischargeId)
            .ToDictionaryAsync(g => g.Key, g => g.Select(s => new DischargeStepResponse
            {
                DischargeStepId = s.DischargeStepId,
                StepName = s.StepName,
                SortOrder = s.SortOrder,
                IsComplete = s.IsComplete,
                CompletedAtUtc = s.CompletedAtUtc
            }).ToList(), ct);

        foreach (var c in cases)
            c.Steps = stepMap.GetValueOrDefault(c.DischargeId, []);

        return Ok(cases);
    }

    [HttpGet("{id:int}")]
    [Authorize(Policy = AppPermissions.DischargeRead)]
    public async Task<IActionResult> GetById(int id, CancellationToken ct)
    {
        var item = await GetCaseByIdAsync(id, ct);
        return item == null ? NotFound() : Ok(item);
    }

    [HttpPost]
    [Authorize(Policy = AppPermissions.DischargeManage)]
    public async Task<IActionResult> Initiate([FromBody] InitiateDischargeRequest request, CancellationToken ct)
    {
        if (request.AdmissionId <= 0)
            return BadRequest(new ApiMessageResponse { Message = "AdmissionId is required." });

        var admission = await _context.Admission.FindAsync([request.AdmissionId], ct);
        if (admission == null || admission.Status != "Admitted")
            return Conflict(new ApiMessageResponse { Message = "Active admission not found." });

        if (await _context.DischargeCase.AnyAsync(d => d.AdmissionId == request.AdmissionId && d.Status == "InProgress", ct))
            return Conflict(new ApiMessageResponse { Message = "A discharge case is already in progress for this admission." });

        var dc = new DischargeCase
        {
            AdmissionId = admission.AdmissionId,
            PatientId = admission.PatientId,
            Status = "InProgress",
            CreatedAtUtc = DateTimeOffset.UtcNow
        };
        _context.DischargeCase.Add(dc);
        await _context.SaveChangesAsync(ct);

        var defaultSteps = new[]
        {
            ("Clinical clearance", 1),
            ("Medication reconciliation", 2),
            ("Billing clearance", 3),
            ("Patient education & follow-up", 4)
        };
        foreach (var (name, order) in defaultSteps)
        {
            _context.DischargeStep.Add(new DischargeStep
            {
                DischargeId = dc.DischargeId,
                StepName = name,
                SortOrder = order,
                IsComplete = false
            });
        }
        await _context.SaveChangesAsync(ct);

        var created = await GetCaseByIdAsync(dc.DischargeId, ct);
        await ControllerHelper.LogAuditAsync(_context, "Discharge.Initiate", "DischargeCase", dc.DischargeId.ToString(), User, "Success", ct);
        return CreatedAtAction(nameof(GetById), new { id = dc.DischargeId }, created);
    }

    [HttpPost("steps/{stepId:int}/complete")]
    [Authorize(Policy = AppPermissions.DischargeManage)]
    public async Task<IActionResult> CompleteStep(int stepId, CancellationToken ct)
    {
        var step = await _context.DischargeStep.FindAsync([stepId], ct);
        if (step == null) return Conflict(new ApiMessageResponse { Message = "Discharge step not found." });

        step.IsComplete = true;
        step.CompletedAtUtc ??= DateTimeOffset.UtcNow;
        await _context.SaveChangesAsync(ct);

        var item = await GetCaseByIdAsync(step.DischargeId, ct);
        await ControllerHelper.LogAuditAsync(_context, "Discharge.CompleteStep", "DischargeStep", stepId.ToString(), User, "Success", ct);
        return Ok(item);
    }

    [HttpPost("{id:int}/complete")]
    [Authorize(Policy = AppPermissions.DischargeManage)]
    public async Task<IActionResult> Complete(int id, CancellationToken ct)
    {
        await using var tx = await _context.Database.BeginTransactionAsync(ct);

        var dc = await _context.DischargeCase.FindAsync([id], ct);
        if (dc == null) return Conflict(new ApiMessageResponse { Message = "Discharge case not found." });
        if (dc.Status == "Completed") return Conflict(new ApiMessageResponse { Message = "Discharge case is already completed." });

        var hasIncomplete = await _context.DischargeStep.AnyAsync(s => s.DischargeId == id && !s.IsComplete, ct);
        if (hasIncomplete)
            return Conflict(new ApiMessageResponse { Message = "All discharge steps must be complete." });

        dc.Status = "Completed";
        dc.CompletedAtUtc = DateTimeOffset.UtcNow;

        var admission = await _context.Admission.FindAsync([dc.AdmissionId], ct);
        if (admission != null && admission.Status == "Admitted")
        {
            admission.Status = "Discharged";
            admission.DischargedAtUtc = DateTimeOffset.UtcNow;

            var bed = await _context.Bed.FindAsync([admission.BedId], ct);
            if (bed != null) bed.Status = "Available";
        }

        await _context.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var item = await GetCaseByIdAsync(id, ct);
        await ControllerHelper.LogAuditAsync(_context, "Discharge.Complete", "DischargeCase", id.ToString(), User, "Success", ct);
        return Ok(item);
    }

    private async Task<DischargeCaseResponse?> GetCaseByIdAsync(int id, CancellationToken ct)
    {
        var dc = await (
            from c in _context.DischargeCase
            join p in _context.Patient on c.PatientId equals p.PatientId
            where c.DischargeId == id
            select new DischargeCaseResponse
            {
                DischargeId = c.DischargeId,
                AdmissionId = c.AdmissionId,
                PatientId = c.PatientId,
                PatientName = p.FullName,
                Status = c.Status,
                CreatedAtUtc = c.CreatedAtUtc,
                CompletedAtUtc = c.CompletedAtUtc
            }).FirstOrDefaultAsync(ct);

        if (dc == null) return null;

        dc.Steps = await _context.DischargeStep
            .Where(s => s.DischargeId == id)
            .OrderBy(s => s.SortOrder)
            .Select(s => new DischargeStepResponse
            {
                DischargeStepId = s.DischargeStepId,
                StepName = s.StepName,
                SortOrder = s.SortOrder,
                IsComplete = s.IsComplete,
                CompletedAtUtc = s.CompletedAtUtc
            }).ToListAsync(ct);

        return dc;
    }
}
